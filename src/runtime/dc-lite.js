/*
 * dc-lite: motor mínimo que executa as páginas .dc.html do canvas fora do editor.
 * Suporta o que as páginas do Smart Summit usam:
 *   {{caminho.ponto}} em texto e atributos, <sc-if value>, <sc-for list as>,
 *   on<Evento>="{{fn}}", ref="{{fn}}", hint-* (ignorados) e a classe Component (DCLogic).
 * Funciona no navegador e no Node (com linkedom) para gerar o HTML estático de SEO.
 */
(function (root) {
  'use strict';

  const EXPR = /\{\{\s*([^}]+?)\s*\}\}/g;

  function parseParts(str) {
    const parts = [];
    let last = 0, m;
    EXPR.lastIndex = 0;
    while ((m = EXPR.exec(str))) {
      if (m.index > last) parts.push(str.slice(last, m.index));
      parts.push({ expr: m[1].trim() });
      last = m.index + m[0].length;
    }
    if (last < str.length) parts.push(str.slice(last));
    return parts;
  }

  function lookup(expr, scope) {
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    if (/^(['"]).*\1$/.test(expr)) return expr.slice(1, -1);
    const path = expr.split('.');
    let v;
    for (let s = scope; s; s = s.__parent) {
      if (Object.prototype.hasOwnProperty.call(s.vars, path[0])) { v = s.vars[path[0]]; break; }
    }
    for (let i = 1; i < path.length; i++) { if (v == null) return undefined; v = v[path[i]]; }
    return v;
  }

  function evalParts(parts, scope) {
    if (parts.length === 1 && typeof parts[0] !== 'string') return lookup(parts[0].expr, scope);
    return parts.map((p) => (typeof p === 'string' ? p : (() => { const v = lookup(p.expr, scope); return v == null ? '' : String(v); })())).join('');
  }

  const truthy = (v) => !(v === false || v === 'false' || v == null || v === '' || v === 0);

  // ---------- compilação do template ----------
  let uid = 0;
  function compile(node) {
    const out = [];
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) {
        const parts = parseParts(n.nodeValue);
        parts.forEach((p) => out.push(typeof p === 'string' ? { t: 'text', id: ++uid, text: p } : { t: 'interp', id: ++uid, expr: p.expr }));
      } else if (n.nodeType === 1) {
        const tag = n.tagName.toLowerCase();
        const content = tag === 'template' ? n.content : n;
        if (tag === 'sc-if') {
          out.push({ t: 'if', id: ++uid, cond: parseParts(n.getAttribute('value') || ''), kids: compile(content) });
        } else if (tag === 'sc-for') {
          out.push({ t: 'for', id: ++uid, list: parseParts(n.getAttribute('list') || ''), as: n.getAttribute('as') || 'item', kids: compile(content) });
        } else {
          const attrs = [];
          for (const a of Array.from(n.attributes)) {
            if (a.name.startsWith('hint-')) continue;
            attrs.push({ name: a.name, parts: parseParts(a.value), dyn: a.value.indexOf('{{') >= 0 });
          }
          out.push({ t: 'el', id: ++uid, tag, ns: n.namespaceURI, attrs, kids: compile(content) });
        }
      }
    });
    return out;
  }

  // ---------- UTM nos links externos ----------
  // Todo <a> que sai do site leva utm_source. Links internos ficam de fora: o UTM neles apagaria a campanha de origem do visitante.
  // Um utm_source já presente (ex.: campanha repassada ao Sympla) é mantido.
  const UTM = 'utm_source=SmartSummit2027';
  function withUtm(href) {
    const m = /^https?:\/\/([^/?#:]+)/i.exec(href);
    if (!m || /(^|\.)smartsummit\.com\.br$/i.test(m[1]) || /[?&]utm_source=/i.test(href)) return href;
    const i = href.indexOf('#');
    const base = i < 0 ? href : href.slice(0, i), hash = i < 0 ? '' : href.slice(i);
    return base + (base.indexOf('?') < 0 ? '?' : /[?&]$/.test(base) ? '' : '&') + UTM + hash;
  }

  // ---------- render: template + escopo -> vnodes ----------
  function render(tpls, scope, keyPrefix, out) {
    for (const t of tpls) {
      const key = keyPrefix + '/' + t.id;
      if (t.t === 'text') out.push({ k: key, text: t.text });
      else if (t.t === 'interp') { const v = lookup(t.expr, scope); out.push({ k: key, interp: v == null ? '' : String(v) }); }
      else if (t.t === 'if') { if (truthy(evalParts(t.cond, scope))) render(t.kids, scope, key, out); }
      else if (t.t === 'for') {
        const list = evalParts(t.list, scope);
        if (Array.isArray(list)) list.forEach((item, i) => render(t.kids, { vars: { [t.as]: item, [t.as + 'Index']: i }, __parent: scope }, key + ':' + i, out));
      } else {
        const attrs = {}, on = {};
        let ref = null;
        for (const a of t.attrs) {
          const v = evalParts(a.parts, scope);
          if (a.name === 'ref') { if (typeof v === 'function') ref = v; continue; }
          if (/^on[a-z]/i.test(a.name) && a.name.length > 2) {
            if (typeof v === 'function') on[a.name.slice(2).toLowerCase()] = v;
            continue;
          }
          if (v == null || typeof v === 'function') continue;
          attrs[a.name] = typeof v === 'string' ? v : String(v);
          if (t.tag === 'a' && a.name === 'href') attrs.href = withUtm(attrs.href);
        }
        const kids = [];
        render(t.kids, scope, key, kids);
        out.push({ k: key, tag: t.tag, ns: t.ns, attrs, on, ref, kids });
      }
    }
    return out;
  }

  // ---------- patch do DOM ----------
  const SVG = 'http://www.w3.org/2000/svg';
  function create(doc, v, refs) {
    if (v.text !== undefined) return doc.createTextNode(v.text);
    if (v.interp !== undefined) { const s = doc.createElement('span'); s.className = 'sc-interp'; s.textContent = v.interp; return s; }
    const el = v.ns && v.ns !== 'http://www.w3.org/1999/xhtml' ? doc.createElementNS(v.ns, v.tag) : v.tag === 'svg' ? doc.createElementNS(SVG, 'svg') : doc.createElement(v.tag);
    el.__v = { attrs: {}, on: {}, ref: null };
    update(doc, el, v, refs);
    return el;
  }
  function update(doc, el, v, refs) {
    if (v.text !== undefined) { if (el.nodeValue !== v.text) el.nodeValue = v.text; return; }
    if (v.interp !== undefined) { if (el.textContent !== v.interp) el.textContent = v.interp; return; }
    const prev = el.__v;
    for (const n in prev.attrs) if (!(n in v.attrs)) el.removeAttribute(n);
    for (const n in v.attrs) {
      if (prev.attrs[n] !== v.attrs[n]) {
        el.setAttribute(n, v.attrs[n]);
        if (n === 'open' && 'open' in el) el.open = true;
      }
    }
    if ('open' in prev.attrs && !('open' in v.attrs) && el.tagName === 'DIALOG') el.open = false;
    for (const ev in prev.on) if (!v.on[ev]) el.removeEventListener(ev, el.__h[ev]);
    el.__h = el.__h || {};
    el.__fn = el.__fn || {};
    for (const ev in v.on) {
      el.__fn[ev] = v.on[ev];
      if (!prev.on[ev]) { el.__h[ev] = (e) => el.__fn[ev] && el.__fn[ev](e); el.addEventListener(ev, el.__h[ev]); }
    }
    patchKids(doc, el, v.kids, refs);
    if (prev.ref && prev.ref !== v.ref) refs.push([prev.ref, null]);
    if (v.ref) refs.push([v.ref, el]);
    el.__v = v;
  }
  function kindOf(v) { return v.text !== undefined ? '#t' : v.interp !== undefined ? '#i' : v.tag; }
  function release(node, refs) {
    if (node.nodeType !== 1) return;
    if (node.__v && node.__v.ref) refs.push([node.__v.ref, null]);
    node.childNodes.forEach && Array.from(node.childNodes).forEach((c) => release(c, refs));
  }
  function patchKids(doc, parent, kids, refs) {
    const old = parent.__kids || [];
    const byKey = new Map();
    old.forEach((o) => byKey.set(o.k, o));
    const next = [];
    kids.forEach((v) => {
      const o = byKey.get(v.k);
      let node;
      if (o && o.kind === kindOf(v)) { byKey.delete(v.k); node = o.node; update(doc, node, v, refs); }
      else node = create(doc, v, refs);
      next.push({ k: v.k, kind: kindOf(v), node });
    });
    byKey.forEach((o) => { release(o.node, refs); if (o.node.parentNode === parent) parent.removeChild(o.node); });
    if (!parent.__kids) Array.from(parent.childNodes).forEach((c) => { if (!next.some((n) => n.node === c)) parent.removeChild(c); });
    let cursor = parent.firstChild;
    next.forEach((n) => {
      if (n.node === cursor) cursor = cursor.nextSibling;
      else parent.insertBefore(n.node, cursor);
    });
    parent.__kids = next;
  }

  // ---------- componente ----------
  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(patch) {
      const p = typeof patch === 'function' ? patch(this.state, this.props) : patch;
      if (!p) return;
      this.state = Object.assign({}, this.state, p);
      if (this.__host) this.__host.schedule();
    }
    renderVals() { return {}; }
    componentDidMount() {}
    componentWillUnmount() {}
  }

  function readProps(json) {
    const props = {};
    try {
      const spec = JSON.parse(json || '{}');
      for (const k in spec) if (k[0] !== '$' && spec[k] && 'default' in spec[k]) props[k] = spec[k].default;
    } catch (e) {}
    return props;
  }

  function mount(opts) {
    const { container, template, Component, props, beforeMount, ssr } = opts;
    const doc = container.ownerDocument;
    const tpls = compile(template);
    const comp = new Component(props || {});
    if (beforeMount) beforeMount(comp);
    let queued = false;
    const host = {
      render() {
        queued = false;
        const vals = comp.renderVals() || {};
        const vnodes = render(tpls, { vars: vals }, '', []);
        const refs = [];
        patchKids(doc, container, vnodes, refs);
        if (!ssr) refs.forEach(([fn, el]) => { try { fn(el); } catch (e) { console.error(e); } });
      },
      schedule() { if (!queued) { queued = true; Promise.resolve().then(() => host.render()); } },
    };
    if (!ssr) comp.__host = host;
    host.render();
    if (!ssr) {
      comp.__host = host;
      try { comp.componentDidMount(); } catch (e) { console.error(e); }
    }
    return comp;
  }

  const api = { DCLogic, mount, readProps, compile, render, withUtm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DCLite = api;
})(typeof window !== 'undefined' ? window : globalThis);

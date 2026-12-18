/*
 * Camada de produção do site Smart Summit 2027.
 * Recebe a classe Component de cada página (a mesma do canvas) e troca o que no canvas é simulado:
 *   - loadRemote(): lê palestrantes, programação e patrocinadores do Supabase (REST, chave pública "anon").
 *   - sendForm(): grava os formulários (contato e Media Kit) no Supabase, junto com UTMs e IDs de clique.
 *   - cfg()/initPixel()/track(): usa o Pixel da Meta e o GA4 que já estão no <head> (sem PageView duplicado).
 * A configuração vem de window.SS_CONFIG, gerada no build a partir de site.config.json e variáveis de ambiente.
 */
(function () {
  'use strict';
  const C = window.SS_CONFIG || {};
  const hasSupa = !!(C.supabaseUrl && C.supabaseAnonKey);

  function supa(path, init) {
    const headers = Object.assign({ apikey: C.supabaseAnonKey, Authorization: 'Bearer ' + C.supabaseAnonKey }, (init && init.headers) || {});
    return fetch(C.supabaseUrl.replace(/\/$/, '') + '/rest/v1/' + path, Object.assign({}, init, { headers }));
  }
  let eventIdP = null;
  function eventId() {
    if (window.__SS_DATA__ && window.__SS_DATA__.eventId) return Promise.resolve(window.__SS_DATA__.eventId);
    if (!eventIdP) eventIdP = supa('events?select=id&slug=eq.' + encodeURIComponent(C.eventSlug) + '&limit=1').then((r) => r.json()).then((j) => { if (!j[0]) throw new Error('edição não encontrada'); return j[0].id; });
    return eventIdP;
  }
  async function rpc(fn, p) {
    const r = await supa('rpc/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p }) });
    return r.ok ? { ok: true } : { ok: false, error: 'HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200) };
  }

  // Mapeia os eventos da Meta para os eventos recomendados do GA4.
  const GA = { InitiateCheckout: 'begin_checkout', Lead: 'generate_lead', ViewContent: 'view_item', Share: 'share', CTAClick: 'select_content', ScrollDepth: 'scroll_depth', GroupQuote: 'group_quote', MediaKitDownload: 'file_download' };

  window.SSApply = function (Component, page) {
    const P = Component.prototype;
    const origCfg = P.cfg;

    P.remoteMode = function () { return 'live'; };

    P.cfg = function () {
      const base = origCfg ? origCfg.call(this) : {};
      return Object.assign({}, base, { pixelId: C.pixelId || '' });
    };

    // O <head> já carrega o Pixel (init + PageView). Aqui só registramos a variante do teste A/B.
    P.initPixel = function () {
      const cfg = this.cfg();
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: 'ab_view', ab_variant: cfg.variant || '-', page });
      if (cfg.variant) this.track('ABVariantView', {}, true);
    };

    P.track = function (name, params, custom) {
      const cfg = this.cfg();
      const p = Object.assign({ page }, cfg.variant ? { ab_variant: cfg.variant } : {}, params || {});
      const eventID = name + '.' + Date.now() + '.' + Math.random().toString(36).slice(2, 8);
      try { if (window.fbq) window.fbq(custom ? 'trackCustom' : 'track', name, p, { eventID }); } catch (e) {}
      try {
        if (window.gtag) {
          const g = { event_id: eventID, page_variant: p.ab_variant, location: p.location };
          if (p.value != null) { g.value = p.value; g.currency = p.currency || 'BRL'; }
          if (p.content_ids) g.items = p.content_ids.map((id) => ({ item_id: id, item_name: p.content_name || id, price: p.value }));
          if (p.method) g.method = p.method;
          window.gtag('event', GA[name] || name.replace(/[A-Z]/g, (m, i) => (i ? '_' : '') + m.toLowerCase()), g);
          if (name === 'InitiateCheckout' && C.googleAdsId && C.googleAdsCheckoutLabel) window.gtag('event', 'conversion', { send_to: C.googleAdsId + '/' + C.googleAdsCheckoutLabel, value: p.value, currency: 'BRL' });
          if (name === 'Lead' && C.googleAdsId && C.googleAdsLeadLabel) window.gtag('event', 'conversion', { send_to: C.googleAdsId + '/' + C.googleAdsLeadLabel });
        }
      } catch (e) {}
      (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: 'meta_' + name, event_id: eventID }, p));
    };

    P.loadRemote = async function () {
      if (!hasSupa) return window.__SS_DATA__ || { palestrantes: [], programacao: [], patrocinadores: [] };
      const d = await window.SSData.loadSmartSystem({ url: C.supabaseUrl, key: C.supabaseAnonKey, eventSlug: C.eventSlug });
      eventIdP = Promise.resolve(d.eventId);
      return d;
    };
    const origLoad = P.loadRemote;
    P.loadRemote = function () {
      return origLoad.call(this).then((r) => {
        // Link direto para uma seção que só aparece com os dados (ex.: /#programacao): rola quando ela existir.
        const id = decodeURIComponent((location.hash || '').slice(1));
        if (id && !window.__ssHashDone) { window.__ssHashDone = true; setTimeout(() => { const el = document.getElementById(id); if (el) el.scrollIntoView(); }, 60); }
        return r;
      });
    };

    // Formulários vão para o SmartSystem pelas funções públicas do banco (o visitante não lê nada):
    //   contato  -> submit_contact (tabela contacts; criada pela migração deste pacote)
    //   media kit -> submit_lead (tabela leads, já existe; aparece como "Novo interesse em patrocínio")
    P.sendForm = async function (kind, data) {
      if (!hasSupa) return { ok: false, error: 'Supabase não configurado' };
      const attr = this.attribution ? this.attribution() : {};
      const cookie = (n) => (document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]+)')) || [])[1] || null;
      const tracking = Object.assign({}, attr, { fbp: cookie('_fbp'), fbc: cookie('_fbc'), pagina: location.pathname, variante: this.cfg().variant || null });
      const ev = await eventId();
      if (kind === 'media_kit') {
        const camp = Object.keys(attr).length ? Object.entries(attr).map(([k, v]) => k + '=' + v).join(' · ') : 'acesso direto';
        return rpc('submit_lead', {
          eventId: ev, kind: 'patrocinio', name: data.nome, company: data.empresa, email: data.email, phone: data.telefone,
          interest: data.cota && data.cota !== 'indefinida' ? data.cota : '',
          message: ['Download do Media Kit 2027 pelo site.', data.cargo ? 'Cargo: ' + data.cargo : '', 'Campanha: ' + camp].filter(Boolean).join('\n'),
        });
      }
      return rpc('submit_contact', { eventId: ev, name: data.nome, email: data.email, company: data.empresa, message: data.mensagem, tracking });
    };

    // Dados embutidos no build (SEO) entram já no primeiro render; o Supabase atualiza em seguida.
    return function beforeMount(comp) {
      if (window.__SS_DATA__ && comp.state && 'remote' in comp.state) comp.state.remote = window.__SS_DATA__;
    };
  };
})();

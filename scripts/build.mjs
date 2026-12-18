// Gera o site estático em dist/ a partir das páginas do canvas (src/pages/*.dc.html).
// Uso: npm run build   (variáveis opcionais: SITE_URL, SUPABASE_URL, SUPABASE_ANON_KEY, META_PIXEL_ID, GA4_ID, GOOGLE_ADS_ID)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { parseHTML } from 'linkedom';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const env = process.env;
const C = {
  siteUrl: (env.SITE_URL || cfg.siteUrl).replace(/\/$/, ''),
  pixelId: env.META_PIXEL_ID || cfg.pixelId,
  ga4Id: env.GA4_ID || cfg.ga4Id,
  googleAdsId: env.GOOGLE_ADS_ID || cfg.googleAdsId,
  googleAdsCheckoutLabel: env.GOOGLE_ADS_CHECKOUT_LABEL || cfg.googleAdsCheckoutLabel,
  googleAdsLeadLabel: env.GOOGLE_ADS_LEAD_LABEL || cfg.googleAdsLeadLabel,
  supabaseUrl: env.SUPABASE_URL || cfg.supabaseUrl,
  supabaseAnonKey: env.SUPABASE_ANON_KEY || cfg.supabaseAnonKey,
  eventSlug: env.EVENT_SLUG || cfg.eventSlug,
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonScript = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

// ---------- assets ----------
const ASSETS = path.join(ROOT, 'public', 'assets');
const assetById = Object.fromEntries(fs.readdirSync(ASSETS).map((f) => [f.split('.')[0], f]));
const missing = new Set();
function rewrite(s) {
  return s
    .replace(/\/_blob\/([0-9a-f]{32})/g, (m, id) => { if (!assetById[id]) { missing.add(id); return m; } return '/assets/' + assetById[id]; })
    .replace(/\.\/Main\.dc\.html/g, '/')
    .replace(/\.\/MainB\.dc\.html/g, '/lp/')
    .replace(/\.\/Patrocine\.dc\.html/g, '/patrocine/');
}

// ---------- dados do Supabase (para o HTML estático e o primeiro render) ----------
async function fetchData() {
  if (!C.supabaseUrl || !C.supabaseAnonKey) { console.log('• Supabase não configurado: seções de dados ficam ocultas até configurar.'); return null; }
  try {
    const { loadSmartSystem } = require('../src/runtime/data.js');
    const d = await loadSmartSystem({ url: C.supabaseUrl, key: C.supabaseAnonKey, eventSlug: C.eventSlug });
    console.log(`• Supabase (SmartSystem): ${d.palestrantes.length} palestrantes, ${d.programacao.length} sessões, ${d.patrocinadores.length} patrocinadores.`);
    return d;
  } catch (e) {
    console.warn('! Não foi possível ler o Supabase no build (o site tenta de novo no navegador):', e.message);
    return null;
  }
}

// ---------- leitura da página do canvas ----------
function readPage(file) {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'pages', file), 'utf8');
  const xdc = src.match(/<x-dc>([\s\S]*?)<\/x-dc>/)[1];
  const helmet = (xdc.match(/<helmet>([\s\S]*?)<\/helmet>/) || [, ''])[1];
  const styles = [...helmet.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
  const markup = xdc.replace(/<helmet>[\s\S]*?<\/helmet>/, '').trim();
  const sm = src.match(/<script type="text\/x-dc"([^>]*)>([\s\S]*?)<\/script>/);
  const propsJson = ((sm[1].match(/data-props='([^']*)'/) || [, '{}'])[1]);
  return { styles: rewrite(styles), markup: rewrite(markup), code: rewrite(sm[2]), propsJson };
}

// ---------- HTML estático (SEO) com o mesmo motor ----------
function ssr(page, data, p) {
  const { window, document } = parseHTML('<!doctype html><html><body><div id="app"></div></body></html>');
  const g = globalThis;
  const saved = { window: g.window, document: g.document, navigator: g.navigator, localStorage: g.localStorage };
  const store = {};
  Object.assign(window, { location: { search: '', pathname: p.path, href: C.siteUrl + p.path }, matchMedia: () => ({ matches: false, addEventListener() {} }), localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } } });
  g.window = window; g.document = document;
  try { Object.defineProperty(g, 'navigator', { value: { userAgent: 'build', clipboard: null }, configurable: true }); } catch (e) {}
  try {
    delete require.cache[require.resolve('../src/runtime/dc-lite.js')];
    const { DCLogic, mount, readProps } = require('../src/runtime/dc-lite.js');
    const Component = new Function('DCLogic', page.code + '\n;return Component;')(DCLogic);
    Component.prototype.remoteMode = () => 'live';
    const tpl = document.createElement('div');
    tpl.innerHTML = page.markup;
    const app = document.getElementById('app');
    mount({ container: app, template: tpl, Component, props: readProps(page.propsJson), ssr: true, beforeMount: (c) => { if (c.state && 'remote' in c.state) c.state.remote = data || { palestrantes: [], programacao: [], patrocinadores: [] }; } });
    return app.innerHTML;
  } finally {
    g.window = saved.window; g.document = saved.document;
    try { Object.defineProperty(g, 'navigator', { value: saved.navigator, configurable: true }); } catch (e) {}
  }
}

// ---------- <head> ----------
function head(p, page) {
  const url = C.siteUrl + p.path;
  const canonical = C.siteUrl + (p.canonical || p.path);
  const og = C.siteUrl + p.ogImage;
  const E = cfg.event;
  const ld = [{
    '@context': 'https://schema.org', '@type': 'Organization', name: 'Smart Summit', url: C.siteUrl + '/', logo: C.siteUrl + '/assets/862c7ce52f06b1e226237bb03d237732.webp',
    email: E.email, sameAs: [E.instagram],
  }];
  if (p.event) ld.push({
    '@context': 'https://schema.org', '@type': 'Event', name: E.name, description: p.description,
    startDate: E.startDate, endDate: E.endDate, eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: E.venue, address: { '@type': 'PostalAddress', streetAddress: E.street, addressLocality: E.city, addressRegion: E.region, postalCode: E.postalCode || undefined, addressCountry: 'BR' } },
    image: [og], organizer: { '@type': 'Organization', name: E.organizer, url: E.organizerUrl },
    offers: { '@type': 'AggregateOffer', url: C.siteUrl + '/#ingressos', priceCurrency: 'BRL', lowPrice: E.lowPrice, highPrice: E.highPrice, availability: 'https://schema.org/InStock', validFrom: '2027-01-06T00:00:00-03:00' },
  });
  const pixel = C.pixelId ? `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${C.pixelId}');fbq('track','PageView');</script>
<noscript><img height="1" width="1" style="display:none" alt="" src="https://www.facebook.com/tr?id=${C.pixelId}&ev=PageView&noscript=1"></noscript>` : '';
  const gtagIds = [C.ga4Id, C.googleAdsId].filter(Boolean);
  const gtag = gtagIds.length ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${gtagIds[0]}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('set','linker',{domains:${JSON.stringify(cfg.crossDomains)},decorate_forms:true});${gtagIds.map((id) => `gtag('config','${id}');`).join('')}</script>` : '';
  const fonts = [...page.styles.matchAll(/url\((\/assets\/[^)]+\.woff2)\)/g)].map((m) => `<link rel="preload" href="${m[1]}" as="font" type="font/woff2" crossorigin>`).join('\n');
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<link rel="canonical" href="${canonical}">
<meta name="robots" content="${p.index ? 'index, follow, max-image-preview:large' : 'noindex, follow'}">
<meta name="theme-color" content="#000049">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="Smart Summit">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${og}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(p.title)}">
<meta name="twitter:description" content="${esc(p.description)}">
<meta name="twitter:image" content="${og}">
<link rel="preconnect" href="https://connect.facebook.net">
<link rel="preconnect" href="https://www.googletagmanager.com">
${C.supabaseUrl ? `<link rel="preconnect" href="${C.supabaseUrl}" crossorigin>` : ''}
${fonts}
<script type="application/ld+json">${jsonScript(ld)}</script>
${pixel}
${gtag}`;
}

// ---------- build ----------
const data = await fetchData();
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
fs.cpSync(path.join(ROOT, 'public'), DIST, { recursive: true });
fs.mkdirSync(path.join(DIST, 'js'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'src/runtime/dc-lite.js'), path.join(DIST, 'js/dc-lite.js'));
fs.copyFileSync(path.join(ROOT, 'src/runtime/site.js'), path.join(DIST, 'js/site.js'));
fs.copyFileSync(path.join(ROOT, 'src/runtime/data.js'), path.join(DIST, 'js/data.js'));
const publicCfg = { pixelId: C.pixelId, ga4Id: C.ga4Id, googleAdsId: C.googleAdsId, googleAdsCheckoutLabel: C.googleAdsCheckoutLabel, googleAdsLeadLabel: C.googleAdsLeadLabel, supabaseUrl: C.supabaseUrl, supabaseAnonKey: C.supabaseAnonKey, eventSlug: C.eventSlug };

for (const p of cfg.pages) {
  const page = readPage(p.src);
  const pre = ssr(page, data, p);
  fs.mkdirSync(path.dirname(path.join(DIST, p.out)), { recursive: true });
  fs.writeFileSync(path.join(DIST, 'js', p.pageName + '.js'), `// Gerado de src/pages/${p.src}. Edite no canvas e rode o build de novo.\n(function(){var DCLogic=DCLite.DCLogic;\n${page.code}\nvar before=window.SSApply(Component,${JSON.stringify(p.pageName)});\nDCLite.mount({container:document.getElementById('app'),template:document.getElementById('ss-tpl').content,Component:Component,props:DCLite.readProps(${JSON.stringify(page.propsJson)}),beforeMount:before});})();\n`);
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
${head(p, page)}
<style>
${page.styles}
</style>
</head>
<body>
<div id="app">${pre}</div>
<template id="ss-tpl">${page.markup}</template>
<script>window.SS_CONFIG=${jsonScript(publicCfg)};${data ? 'window.__SS_DATA__=' + jsonScript(data) + ';' : ''}</script>
<script src="/js/dc-lite.js" defer></script>
<script src="/js/data.js" defer></script>
<script src="/js/site.js" defer></script>
<script src="/js/${p.pageName}.js" defer></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(DIST, p.out), html);
  console.log('✓', p.path, '→ dist/' + p.out, `(${Math.round(html.length / 1024)} KB)`);
}

const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${cfg.pages.filter((p) => p.index).map((p) => `  <url><loc>${C.siteUrl}${p.path}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>${p.path === '/' ? '1.0' : '0.8'}</priority></url>`).join('\n')}
</urlset>
`);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${C.siteUrl}/sitemap.xml\n`);
if (missing.size) { console.error('! Arquivos não encontrados em public/assets:', [...missing].join(', ')); process.exitCode = 1; }
console.log('Pronto: dist/');

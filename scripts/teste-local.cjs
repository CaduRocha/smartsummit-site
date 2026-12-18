// Teste local. Antes: SUPABASE_URL=https://demo-proj.supabase.co SUPABASE_ANON_KEY=anon-demo npm run build  e  npm run preview (porta 4173).
// O Supabase é simulado aqui; nada é enviado de verdade.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const posts = []; const errs = [];
  await ctx.route(/facebook|googletagmanager|google-analytics/, (r) => r.abort());
  await ctx.route('https://demo-proj.supabase.co/**', async (r) => {
    const u = r.request().url();
    if (r.request().method() === 'POST') { posts.push({ u, body: r.request().postDataJSON(), h: r.request().headers()['apikey'] }); return r.fulfill({ status: 204, body: '' }); }
    const T = (o) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (u.includes('/events?')) return T([{ id: 'ev-1' }]);
    if (u.includes('/public_speakers?')) return T([{ id: 's1', name: 'Ana Souza', role: 'CEO', company: 'XP', photo_url: null, featured: true }, { id: 's2', name: 'Bruno Lima', role: 'Economista', company: 'Itaú' }]);
    if (u.includes('/public_sponsors?')) return T([{ company: 'Acme', logo_url: null, website: 'https://acme.example', category_id: 'c1' }, { company: 'Beta', category_id: 'c9' }]);
    if (u.includes('/sponsor_categories?')) return T([{ id: 'c1', name: 'Master', sort_order: 1 }, { id: 'c9', name: 'Media Partner', sort_order: 7 }]);
    if (u.includes('/sessions?')) return T([{ date: '2027-03-04', start_time: '09:00:00', end_time: '09:30:00', talk: { title: 'Abertura', talk_speakers: [{ speaker_id: 's1', position: 0 }] }, stage: { name: 'Palco Principal' } }]);
    return r.fulfill({ status: 404, body: '[]' });
  });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:4173/?utm_source=meta&utm_medium=paid&utm_campaign=lanc&fbclid=FB123&gclid=G9');
  await p.waitForTimeout(1500);
  const r = {};
  r.spk = await p.$$eval('#palestrantes h3', (h) => h.map((x) => x.textContent));
  r.prog = await p.$$eval('#programacao h3', (h) => h.map((x) => x.textContent));
  r.spons = await p.$$eval('.logo-cell', (h) => h.map((x) => x.textContent.trim()));
  await p.click('text=Smart Pass'); await p.waitForTimeout(600);
  r.pill = await p.$eval('.seg[aria-label="Linha de ingresso"] .seg-pill', (e) => getComputedStyle(e).transform);
  r.buy1 = await p.$eval('.tix-grid a.ss-btn', (a) => a.href);
  await p.goto('http://localhost:4173/patrocine/'); await p.waitForTimeout(800);
  await p.fill('#k-nome', 'Ana Lima'); await p.fill('#k-email', 'ana@empresa.com'); await p.fill('#k-empresa', 'Empresa'); await p.fill('#k-tel', '21999990000'); await p.check('input[name=aceite]');
  await p.click('button[type=submit]'); await p.waitForTimeout(800);
  r.kitDone = await p.$eval('.p-done h2', (e) => e.textContent).catch(() => null);
  await p.goto('http://localhost:4173/'); await p.waitForTimeout(800);
  r.buyAfterNav = await p.$eval('.tix-grid a.ss-btn', (a) => a.href);
  await p.click('.rod-msg'); await p.waitForTimeout(300);
  await p.fill('#ct-nome', 'Carlos'); await p.fill('#ct-email', 'c@x.com'); await p.fill('#ct-empresa', 'X'); await p.fill('#ct-mensagem', 'Olá');
  await p.click('.ct-send'); await p.waitForTimeout(800);
  r.ctSent = !(await p.$('#ct-nome'));
  await p.goto('http://localhost:4173/lp/'); await p.waitForTimeout(800);
  r.lpBuy = await p.$eval('a[href*=sympla]', (a) => a.href);
  await p.screenshot({ path: './lp.png' });
  await p.goto('http://localhost:4173/#programacao'); await p.waitForTimeout(1200);
  await p.screenshot({ path: './home-prog.png' });
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto('http://localhost:4173/#ingressos'); await p.waitForTimeout(1200);
  r.mobileOverflow = await p.evaluate(() => document.documentElement.scrollWidth);
  await p.screenshot({ path: './home-mob.png' });
  console.log(JSON.stringify({ r, posts, errs }, null, 1));
  await b.close();
})();

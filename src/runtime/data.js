/*
 * Leitura do Supabase do SmartSystem para o site (navegador e build).
 * Usa só o que o SmartSystem já libera para visitantes (chave anon):
 *   events (edição pelo slug), public_speakers, public_sponsors, sponsor_categories,
 *   sessions + talks + stages + tracks + talk_speakers.
 * Devolve no formato que as páginas do canvas esperam:
 *   { eventId, palestrantes[], programacao[], patrocinadores[] }
 */
(function (root) {
  'use strict';

  // Endereço cadastrado sem https:// (ex.: www.marca.com.br) viraria um link interno quebrado.
  const absUrl = (u) => { const s = (u || '').trim(); return !s ? null : /^https?:\/\//i.test(s) ? s : 'https://' + s.replace(/^\/+/, ''); };

  async function loadSmartSystem(opts) {
    const base = opts.url.replace(/\/$/, '') + '/rest/v1/';
    const headers = { apikey: opts.key, Authorization: 'Bearer ' + opts.key };
    const f = opts.fetch || fetch;
    const get = async (q) => {
      const r = await f(base + q, { headers });
      if (!r.ok) throw new Error(q.split('?')[0] + ' → HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
      return r.json();
    };
    const ev = await get('events?select=id&slug=eq.' + encodeURIComponent(opts.eventSlug) + '&limit=1');
    if (!ev.length) throw new Error('Edição "' + opts.eventSlug + '" não encontrada em events.slug');
    const id = ev[0].id, E = 'event_id=eq.' + id;

    const [speakers, sponsors, cats, sessions] = await Promise.all([
      get('public_speakers?select=id,name,role,company,photo_url,featured,category&' + E + '&published=eq.true&order=featured.desc,name.asc'),
      get('public_sponsors?select=company,logo_url,website,category_id,created_at&' + E + '&published=eq.true&order=created_at.asc'),
      get('sponsor_categories?select=id,name,sort_order&' + E + '&order=sort_order.asc'),
      get('sessions?select=date,start_time,end_time,status,talk:talks(title,description,format,track:tracks(name),talk_speakers(speaker_id,role,position)),stage:stages(name)&' + E + '&status=neq.cancelada&order=date.asc,start_time.asc'),
    ]);

    const nameOf = Object.fromEntries(speakers.map((s) => [s.id, s.name]));
    const catOf = Object.fromEntries(cats.map((c) => [c.id, c]));
    // No site, BASIC vem logo abaixo de BASIC PRO (antes de Parceiro Estratégico e Media Partner), seja qual for a ordem no cadastro.
    const catKey = (c) => (c.name || '').trim().toUpperCase().replace(/[\s_-]+/g, ' ');
    const basicPro = cats.find((c) => catKey(c) === 'BASIC PRO');
    const orderOf = (c) => (basicPro && catKey(c) === 'BASIC' ? basicPro.sort_order + 0.5 : c.sort_order);

    return {
      eventId: id,
      palestrantes: speakers.map((s) => ({ nome: s.name, cargo: s.role, empresa: s.company, foto_url: s.photo_url || null })),
      programacao: sessions.filter((s) => s.talk).map((s) => ({
        dia: s.date,
        hora_inicio: s.start_time,
        hora_fim: s.end_time,
        titulo: s.talk.title,
        descricao: s.talk.description || '',
        palco: (s.stage && s.stage.name) || '',
        trilha: (s.talk.track && s.talk.track.name) || '',
        palestrantes: (s.talk.talk_speakers || []).slice().sort((a, b) => (a.position || 0) - (b.position || 0))
          .map((t) => nameOf[t.speaker_id]).filter(Boolean).join(', '),
      })),
      patrocinadores: sponsors.filter((s) => catOf[s.category_id]).map((s) => ({
        nome: s.company,
        cota: catOf[s.category_id].name,
        cota_ordem: orderOf(catOf[s.category_id]),
        logo_url: s.logo_url || null,
        site_url: absUrl(s.website),
      })),
    };
  }

  const api = { loadSmartSystem };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SSData = api;
})(typeof window !== 'undefined' ? window : globalThis);

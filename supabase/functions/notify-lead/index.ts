// Edge Function: envia um e-mail para contato@smartsummit.com.br a cada formulário recebido.
// É chamada por um Database Webhook (Supabase > Database > Webhooks) nas tabelas contacts e leads (SmartSystem).
// Segredos necessários (Supabase > Edge Functions > Secrets):
//   RESEND_API_KEY   chave da conta Resend (resend.com) com o domínio smartsummit.com.br verificado
//   WEBHOOK_SECRET   um texto aleatório; o mesmo vai no cabeçalho x-webhook-secret do webhook
//   MAIL_TO          (opcional) padrão contato@smartsummit.com.br
//   MAIL_FROM        (opcional) padrão "Site Smart Summit <site@smartsummit.com.br>"

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

Deno.serve(async (req) => {
  if (req.headers.get('x-webhook-secret') !== Deno.env.get('WEBHOOK_SECRET')) return new Response('forbidden', { status: 403 });
  const payload = await req.json();
  const r = payload.record ?? {};
  const lead = payload.table === 'leads';
  const subject = lead ? `Interesse em patrocínio: ${r.name} (${r.company || 'sem empresa'})` : `Contato pelo site: ${r.name} (${r.company || 'sem empresa'})`;
  const rows: [string, unknown][] = lead
    ? [['Nome', r.name], ['E-mail', r.email], ['Empresa', r.company], ['Telefone', r.phone], ['Cota de interesse', r.interest], ['Mensagem', r.message]]
    : [['Nome', r.name], ['E-mail', r.email], ['Empresa', r.company], ['Mensagem', r.message]];
  const t = r.tracking || {};
  const utm = Object.keys(t).filter((k) => /^(utm_|fbclid|gclid)/.test(k)).map((k) => `${k}=${t[k]}`).join(' · ') || (lead ? 'ver mensagem' : 'acesso direto');
  const html = `<h2 style="font-family:sans-serif">${esc(subject)}</h2><table style="font-family:sans-serif;border-collapse:collapse">${rows
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#555">${k}</td><td style="padding:4px 0"><b>${esc(v)}</b></td></tr>`).join('')}
    <tr><td style="padding:4px 12px 4px 0;color:#555">Origem</td><td>${esc(t.pagina || 'site')} ${t.variante ? '(versão ' + esc(t.variante) + ')' : ''}</td></tr>
    <tr><td style="padding:4px 12px 4px 0;color:#555">Campanha</td><td>${esc(utm)}</td></tr></table>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: Deno.env.get('MAIL_FROM') ?? 'Site Smart Summit <site@smartsummit.com.br>',
      to: [Deno.env.get('MAIL_TO') ?? 'contato@smartsummit.com.br'],
      reply_to: r.email,
      subject,
      html,
    }),
  });
  return new Response(await res.text(), { status: res.ok ? 200 : 502 });
});

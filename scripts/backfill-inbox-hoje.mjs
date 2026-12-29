#!/usr/bin/env node
// Backfill inbox do dia (jojos 29/12/2026): refaz mensagens de hoje
// pra todos avaliadores (avaliacao/bifurcacao/cofre/desafio) a partir
// dos registros gravados, dedup sourceKey sem duplicar, cada um no
// proprio inbox. Log so contagem por tipo/avaliador, sem conteudo.
const API_URL = (process.env.THOR_REVIEW_API_URL || process.env.THOR_API_BASE ||
  'https://haxballboard.netlify.app')
  .replace(/\/api\/thor-review\/?$/, '').replace(/\/$/, '');
const SENHAS = ['THOR_OWNER_PASSWORD', 'THOR_REVIEW_PASSWORD_1']
  .map(nome => ({ nome, valor: process.env[nome] || '' }))
  .filter((c, i, a) => c.valor && a.findIndex(x => x.valor === c.valor) === i);
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo',
  year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
// Uma data ou lista (regenerar existentes, ex. 27/28 + hoje):
// THOR_INBOX_BACKFILL_DATES=2026-12-27,2026-12-28,2026-12-29
const dates = (process.env.THOR_INBOX_BACKFILL_DATES ||
  process.env.THOR_INBOX_BACKFILL_DATE || hoje)
  .split(',').map(d => d.trim()).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
if (!SENHAS.length) {
  console.error('Backfill inbox nao rodou: senha adm ausente no ambiente ' +
    '(THOR_OWNER_PASSWORD/THOR_REVIEW_PASSWORD_1).');
  process.exit(1);
}
let cookie = '', loginErro = '';
for (const c of SENHAS) {
  const login = await fetch(API_URL + '/api/thor-review/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password: c.valor }),
    signal: AbortSignal.timeout(15000) });
  if (login.ok) {
    cookie = (login.headers.get('set-cookie') || '').split(';')[0];
    console.log('Backfill inbox: base=' + API_URL + ' auth=' + c.nome);
    break;
  }
  loginErro = c.nome + ' HTTP ' + login.status;
  if (login.status !== 401) break;
}
if (!cookie) {
  console.error('Backfill inbox nao rodou: login adm falhou (' + loginErro +
    ') base=' + API_URL);
  process.exit(1);
}
let totalCriadas = 0, totalRegeneradas = 0, totalBif = 0;
for (const date of dates) {
const resp = await fetch(API_URL + '/api/thor-review/inbox/backfill', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: JSON.stringify({ date, regenerar: true }),
  signal: AbortSignal.timeout(120000) });
const data = await resp.json().catch(() => ({}));
if (!resp.ok) {
  console.error('Backfill inbox falhou HTTP ' + resp.status + ': ' +
    (data.error || 'sem detalhe'));
  process.exit(1);
}
totalCriadas += data.created || 0;
totalRegeneradas += data.regeneradas || 0;
totalBif += data.escaneados?.bifurcacao || 0;
console.log('Backfill inbox ' + data.date + ': criadas=' + data.created +
  ' regeneradas=' + (data.regeneradas || 0) +
  ' escaneados=' + JSON.stringify(data.escaneados || {}) +
  ' contagem=' + JSON.stringify(data.contagem));
console.log('Datas bifurcacao escaneadas (conjunto|registro|resumo|' +
  'avaliador|estado xN): ' + (data.escaneados?.bifurcacaoDatas || [])
  .map(d => [d.conjunto, d.registro, d.resumo, d.avaliador, d.estado]
    .join('|') + ' x' + d.n).join(' ; '));
}
console.log('RESUMO: backfill_inbox=True datas=' + dates.join(',') +
  ' criadas=' + totalCriadas + ' regeneradas=' + totalRegeneradas +
  ' escaneados_bifurcacao=' + totalBif);

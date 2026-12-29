#!/usr/bin/env node
// Backfill inbox do dia (jojos 29/12/2026): refaz mensagens de hoje
// pra todos avaliadores (avaliacao/bifurcacao/cofre/desafio) a partir
// dos registros gravados, dedup sourceKey sem duplicar, cada um no
// proprio inbox. Log so contagem por tipo/avaliador, sem conteudo.
const API_URL = (process.env.THOR_REVIEW_API_URL || process.env.THOR_API_BASE ||
  'https://haxballboard.netlify.app')
  .replace(/\/api\/thor-review\/?$/, '').replace(/\/$/, '');
const OWNER_PASSWORD = process.env.THOR_OWNER_PASSWORD ||
  process.env.THOR_REVIEW_PASSWORD_1 || '';
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo',
  year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const date = process.env.THOR_INBOX_BACKFILL_DATE || hoje;
if (!OWNER_PASSWORD) {
  console.error('Backfill inbox nao rodou: senha adm ausente no ambiente.');
  process.exit(1);
}
const login = await fetch(API_URL + '/api/thor-review/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ slot: '1', password: OWNER_PASSWORD }),
  signal: AbortSignal.timeout(15000) });
if (!login.ok) {
  console.error('Backfill inbox nao rodou: login adm HTTP ' + login.status);
  process.exit(1);
}
const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
const resp = await fetch(API_URL + '/api/thor-review/inbox/backfill', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: JSON.stringify({ date }), signal: AbortSignal.timeout(120000) });
const data = await resp.json().catch(() => ({}));
if (!resp.ok) {
  console.error('Backfill inbox falhou HTTP ' + resp.status + ': ' +
    (data.error || 'sem detalhe'));
  process.exit(1);
}
console.log('Backfill inbox ' + data.date + ': criadas=' + data.created +
  ' contagem=' + JSON.stringify(data.contagem));
console.log('RESUMO: backfill_inbox_hoje=True criadas=' + data.created +
  ' tipos=' + Object.keys(data.contagem || {}).join(','));

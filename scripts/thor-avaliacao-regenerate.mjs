#!/usr/bin/env node
// Adm: gera 5 lances NOVOS de avaliação humana do dia (janela de uma jogada,
// teto 30s) e substitui os publicados via /challenges/replace-day.
// Ordem segura: confere voto antes, gera em pasta temporária excluindo tudo
// que já foi usado (inclusive os de hoje), só troca depois que os 5 novos
// existem e o servidor valida. Velhos arquivados no servidor e localmente
// (<arquivo>.replaced-<hora>); nada é apagado. Se já houver avaliação no
// dia, o servidor recusa e nada muda.
// Uso (VPS; senha vem da config existente, nunca no chat):
//   sudo bash -c 'set -a; . /etc/default/jojo-thor-daily-challenge; set +a; \
//     cd /opt/jojo-hbr2-agent && node scripts/thor-avaliacao-regenerate.mjs \
//     2026-12-28 --confirm=2026-12-28'
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const date = args.find(a => /^\d{4}-\d{2}-\d{2}$/.test(a));
const confirm = (args.find(a => a.startsWith('--confirm=')) || '').slice(10);
const stamp = new Date().toISOString().slice(11, 19).replaceAll(':', '');
if (!date || confirm !== date) {
  console.error('Uso: node scripts/thor-avaliacao-regenerate.mjs AAAA-MM-DD --confirm=AAAA-MM-DD');
  process.exit(2);
}
const API_URL = (process.env.THOR_REVIEW_API_URL || '').replace(/\/$/, '');
const PASSWORD = process.env.THOR_REVIEW_PASSWORD_1 || '';
if (!API_URL || !PASSWORD) {
  console.error('Falta THOR_REVIEW_API_URL/THOR_REVIEW_PASSWORD_1 (carrega /etc/default/jojo-thor-daily-challenge).');
  process.exit(2);
}
const login = await fetch(API_URL + '/api/thor-review/login', { method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ slot: '1', password: PASSWORD }),
  signal: AbortSignal.timeout(20000) });
if (!login.ok) { console.error('Login adm falhou HTTP ' + login.status); process.exit(1); }
const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
const api = async (route, body) => {
  const r = await fetch(API_URL + '/api/thor-review' + route, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  return { ok: r.ok, status: r.status, body: await r.json().catch(() => ({})) };
};
// 1) Confere antes de gastar geração: dia existe? já tem avaliação?
const check = await api('/challenges/replace-day', { date, confirm, checkOnly: true });
console.log(JSON.stringify({ check: check.body }, null, 2));
if (!check.ok) process.exit(1);
if (!check.body.canReplace) {
  console.error('Não dá pra substituir: já tem avaliação nesse dia. Nada foi mudado.');
  process.exit(1);
}
// 2) Gera os 5 novos em pasta temporária, sem publicar (API desligada no
//    filho) e excluindo o histórico real inteiro.
const root = path.resolve(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent');
const dir = path.resolve(process.env.THOR_CHALLENGE_OUTPUT_DIR ||
  path.join(root, 'thor-human-review-challenges'));
const tmpDir = path.join(dir, '.regen-' + date + '-' + stamp);
await fs.mkdir(tmpDir, { recursive: true, mode: 0o750 });
const here = path.dirname(fileURLToPath(import.meta.url));
const gen = spawnSync(process.execPath,
  ['--max-old-space-size=192',
   path.join(here, 'generate-thor-daily-challenge.mjs'), date, '--slot=oficial-18h'],
  { stdio: 'inherit',
    env: { ...process.env, THOR_CHALLENGE_OUTPUT_DIR: tmpDir,
      THOR_CHALLENGE_HISTORY_DIR: dir,
      THOR_REVIEW_API_URL: '', THOR_REVIEW_PASSWORD_1: '' } });
if (gen.status !== 0) {
  console.error('Geração falhou; lances atuais continuam no ar. Temporários em ' + tmpDir);
  process.exit(gen.status ?? 1);
}
const items = [];
for (let i = 1; i <= 5; i++) {
  const slot = 'oficial-18h-' + i;
  const saved = JSON.parse(await fs.readFile(
    path.join(tmpDir, date + '-' + slot + '.json'), 'utf8'));
  items.push({ slot, play: saved.play, generator: saved.challenge?.generator });
  console.log(slot, saved.play.playId,
    (saved.play.origin?.windowSeconds ?? '?') + 's',
    saved.play.origin?.windowEndReason || '');
}
// 3) Troca no site (servidor valida janela/teto/distintos, arquiva velhos).
const replaced = await api('/challenges/replace-day', { date, confirm, items });
console.log(JSON.stringify({ replace: replaced.body }, null, 2));
if (!replaced.ok) {
  console.error('Servidor recusou a troca; lances atuais continuam no ar.');
  process.exit(1);
}
// 4) Arquivos locais: velhos viram backup datado, novos entram no lugar.
for (let i = 1; i <= 5; i++) {
  const name = date + '-oficial-18h-' + i + '.json';
  try { await fs.rename(path.join(dir, name), path.join(dir, name + '.replaced-' + stamp)); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
  await fs.rename(path.join(tmpDir, name), path.join(dir, name));
}
await fs.rmdir(tmpDir).catch(() => {});
console.log(JSON.stringify({ ok: true, date, replaced: true,
  playIds: items.map(it => it.play.playId),
  janelas: items.map(it => ({ segundos: it.play.origin?.windowSeconds ?? null,
    fim: it.play.origin?.windowEndReason ?? null })),
  note: '5 novos no ar (uma jogada, teto 30s); atualiza a página da avaliação.' }, null, 2));

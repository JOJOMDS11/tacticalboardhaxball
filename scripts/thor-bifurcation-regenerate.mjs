#!/usr/bin/env node
// Adm: gera 3 bifurcações NOVAS do dia (A/B visualmente diferentes,
// experiências distintas e diferentes das do conjunto atual) e substitui
// o conjunto publicado via endpoint /bifurcation/replace-set.
// Ordem segura: gera primeiro em pasta temporária; só troca no site
// depois que o conjunto novo existe e passa na validação do servidor.
// Se qualquer passo falhar, o conjunto atual continua no ar.
// Conjunto velho é arquivado no servidor e o arquivo local velho vira
// <data>.json.replaced-<hora> (nada é apagado). Se já houver voto no
// dia, o servidor recusa e nada muda.
// Uso (VPS; senha nunca no chat, vem da config existente):
//   sudo bash -c 'set -a; . /etc/default/jojo-thor-daily-challenge; set +a; \
//     cd /opt/jojo-hbr2-agent && node scripts/thor-bifurcation-regenerate.mjs \
//     2026-12-27 --confirm=2026-12-27'
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const date = args.find(a => /^\d{4}-\d{2}-\d{2}$/.test(a));
const confirm = (args.find(a => a.startsWith('--confirm=')) || '').slice(10);
const stamp = new Date().toISOString().slice(11, 19).replaceAll(':', '');
const salt = (args.find(a => a.startsWith('--salt=')) || '').slice(7) ||
  'regen-' + date + '-' + stamp;
if (!date || confirm !== date) {
  console.error('Uso: node scripts/thor-bifurcation-regenerate.mjs AAAA-MM-DD --confirm=AAAA-MM-DD');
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
// 1) Confere antes de gastar geração: conjunto existe? já tem voto?
const check = await api('/bifurcation/replace-set', { date, confirm, checkOnly: true });
console.log(JSON.stringify({ check: check.body }, null, 2));
if (!check.ok) process.exit(1);
if (!check.body.canReplace) {
  console.error('Não dá pra substituir: já tem voto/resumo nesse dia. Nada foi mudado.');
  process.exit(1);
}
// 2) Gera as 3 novas em pasta temporária, excluindo o conjunto atual
//    (playId/candidato e vizinhos do arquivo local) e sem publicar.
const root = path.resolve(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent');
const dir = path.resolve(process.env.THOR_BIFURCATION_OUTPUT_DIR ||
  path.join(root, 'thor-bifurcations'));
const tmpDir = path.join(dir, '.regen-' + date + '-' + stamp);
await fs.mkdir(tmpDir, { recursive: true, mode: 0o750 });
const here = path.dirname(fileURLToPath(import.meta.url));
const gen = spawnSync(process.execPath,
  [path.join(here, 'generate-thor-bifurcations.mjs'), date, '--salt=' + salt,
   '--no-publish', '--include-own-date-history', '--history-dir=' + dir,
   '--exclude-play-ids=' + (check.body.playIds || []).join(','),
   '--exclude-candidate-ids=' + (check.body.candidateIds || []).join(',')],
  { stdio: 'inherit',
    env: { ...process.env, THOR_BIFURCATION_OUTPUT_DIR: tmpDir } });
if (gen.status !== 0) {
  console.error('Geração falhou; conjunto atual continua no ar. Temporários em ' + tmpDir);
  process.exit(gen.status ?? 1);
}
const set = JSON.parse(await fs.readFile(path.join(tmpDir, date + '.json'), 'utf8'));
// 3) Troca no site (servidor valida A/B divergente, arquiva o velho).
const replaced = await api('/bifurcation/replace-set', { date, confirm, set });
console.log(JSON.stringify({ replace: replaced.body }, null, 2));
if (!replaced.ok) {
  console.error('Servidor recusou a troca; conjunto atual continua no ar.');
  process.exit(1);
}
// 4) Arquivo local: velho vira backup datado, novo entra no lugar.
const file = path.join(dir, date + '.json');
try {
  await fs.rename(file, file + '.replaced-' + stamp);
  console.log('Arquivo local velho guardado: ' + file + '.replaced-' + stamp);
} catch (e) { if (e.code !== 'ENOENT') throw e; }
await fs.rename(path.join(tmpDir, date + '.json'), file);
await fs.rmdir(tmpDir).catch(() => {});
console.log(JSON.stringify({ ok: true, date, replaced: true,
  playIds: set.items.map(i => i.playId), seedSalt: salt,
  note: '3 novas no ar; atualiza a página da bifurcação.' }, null, 2));

#!/usr/bin/env node
// Adm: apaga o conjunto LEGADO de 5 bifurcações (teste) do site/API e do
// arquivo local, e gera/publica as 3 novas distintas do dia com salt novo.
// Uso (VPS, config já existente, senha nunca no chat):
//   set -a; . /etc/default/jojo-thor-daily-challenge; set +a
//   node scripts/thor-bifurcation-replace-legacy.mjs 2026-12-27 --confirm=2026-12-27
// Sem --confirm igual à data, não apaga nada. Conjunto novo de 3 não apaga.
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const date = args.find(a => /^\d{4}-\d{2}-\d{2}$/.test(a));
const confirm = (args.find(a => a.startsWith('--confirm=')) || '').slice(10);
const salt = (args.find(a => a.startsWith('--salt=')) || '').slice(7) ||
  'regen-' + date + '-' + new Date().toISOString().slice(11, 19).replaceAll(':', '');
if (!date || confirm !== date) {
  console.error('Uso: node scripts/thor-bifurcation-replace-legacy.mjs AAAA-MM-DD --confirm=AAAA-MM-DD');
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
const del = await fetch(API_URL + '/api/thor-review/bifurcation/delete-legacy', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: JSON.stringify({ date, confirm }), signal: AbortSignal.timeout(30000) });
const delBody = await del.json().catch(() => ({}));
console.log(JSON.stringify({ deleteLegacy: delBody }, null, 2));
if (!del.ok) process.exit(1);
// Arquivo local do dia: só remove se for legado (5/v1/testOnly). Se já for
// o conjunto novo de 3, mantém e o gerador só republica na API limpa.
const root = path.resolve(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent');
const dir = path.resolve(process.env.THOR_BIFURCATION_OUTPUT_DIR || path.join(root, 'thor-bifurcations'));
const file = path.join(dir, date + '.json');
try {
  const local = JSON.parse(await fs.readFile(file, 'utf8'));
  if (local.items?.length !== 3 || local.bifurcationVersion === 'thor-bifurcation-v1' || local.testOnly) {
    await fs.unlink(file);
    console.log('Arquivo local legado removido: ' + file);
  } else console.log('Arquivo local já é o conjunto novo de 3; mantido pra republicar.');
} catch (e) { if (e.code !== 'ENOENT') throw e; }
// Gera as 3 novas distintas (seed data+salt, sem repetir experiência de
// outros dias) e publica na API.
const here = path.dirname(fileURLToPath(import.meta.url));
const gen = spawnSync(process.execPath,
  [path.join(here, 'generate-thor-bifurcations.mjs'), date, '--salt=' + salt],
  { stdio: 'inherit', env: process.env });
process.exit(gen.status ?? 1);

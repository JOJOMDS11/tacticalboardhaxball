#!/usr/bin/env node
// Publica o laboratorio JA GERADO local (v5) no site via API adm/Blobs,
// sem token GitHub e sem regenerar/duplicar (servidor dedupe por sha).
// Senha so do ambiente da VPS, nunca no chat/codigo.
import fs from 'node:fs/promises';
import path from 'node:path';

const base = String(process.env.THOR_REVIEW_API_URL || process.env.THOR_API_BASE ||
  process.env.HBR2_SITE_URL || 'https://haxballboard.netlify.app').replace(/\/$/, '');
const password = process.env.THOR_OWNER_PASSWORD || process.env.THOR_REVIEW_PASSWORD_1 || '';
const roots = [process.env.HBR2_MODELS_DIR,
  path.join(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent', 'models'),
  '/opt/jojo-hbr2-agent/models'].filter(Boolean);
async function readJson(file) { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return null; } }
let modelsDir = null, index = null;
for (const root of roots) { index = await readJson(path.join(root, 'html-versions.json')); if (index?.items?.length) { modelsDir = root; break; } }
if (!index?.items?.length) { console.log('RESUMO: lab publicar FALHOU sem html-versions.json local em ' + roots.join(',')); process.exit(1); }
const entry = index.items.slice().sort((a, b) => Number(b.version) - Number(a.version))[0];
const folder = path.join(modelsDir, entry.date);
const html = await fs.readFile(path.join(folder, 'desafio-v' + entry.version + '.html'), 'utf8').catch(() => '');
if (!html) { console.log('RESUMO: lab publicar FALHOU html local v' + entry.version + ' nao achado em ' + folder); process.exit(1); }
const report = await fs.readFile(path.join(folder, 'relatorio.md'), 'utf8').catch(() => '');
if (!password) { console.log('RESUMO: lab publicar FALHOU senha adm ausente no ambiente da VPS (THOR_REVIEW_PASSWORD_1)'); process.exit(1); }
const login = await fetch(base + '/api/thor-review/login', { method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ slot: '1', password }) });
if (!login.ok) { console.log('RESUMO: lab publicar FALHOU login adm HTTP ' + login.status); process.exit(1); }
const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
const r = await fetch(base + '/api/thor-review/lab/publish', { method: 'POST',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: JSON.stringify({ date: entry.date, version: entry.version, modelId: entry.modelId,
    html, report, summary: entry.summary || {}, items: index.items }) });
const out = await r.json().catch(() => ({}));
if (!r.ok || !out.ok) { console.log('RESUMO: lab publicar FALHOU HTTP ' + r.status + ' ' + (out.error || '')); process.exit(1); }
console.log('lab v' + out.version + ' ' + out.date + ' publicado no site (blobs, so adm)' +
  (out.duplicado ? ' — ja estava la, sem duplicar' : '') + ' url=' + out.url);
console.log('RESUMO: lab_v' + out.version + '_site=True duplicado=' + !!out.duplicado + ' sem_token_github=True');

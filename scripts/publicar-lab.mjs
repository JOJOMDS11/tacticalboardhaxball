#!/usr/bin/env node
// Publica o laboratorio JA GERADO local (v5) no site via API adm/Blobs,
// sem token GitHub e sem regenerar/duplicar (servidor dedupe por sha).
// Senha so do ambiente da VPS, nunca no chat/codigo/log.
//
// Conserto 29/12/2026 (login adm HTTP 401): THOR_API_BASE na VPS ja
// vem com /api/thor-review no fim. Este script nao tirava o sufixo e
// o login ia pra /api/thor-review/api/thor-review/login -> 401
// "Sessao necessaria" mesmo com senha certa (fundamentos/backfill,
// que tiram o sufixo, logavam). Agora normaliza igual e diagnostica
// sem segredo: base + nome da variavel da senha + HTTP/erro.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function normalizeBase(raw) {
  let base = String(raw || 'https://haxballboard.netlify.app').trim()
    .replace(/\/+$/, '');
  while (/\/api\/thor-review$/i.test(base))
    base = base.replace(/\/api\/thor-review$/i, '').replace(/\/+$/, '');
  return base || 'https://haxballboard.netlify.app';
}
export function baseDoAmbiente(env = process.env) {
  return normalizeBase(env.THOR_REVIEW_API_URL || env.THOR_API_BASE ||
    env.HBR2_SITE_URL || 'https://haxballboard.netlify.app');
}
export function senhasDoAmbiente(env = process.env) {
  const out = [];
  for (const nome of ['THOR_OWNER_PASSWORD', 'THOR_REVIEW_PASSWORD_1']) {
    const valor = env[nome] || '';
    if (valor && !out.some(c => c.valor === valor)) out.push({ nome, valor });
  }
  return out;
}
export async function loginAdm(base, candidatas, fetchImpl = fetch) {
  const tentativas = [];
  for (const c of candidatas) {
    const login = await fetchImpl(base + '/api/thor-review/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slot: '1', password: c.valor }),
      signal: AbortSignal.timeout(15000) });
    if (login.ok) return { ok: true, variavel: c.nome, tentativas,
      cookie: (login.headers.get('set-cookie') || '').split(';')[0] };
    const erro = await login.json().catch(() => ({}));
    tentativas.push({ variavel: c.nome, http: login.status,
      erro: String(erro.error || '').slice(0, 120) });
    if (login.status !== 401) break; // 429/503 nao e senha
  }
  return { ok: false, tentativas };
}

async function main() {
  const base = baseDoAmbiente();
  const candidatas = senhasDoAmbiente();
  const roots = [process.env.HBR2_MODELS_DIR,
    path.join(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent', 'models'),
    '/opt/jojo-hbr2-agent/models'].filter(Boolean);
  const readJson = async file => {
    try { return JSON.parse(await fs.readFile(file, 'utf8')); }
    catch { return null; }
  };
  let modelsDir = null, index = null;
  for (const root of roots) {
    index = await readJson(path.join(root, 'html-versions.json'));
    if (index?.items?.length) { modelsDir = root; break; }
  }
  if (!index?.items?.length) {
    console.log('RESUMO: lab publicar FALHOU sem html-versions.json local em ' + roots.join(','));
    process.exit(1);
  }
  const entry = index.items.slice().sort((a, b) => Number(b.version) - Number(a.version))[0];
  const folder = path.join(modelsDir, entry.date);
  const html = await fs.readFile(path.join(folder, 'desafio-v' + entry.version + '.html'), 'utf8').catch(() => '');
  if (!html) {
    console.log('RESUMO: lab publicar FALHOU html local v' + entry.version + ' nao achado em ' + folder);
    process.exit(1);
  }
  const report = await fs.readFile(path.join(folder, 'relatorio.md'), 'utf8').catch(() => '');
  console.log('lab publicar: base=' + base + ' rota=/api/thor-review/lab/publish senha=' +
    (candidatas.length ? 'presente (' + candidatas.map(c => c.nome).join(',') + ')' : 'AUSENTE'));
  if (!candidatas.length) {
    console.log('RESUMO: lab publicar FALHOU senha adm ausente no ambiente da VPS (THOR_OWNER_PASSWORD/THOR_REVIEW_PASSWORD_1)');
    process.exit(1);
  }
  const login = await loginAdm(base, candidatas);
  if (!login.ok) {
    console.log('RESUMO: lab publicar FALHOU login adm base=' + base + ' tentativas=' + JSON.stringify(login.tentativas));
    process.exit(1);
  }
  const r = await fetch(base + '/api/thor-review/lab/publish', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: login.cookie },
    body: JSON.stringify({ date: entry.date, version: entry.version, modelId: entry.modelId,
      html, report, summary: entry.summary || {}, items: index.items }),
    signal: AbortSignal.timeout(60000) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || !out.ok) {
    console.log('RESUMO: lab publicar FALHOU HTTP ' + r.status + ' ' + (out.error || '') + ' base=' + base);
    process.exit(1);
  }
  console.log('lab v' + out.version + ' ' + out.date + ' publicado no site (blobs, so adm)' +
    (out.duplicado ? ' — ja estava la, sem duplicar' : '') + ' url=' + out.url);
  console.log('RESUMO: lab_v' + out.version + '_site=True duplicado=' + !!out.duplicado +
    ' sem_token_github=True auth=' + login.variavel);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();

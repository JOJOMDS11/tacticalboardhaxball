#!/usr/bin/env node
// Gera o desafio diário de avaliação humana a partir da memória real do THOR.
//
// Somente leitura sobre a memória (/var/lib/jojo-hbr2-agent/replay-features.jsonl
// ou HBR2_REPLAY_FEATURES_FILE). Não usa .hbr2 de replays/, não inicia treino,
// não altera modelo ativo, missão v14, física nem tactical-knowledge.json.
//
// Persistência: grava <saída>/<data>.json com flag exclusiva (nunca sobrescreve
// dia anterior) e, se THOR_REVIEW_API_URL + THOR_REVIEW_PASSWORD_1 estiverem no
// ambiente privado do serviço, registra o desafio na API da avaliação humana.
// Sem API configurada, o desafio fica persistido localmente e o relatório diz
// exatamente o que falta — nada é fabricado.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseReplayFeatures, buildDailyChallenge } from '../thor-human-review/challenge/from-memory.mjs';

const ROOT = path.resolve(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent');
const INPUT = path.resolve(process.env.HBR2_REPLAY_FEATURES_FILE || path.join(ROOT, 'replay-features.jsonl'));
const OUTPUT_DIR = path.resolve(process.env.THOR_CHALLENGE_OUTPUT_DIR ||
  path.join(ROOT, 'thor-human-review-challenges'));
const API_URL = (process.env.THOR_REVIEW_API_URL || '').replace(/\/$/, '');
const OWNER_PASSWORD = process.env.THOR_REVIEW_PASSWORD_1 || '';

function todayInSaoPaulo() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const value = type => parts.find(part => part.type === type)?.value;
  return value('year') + '-' + value('month') + '-' + value('day');
}
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) throw new Error('Data inválida. Use AAAA-MM-DD.');
  const parsed = new Date(value + 'T12:00:00Z');
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value)
    throw new Error('Data inválida.');
  return value;
}
async function usedPlayIds() {
  let names = [];
  try { names = await fs.readdir(OUTPUT_DIR); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const used = [];
  for (const name of names.filter(n => /^\d{4}-\d{2}-\d{2}\.json$/.test(n))) {
    try {
      const saved = JSON.parse(await fs.readFile(path.join(OUTPUT_DIR, name), 'utf8'));
      if (saved?.challenge?.playId) used.push(saved.challenge.playId);
    } catch { /* arquivo ilegível não apaga nem bloqueia os demais dias */ }
  }
  return used;
}
async function publishToApi(result) {
  if (!API_URL || !OWNER_PASSWORD)
    return { status: 'local_only', reason: 'THOR_REVIEW_API_URL e/ou THOR_REVIEW_PASSWORD_1 não configurados no ambiente privado do serviço.' };
  const login = await fetch(API_URL + '/api/thor-review/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password: OWNER_PASSWORD }),
    signal: AbortSignal.timeout(15000)
  });
  if (!login.ok) throw new Error('Login na API da avaliação falhou com HTTP ' + login.status + '.');
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  if (!cookie) throw new Error('API da avaliação não devolveu sessão.');
  const response = await fetch(API_URL + '/api/thor-review/challenges', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ date: result.date, play: result.play, generator: result.challenge.generator }),
    signal: AbortSignal.timeout(20000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error('Registro do desafio falhou com HTTP ' + response.status + ': ' + (body.error || ''));
  return { status: body.created ? 'published' : 'already_existed', challenge: body.challenge };
}

async function main() {
  const date = validDate(process.argv[2] || todayInSaoPaulo());
  let raw;
  try { raw = await fs.readFile(INPUT, 'utf8'); }
  catch (error) {
    if (error.code === 'ENOENT') {
      console.log(JSON.stringify({ ok: false, date, source: INPUT,
        reason: 'Memória do THOR não encontrada neste ambiente: falta o arquivo replay-features.jsonl persistido pelo agente na VPS. Nenhum desafio foi fabricado.',
        trainingStarted: false, modelTouched: false }, null, 2));
      process.exitCode = 2;
      return;
    }
    throw error;
  }
  const { rows, invalidLines } = parseReplayFeatures(raw);
  const result = buildDailyChallenge({ rows, invalidLines, date, usedPlayIds: await usedPlayIds() });
  if (!result.ok) {
    console.log(JSON.stringify({ ...result, source: INPUT,
      trainingStarted: false, modelTouched: false, memoryMutated: false }, null, 2));
    process.exitCode = 2;
    return;
  }
  await fs.mkdir(OUTPUT_DIR, { recursive: true, mode: 0o750 });
  const file = path.join(OUTPUT_DIR, date + '.json');
  let created = true;
  try {
    await fs.writeFile(file, JSON.stringify(result, null, 2) + '\n', { mode: 0o640, flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    created = false; // dia já gerado: preserva o original, nunca sobrescreve
  }
  const saved = created ? result : JSON.parse(await fs.readFile(file, 'utf8'));
  const publication = await publishToApi(saved);
  console.log(JSON.stringify({
    ok: true, date, created, file, publication,
    audit: result.audit, challenge: saved.challenge,
    trainingStarted: false, modelTouched: false, memoryMutated: false
  }, null, 2));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

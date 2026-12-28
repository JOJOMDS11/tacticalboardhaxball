#!/usr/bin/env node
// Gera a AVALIAÇÃO HUMANA do THOR (sistema principal): 5 lances oficiais
// por dia (oficial-18h-1..5) a partir da memória real, mais o lance de
// teste #00 quando pedido (--slot=teste). Bifurcação A/B é secundária e
// tem gerador próprio (3/dia).
//
// Somente leitura sobre a memória (/var/lib/jojo-hbr2-agent/replay-features.jsonl
// ou HBR2_REPLAY_FEATURES_FILE), em streaming linha a linha com coletor com
// teto — nunca carrega o arquivo inteiro (OOM na VPS com heap ~256 MB).
// Não usa .hbr2, não inicia treino, não altera modelo ativo, missão v14,
// física nem tactical-knowledge.json.
//
// Persistência: <saída>/<data>-<slot>.json com escrita exclusiva (nunca
// sobrescreve lance/dia anterior; lance já gerado é republicado como está)
// e, com THOR_REVIEW_API_URL + THOR_REVIEW_PASSWORD_1 no ambiente privado,
// registra cada lance na API. Sem API, fica local e o relatório diz o que
// falta — nada é fabricado.
import fs from 'node:fs/promises';
import path from 'node:path';
import { streamMemoryAudit, buildDailyReviewSet, buildDailyChallenge,
  createDailyReviewCollector, OFFICIAL_REVIEW_SLOTS, DAILY_REVIEW_COUNT }
  from '../thor-human-review/challenge/from-memory.mjs';

const ROOT = path.resolve(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent');
const INPUT = path.resolve(process.env.HBR2_REPLAY_FEATURES_FILE || path.join(ROOT, 'replay-features.jsonl'));
const OUTPUT_DIR = path.resolve(process.env.THOR_CHALLENGE_OUTPUT_DIR ||
  path.join(ROOT, 'thor-human-review-challenges'));
// Historico de lances ja usados pode vir de outra pasta (regeneracao adm
// gera em pasta temporaria excluindo tudo que ja foi usado, inclusive hoje).
const HISTORY_DIR = path.resolve(process.env.THOR_CHALLENGE_HISTORY_DIR || OUTPUT_DIR);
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
const fileFor = (date, slot) => path.join(OUTPUT_DIR, date + '-' + slot + '.json');
async function readSaved(date, slot) {
  try { return JSON.parse(await fs.readFile(fileFor(date, slot), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
async function usedHistory() {
  const used = [], experiences = [];
  for (const dir of new Set([HISTORY_DIR, OUTPUT_DIR])) {
  let names = [];
  try { names = await fs.readdir(dir); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  for (const name of names.filter(n => /^\d{4}-\d{2}-\d{2}(-(teste|oficial-18h(-\d)?))?\.json$/.test(n))) {
    try {
      const saved = JSON.parse(await fs.readFile(path.join(dir, name), 'utf8'));
      if (saved?.challenge?.playId) { used.push(saved.challenge.playId);
        if (saved.challenge.provenance) experiences.push({ playId: saved.challenge.playId, provenance: saved.challenge.provenance }); }
    } catch { /* arquivo ilegível não apaga nem bloqueia os demais dias */ }
  }
  }
  return { usedPlayIds: used, usedExperiences: experiences };
}
let sessionCookie = null;
async function apiSession() {
  if (sessionCookie) return sessionCookie;
  const login = await fetch(API_URL + '/api/thor-review/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password: OWNER_PASSWORD }),
    signal: AbortSignal.timeout(15000)
  });
  if (!login.ok) throw new Error('Login na API da avaliação falhou com HTTP ' + login.status + '.');
  sessionCookie = (login.headers.get('set-cookie') || '').split(';')[0];
  if (!sessionCookie) throw new Error('API da avaliação não devolveu sessão.');
  return sessionCookie;
}
async function publishToApi(result) {
  if (!API_URL || !OWNER_PASSWORD)
    return { status: 'local_only', reason: 'THOR_REVIEW_API_URL e/ou THOR_REVIEW_PASSWORD_1 não configurados no ambiente privado do serviço.' };
  const response = await fetch(API_URL + '/api/thor-review/challenges', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: await apiSession() },
    body: JSON.stringify({ date: result.date, slot: result.slot, play: result.play, generator: result.challenge.generator }),
    signal: AbortSignal.timeout(20000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error('Registro do lance falhou com HTTP ' + response.status + ': ' + (body.error || ''));
  return { status: body.created ? 'published' : 'already_existed', challenge: body.challenge };
}

let cachedFocus = null;
async function secondaryFocus() {
  if (cachedFocus) return cachedFocus;
  const fromEnv = process.env.THOR_SECONDARY_FOCUS;
  if (fromEnv) return cachedFocus = fromEnv;
  if (API_URL && OWNER_PASSWORD) {
    try {
      const r = await fetch(API_URL + '/api/thor-review/focus',
        { headers: { Cookie: await apiSession() }, signal: AbortSignal.timeout(15000) });
      const body = await r.json().catch(() => ({}));
      if (r.ok && body.secondaryFocus) return cachedFocus = body.secondaryFocus;
    } catch { /* sem API, vale o padrão defesa/GK */ }
  }
  return cachedFocus = 'defesa-posicionamento-gk';
}

// Gera os slots pedidos de um dia (5 oficiais ou o teste #00). Slot já
// existente nunca é regenerado/sobrescrito: republica o salvo. Só os
// faltantes entram na seleção, distintos de tudo que já foi usado.
async function generateDay(date, slots) {
  await fs.mkdir(OUTPUT_DIR, { recursive: true, mode: 0o750 });
  const existing = new Map();
  for (const slot of slots) {
    const saved = await readSaved(date, slot);
    if (saved) existing.set(slot, saved);
  }
  const missing = slots.filter(slot => !existing.has(slot));
  let audit = null;
  const created = new Map();
  if (missing.length) {
    const focus = await secondaryFocus();
    const { usedPlayIds: used, usedExperiences } = await usedHistory();
    const collector = createDailyReviewCollector({ date, usedPlayIds: used, usedExperiences, secondaryFocus: focus });
    try {
      audit = await streamMemoryAudit(INPUT, {
        onExperience: experience => collector.addExperience(experience)
      });
    } catch (error) {
      if (error.code === 'ENOENT') return { ok: false, date, source: INPUT,
        reason: 'Memória do THOR não encontrada neste ambiente: falta o arquivo replay-features.jsonl persistido pelo agente na VPS. Nenhum lance foi fabricado.',
        trainingStarted: false, modelTouched: false, memoryMutated: false };
      throw error;
    }
    const pool = collector.finish();
    let items;
    if (missing.length === 1 && missing[0] === 'teste') {
      const single = buildDailyChallenge({ experiences: pool.experiences, audit,
        date, slot: 'teste', usedPlayIds: used, usedExperiences, secondaryFocus: focus });
      if (!single.ok) return { ...single, source: INPUT };
      items = [{ slot: 'teste', challenge: single.challenge, play: single.play }];
    } else {
      // Índices reais dos slots faltantes (ex.: só faltam 4 e 5).
      const startIndex = Number(missing[0].slice(-1)) || 1;
      const set = buildDailyReviewSet({ experiences: pool.experiences, audit, date,
        usedPlayIds: used, secondaryFocus: focus,
        count: missing.length, startIndex });
      if (!set.ok) return { ...set, source: INPUT };
      items = set.items.map((item, i) => ({ ...item, slot: missing[i],
        challenge: { ...item.challenge, slot: missing[i],
          itemIndex: Number(missing[i].slice(-1)) || item.challenge.itemIndex } }));
    }
    for (const item of items) {
      const result = { ok: true, date, slot: item.slot, challenge: item.challenge,
        play: item.play, audit, trainingStarted: false, modelTouched: false,
        memoryMutated: false };
      try {
        await fs.writeFile(fileFor(date, item.slot),
          JSON.stringify(result, null, 2) + '\n', { mode: 0o640, flag: 'wx' });
        created.set(item.slot, result);
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        existing.set(item.slot, await readSaved(date, item.slot));
      }
    }
  }
  const out = [];
  for (const slot of slots) {
    const saved = created.get(slot) || existing.get(slot);
    const publication = await publishToApi(saved);
    out.push({ slot, itemIndex: saved.challenge.itemIndex ?? null,
      created: created.has(slot), file: fileFor(date, slot), publication,
      playId: saved.challenge.playId, kind: saved.challenge.kind,
      label: saved.challenge.label });
  }
  return { ok: true, date, dailyTotal: slots.length === 1 && slots[0] === 'teste'
      ? 1 : DAILY_REVIEW_COUNT,
    recovered: date < todayInSaoPaulo(), items: out,
    audit: audit ? { records: audit.records, distinctMatches: audit.distinctMatches,
      stateSamples: audit.stateSamples, eligibleExperiences: audit.eligibleExperiences,
      rejected: audit.rejected, decisionSources: audit.decisionSources,
      curated: audit.curated || null } : null,
    trainingStarted: false, modelTouched: false, memoryMutated: false };
}

async function main() {
  const args = process.argv.slice(2);
  const slotArg = args.find(a => a.startsWith('--slot='))?.slice(7) ||
    (args.includes('--teste') ? 'teste' : 'oficial-18h');
  if (!['teste', 'oficial-18h', ...OFFICIAL_REVIEW_SLOTS].includes(slotArg))
    throw new Error('Slot inválido. Use --slot=teste ou --slot=oficial-18h (gera os 5 lances).');
  const date = validDate(args.find(a => /^\d{4}-\d{2}-\d{2}$/.test(a)) || todayInSaoPaulo());
  // Oficial = os 5 lances do dia; slot oficial-18h-N isolado gera só ele.
  const slots = slotArg === 'teste' ? ['teste']
    : slotArg === 'oficial-18h' ? OFFICIAL_REVIEW_SLOTS : [slotArg];
  if (args.includes('--recover-missing')) {
    const from = validDate(args.find(a => a.startsWith('--from='))?.slice(7) || date);
    const to = validDate(args.find(a => a.startsWith('--to='))?.slice(5) || todayInSaoPaulo());
    const recovered = [], skipped = [];
    for (let d = new Date(from + 'T12:00:00Z'); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
      const day = d.toISOString().slice(0, 10);
      const r = await generateDay(day, OFFICIAL_REVIEW_SLOTS);
      const made = r.ok ? r.items.filter(i => i.created).length : 0;
      (made ? recovered : skipped).push({ date: day, created: made,
        total: r.ok ? r.items.length : 0, reason: r.reason || r.items?.[0]?.publication?.status });
      if (!r.ok) break;
    }
    console.log(JSON.stringify({ ok: true, recoverMissing: true, from, to,
      dailyTotal: DAILY_REVIEW_COUNT, recovered, skipped,
      trainingStarted: false, modelTouched: false, memoryMutated: false }, null, 2));
    return;
  }
  const out = await generateDay(date, slots);
  console.log(JSON.stringify(out, null, 2));
  if (!out.ok) process.exitCode = 2;
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

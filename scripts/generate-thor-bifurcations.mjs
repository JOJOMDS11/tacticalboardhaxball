#!/usr/bin/env node
// Gera as 3 bifurcações diárias (secundárias; avaliação humana é a principal, 5 lances/dia) do THOR a partir da memória real (VPS).
// Somente leitura sobre replay-features.jsonl; nunca usa .hbr2, nunca
// inventa lance, nunca treina, nunca toca modelo ativo/física/
// tactical-knowledge.json. Persiste o conjunto do dia com escrita exclusiva
// e publica na API (mesmo login do proprietário) quando configurada.
// Baixa prioridade: Nice no systemd + setPriority aqui; repetições 30–100
// escolhidas medindo o tempo de um par piloto A/B.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { streamMemoryAudit } from '../thor-human-review/challenge/from-memory.mjs';
import { buildDailyBifurcationSet, createBifurcationCandidateCollector }
  from '../thor-human-review/bifurcation/engine.mjs';

try { os.setPriority(10); } catch { /* systemd Nice=10 cobre */ }

const ROOT = path.resolve(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent');
const INPUT = path.resolve(process.env.HBR2_REPLAY_FEATURES_FILE ||
  path.join(ROOT, 'replay-features.jsonl'));
const OUTPUT_DIR = path.resolve(process.env.THOR_BIFURCATION_OUTPUT_DIR ||
  path.join(ROOT, 'thor-bifurcations'));
// Regeneração adm (substituir conjunto do dia): gera em pasta temporária
// lendo o histórico da pasta oficial, exclui as experiências do conjunto
// velho e NÃO publica — quem troca é o endpoint replace-set validado.
const cliArg = name => { const a = process.argv.slice(2).find(x => x.startsWith('--' + name + '='));
  return a ? a.slice(name.length + 3) : ''; };
const HISTORY_DIR = path.resolve(cliArg('history-dir') || OUTPUT_DIR);
const NO_PUBLISH = process.argv.includes('--no-publish');
const INCLUDE_OWN_DATE = process.argv.includes('--include-own-date-history');
const EXCLUDE_PLAY_IDS = cliArg('exclude-play-ids').split(',').filter(Boolean);
const EXCLUDE_CANDIDATE_IDS = cliArg('exclude-candidate-ids').split(',').filter(Boolean);
const API_URL = (process.env.THOR_REVIEW_API_URL || '').replace(/\/$/, '');
const OWNER_PASSWORD = process.env.THOR_REVIEW_PASSWORD_1 || '';
const BUDGET_MS = Math.max(5000, Number(process.env.THOR_BIFURCATION_BUDGET_MS) || 30000);

function todayInSaoPaulo() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const value = type => parts.find(part => part.type === type)?.value;
  return value('year') + '-' + value('month') + '-' + value('day');
}
// Experiências já usadas em OUTROS dias: candidato, playId e lance vizinho
// da mesma partida nunca voltam (era a mesma jogada repetida). O arquivo do
// próprio dia fica fora pra regeneração com --salt poder trocar o conjunto.
async function usedHistory(exceptDate) {
  let names = [];
  try { names = await fs.readdir(HISTORY_DIR); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const candidateIds = [], playIds = [], experiences = [];
  for (const name of names.filter(n => /^\d{4}-\d{2}-\d{2}\.json$/.test(n) &&
      (INCLUDE_OWN_DATE || n !== exceptDate + '.json'))) {
    try {
      const saved = JSON.parse(await fs.readFile(path.join(HISTORY_DIR, name), 'utf8'));
      for (const item of saved.items || []) {
        if (item.candidateId) candidateIds.push(item.candidateId);
        if (item.playId) playIds.push(item.playId);
        if (item.provenance) experiences.push({ playId: item.playId, ...item.provenance });
      }
    } catch { /* arquivo ilegível não apaga nem bloqueia os demais dias */ }
  }
  return { candidateIds, playIds, experiences };
}
async function publishToApi(set) {
  if (!Array.isArray(set.items) || set.items.length !== 3 ||
      set.bifurcationVersion === 'thor-bifurcation-v1')
    return { status: 'legacy_test_only',
      reason: 'Conjunto legado de 5 é teste fora do treino; não republicado como conjunto novo.' };
  if (!API_URL || !OWNER_PASSWORD)
    return { status: 'local_only',
      reason: 'THOR_REVIEW_API_URL e/ou THOR_REVIEW_PASSWORD_1 não configurados; conjunto persistido na VPS, nada fabricado.' };
  const login = await fetch(API_URL + '/api/thor-review/login', { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password: OWNER_PASSWORD }),
    signal: AbortSignal.timeout(20000) });
  if (!login.ok) throw new Error('Login na API falhou com HTTP ' + login.status + '.');
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const response = await fetch(API_URL + '/api/thor-review/bifurcation', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify(set), signal: AbortSignal.timeout(60000) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error('Publicação das bifurcações falhou com HTTP ' + response.status +
      ': ' + (body.error || ''));
  return { status: body.created ? 'published' : 'already_existed' };
}

async function main() {
  const dateArg = process.argv.slice(2).find(a => /^\d{4}-\d{2}-\d{2}$/.test(a));
  const date = dateArg || todayInSaoPaulo();
  // Regenerar o mesmo dia trocando as jogadas: --salt novo (ou env). Sem
  // salt, a seleção é determinística por data de propósito.
  const saltArg = process.argv.slice(2).find(a => a.startsWith('--salt='));
  const seedSalt = (saltArg ? saltArg.slice(7) : process.env.THOR_BIFURCATION_SEED_SALT || '').trim();
  await fs.mkdir(OUTPUT_DIR, { recursive: true, mode: 0o750 });
  const file = path.join(OUTPUT_DIR, date + '.json');
  let set = null, created = false;
  try {
    set = JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!set) {
    // Streaming linha a linha + coletor com teto: nunca carregar o arquivo
    // inteiro, as 163 mil amostras ou milhares de experiências/candidatos
    // de uma vez (OOM com heap de ~256 MB na VPS).
    const used = await usedHistory(date);
    used.playIds.push(...EXCLUDE_PLAY_IDS);
    used.candidateIds.push(...EXCLUDE_CANDIDATE_IDS);
    const collector = createBifurcationCandidateCollector({ date, seedSalt,
      usedCandidateIds: used.candidateIds, usedPlayIds: used.playIds,
      usedExperiences: used.experiences });
    let audit;
    try {
      audit = await streamMemoryAudit(INPUT, {
        onExperience: experience => collector.addExperience(experience)
      });
    } catch (error) {
      if (error.code === 'ENOENT') {
        console.log(JSON.stringify({ ok: false, date, source: INPUT,
          reason: 'Memória do THOR não encontrada neste ambiente; nenhuma bifurcação foi fabricada.',
          trainingStarted: false, modelTouched: false, memoryMutated: false }, null, 2));
        process.exitCode = 2;
        return;
      }
      throw error;
    }
    const pool = collector.finish();
    set = buildDailyBifurcationSet({ candidates: pool.candidates,
      totalCandidates: pool.totalCandidates,
      retainedCandidates: pool.retainedCandidates,
      date, seedSalt, usedCandidateIds: used.candidateIds,
      usedPlayIds: used.playIds, usedExperiences: used.experiences,
      budgetMs: BUDGET_MS });
    if (!set.ok) {
      console.log(JSON.stringify({ ...set, source: INPUT, audit }, null, 2));
      process.exitCode = 2;
      return;
    }
    try {
      await fs.writeFile(file, JSON.stringify(set, null, 2) + '\n',
        { mode: 0o640, flag: 'wx' });
      created = true;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      set = JSON.parse(await fs.readFile(file, 'utf8'));
    }
  }
  const publication = NO_PUBLISH
    ? { status: 'not_published', reason: '--no-publish: conjunto só local, troca via replace-set.' }
    : await publishToApi(set);
  console.log(JSON.stringify({ ok: true, date, created, file, publication,
    quota: set.quota, candidates: set.candidates, candidatePool: set.candidatePool,
    curatedItems: set.items.filter(i => i.curated).length,
    seedSalt: set.seedSalt || null, playIds: set.items.map(i => i.playId),
    items: set.items.map(item => ({ itemId: item.itemId, category: item.category,
      selectionMode: item.selectionMode, focal: item.focalLabel,
      doubt: item.thorPreference.doubt, repetitions: item.simulation.repetitions,
      frequentOutcomeA: item.simulation.branches.A.frequentOutcome,
      frequentOutcomeB: item.simulation.branches.B.frequentOutcome })),
    trainingStarted: false, modelTouched: false, memoryMutated: false }, null, 2));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

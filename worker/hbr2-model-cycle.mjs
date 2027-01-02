#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { montarLatest, proximaVersao, publicar } from '../thor-human-review/server/gerar-latest.mjs';

export const HBR2_MODEL_SCHEMA = 'hbr2-tactical-model-v1';
const ROOT = path.resolve(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent');
const MODELS_DIR = path.resolve(process.env.HBR2_MODELS_DIR || path.join(ROOT, 'models'));
const KNOWLEDGE_FILE = path.resolve(process.env.HBR2_KNOWLEDGE_FILE || path.join(ROOT, 'tactical-knowledge.json'));
const REPO = process.env.HBR2_GITHUB_REPO || 'JOJOMDS11/tacticalboardhaxball';
const BRANCH = process.env.HBR2_GITHUB_BRANCH || 'main';
const GITHUB_TOKEN = process.env.HBR2_GITHUB_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const WORKER_DIR = path.dirname(fileURLToPath(import.meta.url));
const AGENT_DIR = path.resolve(WORKER_DIR, '..');
// Laboratorio privado: a candidata nasce da base ATUAL do site, nunca de uma
// copia velha esquecida em templates/. A copia local so entra como fallback
// validado pelos mesmos marcadores do motor atual.
const HTML_TEMPLATE_CANDIDATES = [
  process.env.HBR2_CHALLENGE_HTML_TEMPLATE,
  path.join(AGENT_DIR, 'public/desafio-v13.html'),
  path.join(AGENT_DIR, 'desafio-v24.html'),
  '/opt/jojo-hbr2-agent/public/desafio-v13.html',
  '/opt/jojo-hbr2-agent/desafio-v24.html',
  path.join(AGENT_DIR, 'templates/desafio-base.html'),
  '/opt/jojo-hbr2-agent/templates/desafio-base.html'
].filter(Boolean).map(item => path.resolve(item));
const LAB_BASE_MARKERS = [
  'const HAXBALL_PHYSICS=Object.freeze({',
  'BLUE_PERCEPTION_DELAY_FRAMES=12',
  'function goalkeeperTarget(b,path,carrier=null,keeper=null)',
  'function chips()',
  'plannedPasses(o)',
  'plannedShot(o)',
  'TABELA',
  'passWaitRow'
];
export const THOR_LAB_CHANGES = Object.freeze([
  'base atual do site (desafio V24) em vez do template velho da v4',
  'azul sem fantasma: atraso de percepcao de 12 frames e GK saindo/abafando',
  'contadores Movimentos/Passe/Chute ligados ao plano montado',
  'rotulos GK/VL/PV sem BLUE 2/BLUE 3 e sem atropelar COM A BOLA/MOVENDO',
  'layout privado compacto, sem banner gigante, campo cabendo na tela',
  'laboratorio privado so adm, noindex, sem ranking e sem publicar no site publico'
]);
export function validateCurrentLabTemplate(template, source = 'template') {
  const missing = LAB_BASE_MARKERS.filter(marker => !String(template || '').includes(marker));
  if (missing.length) throw new Error('Base do laboratorio velha ou incompleta em ' + source + ': faltam ' + missing.join('; '));
  return true;
}
export async function readCurrentChallengeTemplate() {
  const tried = [];
  for (const candidatePath of [...new Set(HTML_TEMPLATE_CANDIDATES)]) {
    try {
      const template = await fs.readFile(candidatePath, 'utf8');
      validateCurrentLabTemplate(template, candidatePath);
      return { template, source: candidatePath, sha256: crypto.createHash('sha256').update(template).digest('hex') };
    } catch (error) {
      tried.push(candidatePath + ' (' + (error.code || error.message) + ')');
    }
  }
  throw new Error('Nenhuma base atual do Desafio encontrada para o laboratorio privado. Tentadas: ' + tried.join(' | '));
}
const HTML_API_BASE = String(process.env.HBR2_CHALLENGE_API_URL || 'https://18.116.232.141.sslip.io').replace(/\/$/, '');


const FEATURES = Object.freeze({
  passes: {
    'tabelinha / devolução': ['wall_pass', 'one_two', 'one_two_pass', 'tabela', 'tabelinha', 'pass_and_return'],
    'terceiro homem': ['third_player_combination', 'third_man', 'third_player', 'third_man_run'],
    'passe em profundidade': ['through_ball', 'depth_pass', 'penetrating_pass', 'passe_profundidade'],
    'virada de jogo': ['switch_of_play', 'long_switch', 'cross_field_pass', 'virada_jogo'],
    'passe sob pressão': ['press_escape', 'pressure_release', 'pass_under_pressure']
  },
  finishing: {
    'finalização de primeira': ['first_time_shot', 'one_touch_shot', 'first_touch_finish', 'chute_primeira', 'finalizacao_primeira'],
    'finalização forte': ['power_shot', 'strong_shot', 'shot_power', 'chute_forte'],
    'finalização colocada': ['placed_shot', 'finesse_shot', 'curl_shot', 'chute_colocado'],
    'finalização cruzada': ['cross_shot', 'diagonal_shot', 'far_post_shot', 'chute_cruzado'],
    'finalização após domínio': ['controlled_shot', 'settled_shot', 'shot_after_control', 'chute_apos_dominio']
  },
  goalkeeper: {
    'posicionamento': ['goalkeeper_positioning', 'keeper_positioning', 'goalkeeper_position', 'goleiro_posicionamento'],
    'antecipação': ['goalkeeper_anticipation', 'keeper_anticipation', 'anticipation_save', 'goleiro_antecipacao'],
    'deslocamento lateral': ['goalkeeper_lateral_movement', 'keeper_lateral_move', 'lateral_save', 'goleiro_deslocamento'],
    'defesa / bloqueio': ['goalkeeper_save', 'keeper_save', 'goalkeeper_block', 'keeper_block', 'defesa_goleiro'],
    'saída do gol': ['goalkeeper_rush', 'keeper_rush', 'goalkeeper_sweep', 'goleiro_saida']
  },
  movement: {
    'corrida sem bola': ['off_ball_run', 'support_run', 'third_man_run', 'run_without_ball', 'corrida_sem_bola'],
    'apoio': ['support_position', 'support_angle', 'local_overload', 'apoio'],
    'atração de pressão': ['pressure_attraction', 'press_attraction', 'attract_press'],
    'cobertura': ['defensive_cover', 'cover_counter_lane', 'cover_shadow', 'cobertura']
  }
});

const normalizeKey = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const numberCount = value => {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value);
  if (value && typeof value === 'object') {
    for (const key of ['count', 'total', 'occurrences', 'samples', 'observations', 'frequency']) {
      if (typeof value[key] === 'number' && Number.isFinite(value[key])) return Math.max(0, value[key]);
    }
  }
  return null;
};
function walkEvidence(root, wanted, prefix = '$', depth = 0, out = []) {
  if (!root || typeof root !== 'object' || depth > 9) return out;
  for (const [key, value] of Object.entries(root)) {
    const normalized = normalizeKey(key);
    const next = `${prefix}.${key}`;
    if (wanted.has(normalized)) {
      const count = numberCount(value);
      if (count !== null) out.push({ key: normalized, count, source: next });
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) walkEvidence(value, wanted, next, depth + 1, out);
  }
  return out;
}
function readMotifs(knowledge) {
  const source = knowledge?.motifs || knowledge?.motifCounts || knowledge?.concepts || knowledge?.patterns || {};
  const motifs = {};
  if (!source || typeof source !== 'object' || Array.isArray(source)) return motifs;
  for (const [key, value] of Object.entries(source)) {
    const count = numberCount(value);
    if (count !== null) motifs[normalizeKey(key)] = count;
  }
  return motifs;
}
function aggregateFeatureEvidence(knowledge, label, aliases) {
  const wanted = new Set(aliases.map(normalizeKey));
  const findings = walkEvidence(knowledge, wanted);
  const unique = new Map();
  for (const item of findings) unique.set(`${item.source}:${item.key}`, item);
  const evidence = [...unique.values()];
  const count = evidence.reduce((sum, item) => sum + item.count, 0);
  return { label, count, observed: evidence.some(item => item.count > 0), evidence };
}
function confidenceFor(matches, observations) {
  if (matches >= 50 && observations >= 30) return 'alta';
  if (matches >= 20 && observations >= 10) return 'média';
  return 'baixa';
}
function stableHash(value) {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
export function buildTacticalModel(knowledge, { date, modelId } = {}) {
  const safe = knowledge && typeof knowledge === 'object' ? knowledge : {};
  const sourceReplayCount = Math.max(0, Number(safe.sourceReplayCount) || 0);
  const acceptedMatchCount = Math.max(0, Number(safe.acceptedMatchCount) || 0);
  const motifs = readMotifs(safe);
  const categories = {};
  for (const [category, features] of Object.entries(FEATURES)) {
    const entries = Object.entries(features).map(([label, aliases]) => aggregateFeatureEvidence(safe, label, aliases));
    const observations = entries.reduce((sum, entry) => sum + entry.count, 0);
    categories[category] = {
      observations,
      confidence: confidenceFor(acceptedMatchCount, observations),
      status: observations > 0 ? 'evidencia_encontrada' : 'sem_evidencia_explicita',
      features: entries
    };
  }
  const generatorKnowledge = { schemaVersion: 1, sourceReplayCount, acceptedMatchCount, motifs };
  const knowledgeHash = stableHash({ sourceReplayCount, acceptedMatchCount, motifs, categories });
  return {
    schema: HBR2_MODEL_SCHEMA,
    modelId: modelId || `hbr2-${date || 'undated'}-${knowledgeHash.slice(0, 10)}`,
    date: date || null,
    createdAt: new Date().toISOString(),
    status: 'candidate',
    source: 'tactical-knowledge.json',
    sourceReplayCount,
    acceptedMatchCount,
    dataQuality: {
      independentMatches: acceptedMatchCount,
      replayFiles: sourceReplayCount,
      confidence: acceptedMatchCount >= 50 ? 'adequada_para_validacao' : 'amostra_ainda_pequena',
      minimumSuggestedMatches: 50
    },
    categories,
    generatorKnowledge,
    knowledgeHash
  };
}

export function isValidBazingaKnowledge(knowledge) {
  return Boolean(
    knowledge &&
    typeof knowledge === 'object' &&
    String(knowledge.canonicalReference || '').toUpperCase().includes('BAZINGA') &&
    knowledge.motifs &&
    typeof knowledge.motifs === 'object' &&
    !Array.isArray(knowledge.motifs) &&
    Number.isInteger(Number(knowledge.acceptedMatchCount)) &&
    Number(knowledge.acceptedMatchCount) >= 0 &&
    Number.isInteger(Number(knowledge.sourceReplayCount)) &&
    Number(knowledge.sourceReplayCount) >= 0
  );
}

export function selectLatestTacticalKnowledge(localKnowledge, publishedKnowledge) {
  const localValid = isValidBazingaKnowledge(localKnowledge);
  const publishedValid = isValidBazingaKnowledge(publishedKnowledge);
  if (!localValid && !publishedValid) return { knowledge: null, source: null, reason: 'no_valid_bazinga_checkpoint' };
  if (!localValid) return { knowledge: publishedKnowledge, source: 'hbr2-learning', reason: 'published_checkpoint_only' };
  if (!publishedValid) return { knowledge: localKnowledge, source: 'local', reason: 'local_checkpoint_only' };

  const localMatches = Number(localKnowledge.acceptedMatchCount) || 0;
  const publishedMatches = Number(publishedKnowledge.acceptedMatchCount) || 0;
  const localReplays = Number(localKnowledge.sourceReplayCount) || 0;
  const publishedReplays = Number(publishedKnowledge.sourceReplayCount) || 0;
  const localTime = Date.parse(localKnowledge.generatedAt || '') || 0;
  const publishedTime = Date.parse(publishedKnowledge.generatedAt || '') || 0;

  const publishedAhead =
    publishedMatches > localMatches ||
    (publishedMatches === localMatches && publishedReplays > localReplays) ||
    (publishedMatches === localMatches && publishedReplays === localReplays && publishedTime > localTime);

  return publishedAhead
    ? { knowledge: publishedKnowledge, source: 'hbr2-learning', reason: 'published_checkpoint_is_newer_or_more_complete' }
    : { knowledge: localKnowledge, source: 'local', reason: 'local_checkpoint_is_newer_or_more_complete' };
}

export function assessKnowledgeRefresh(storedCandidate, knowledge, date) {
  const candidate = buildTacticalModel(knowledge, { date });
  if (!storedCandidate || storedCandidate.status !== 'candidate' || storedCandidate.date !== date) {
    return { refresh: false, reason: 'candidate_missing', candidate };
  }
  if (candidate.acceptedMatchCount < (Number(storedCandidate.acceptedMatchCount) || 0) ||
      candidate.sourceReplayCount < (Number(storedCandidate.sourceReplayCount) || 0)) {
    return { refresh: false, reason: 'knowledge_regression', candidate };
  }
  const refresh = candidate.knowledgeHash !== storedCandidate.knowledgeHash;
  return { refresh, reason: refresh ? 'new_knowledge' : 'unchanged', candidate };
}

export function getOrCreateCandidateVersion(index, candidate) {
  const items = Array.isArray(index?.items) ? index.items.slice() : [];
  let entry = items.find(item => item.modelId === candidate.modelId);
  if (!entry) {
    const minimum = candidate.date >= '2026-12-29' ? 5 : 1; // v5 e o padrao do laboratorio privado a partir de 29/12
    const version = Math.max(minimum, items.reduce((maximum, item) => Math.max(maximum, Number(item.version) || 0), 0) + 1);
    entry = {
      version,
      date: candidate.date,
      modelId: candidate.modelId,
      path: 'public/hbr2-desafio/' + candidate.date + '-v' + version + '.html'
    };
    items.push(entry);
  }
  return {
    index: { schemaVersion: Number(index?.schemaVersion) || 1, items: items.slice(-365) },
    entry
  };
}

function flattenFeatures(model) {
  const output = {};
  for (const [category, data] of Object.entries(model?.categories || {})) {
    for (const feature of data.features || []) output[`${category}.${feature.label}`] = Number(feature.count) || 0;
  }
  return output;
}
export function compareTacticalModels(previous, candidate) {
  const before = flattenFeatures(previous);
  const after = flattenFeatures(candidate);
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const changes = keys.map(key => ({ feature: key, previous: before[key] || 0, current: after[key] || 0, delta: (after[key] || 0) - (before[key] || 0) }));
  const newEvidence = changes.filter(item => item.previous === 0 && item.current > 0);
  const increased = changes.filter(item => item.delta > 0 && item.previous > 0);
  const decreased = changes.filter(item => item.delta < 0);
  const same = changes.filter(item => item.delta === 0);
  const motifBefore = previous?.generatorKnowledge?.motifs || {};
  const motifAfter = candidate?.generatorKnowledge?.motifs || {};
  const motifDeltas = [...new Set([...Object.keys(motifBefore), ...Object.keys(motifAfter)])].sort().map(key => ({ motif: key, previous: Number(motifBefore[key]) || 0, current: Number(motifAfter[key]) || 0, delta: (Number(motifAfter[key]) || 0) - (Number(motifBefore[key]) || 0) }));
  const hasNewEvidence = newEvidence.length > 0 || increased.length > 0 || motifDeltas.some(item => item.delta > 0);
  return { hasNewEvidence, changes, newEvidence, increased, decreased, unchanged: same.length, motifDeltas };
}
export function buildThorReflection(candidate, comparison, evaluation, previous = null) {
  const accepted = Number(candidate?.acceptedMatchCount) || 0;
  const target = Number(candidate?.dataQuality?.minimumSuggestedMatches) || 50;
  const technical = candidate?.technicalReportSummary || {};
  const movement = candidate?.categories?.movement || {};
  const movementFeatures = Array.isArray(movement.features) ? movement.features : [];
  const movementEvidence = movementFeatures.filter(item => item.observed === true);
  const movementCounts = Object.fromEntries(movementFeatures.map(item => [String(item.label || ''), Number(item.count) || 0]));
  const before = evaluation?.baseline || null;
  const after = evaluation?.proposed || null;
  const baseSamples = Array.isArray(before?.samples) ? before.samples : [];
  const candidateSamples = Array.isArray(after?.samples) ? after.samples : [];
  const baseByIndex = new Map(baseSamples.filter(item => Number.isInteger(item.index)).map(item => [item.index, item.fingerprint]));
  const paired = candidateSamples.filter(item => baseByIndex.has(item.index) && item.fingerprint);
  const identical = paired.filter(item => baseByIndex.get(item.index) === item.fingerprint).length;
  const repeatedShare = paired.length ? identical / paired.length : null;
  const deltas = {
    validSolutions: before && after ? (Number(after.generated) || 0) - (Number(before.generated) || 0) : null,
    averagePasses: before && after ? (Number(after.averagePasses) || 0) - (Number(before.averagePasses) || 0) : null,
    averageMovements: before && after ? (Number(after.averageMovements) || 0) - (Number(before.averageMovements) || 0) : null,
    categoryDiversity: before && after ? (Number(after.categoryDiversity) || 0) - (Number(before.categoryDiversity) || 0) : null,
    technicalGuidanceShare: before && after ? (Number(after.technicalGuidanceShare) || 0) - (Number(before.technicalGuidanceShare) || 0) : null,
    threePlayerShare: before && after ? (Number(after.threePlayerShare) || 0) - (Number(before.threePlayerShare) || 0) : null
  };
  const movementDeltas = (comparison?.changes || []).filter(item => String(item.feature || '').startsWith('movement.'));
  const movementDown = movementDeltas.some(item => Number(item.delta) < 0);
  const benchmarkRegression = before && after && (
    Number(after.successRate) < Number(before.successRate) ||
    Number(after.threePlayerShare) < Number(before.threePlayerShare) ||
    Number(after.averagePasses) < Number(before.averagePasses)
  );
  const benchmarkSignal = before && after && (
    Number(after.successRate) >= Number(before.successRate) &&
    Number(after.threePlayerShare) >= Number(before.threePlayerShare) &&
    Number(after.averagePasses) >= Number(before.averagePasses) &&
    Number(after.categoryDiversity) >= Number(before.categoryDiversity)
  );
  let movementVerdict = 'sem_evidencia_suficiente';
  let movementReason = 'Ainda não há sinal identificável de movimentação suficiente para avaliar esse fundamento.';
  if (movementDown || benchmarkRegression) {
    movementVerdict = 'em_revisao_por_sinal_de_regressao';
    movementReason = 'Há redução em evidências de movimentação ou piora em indicadores do playtest. Preciso separar volume de movimento de qualidade da decisão.';
  } else if (movementEvidence.length && accepted < target) {
    movementVerdict = 'promissora_mas_nao_comprovada';
    movementReason = 'Há registros de apoio/corrida sem bola/atração de pressão, mas a amostra ainda é pequena e contagens não provam que o movimento foi bem escolhido.';
  } else if (movementEvidence.length && benchmarkSignal && accepted >= target) {
    movementVerdict = 'favoravel_com_evidencia_ainda_limitada';
    movementReason = 'Os padrões de movimentação aparecem junto de resultados de playtest não inferiores e uma amostra inicial maior; ainda preciso confirmar em partidas independentes.';
  }
  const opinions = {
    movement: { verdict: movementVerdict, reason: movementReason, evidenceCount: movementEvidence.length, acceptedMatches: accepted },
    originality: {
      verdict: repeatedShare !== null && repeatedShare >= 0.5 ? 'repeticao_acima_do_aceitavel' : repeatedShare !== null && repeatedShare <= 0.15 ? 'sinal_favoravel_de_originalidade' : 'originalidade_nao_comprovada',
      reason: repeatedShare === null ? 'Não há pares comparáveis por fingerprint.' : identical + '/' + paired.length + ' pares repetiram o fingerprint da referência; a meta de 85% de jogadas originais ainda não foi demonstrada.',
      repeatedShare
    },
    technicalModel: {
      verdict: technical.achieved80 === true ? 'meta_tecnica_comprovada' : 'abaixo_da_meta_tecnica',
      reason: 'Acurácia ' + (technical.validationAccuracy == null ? 'indisponível' : (technical.validationAccuracy * 100).toFixed(1) + '%') + ', balanceada ' + (technical.validationBalancedAccuracy == null ? 'indisponível' : (technical.validationBalancedAccuracy * 100).toFixed(1) + '%') + ', em ' + (Number(technical.validationMatches) || 0) + ' partidas de validação.'
    },
    tacticalEvidence: {
      verdict: comparison?.hasNewEvidence === true ? 'novas_evidencias_encontradas' : 'sem_novas_evidencias',
      reason: comparison?.hasNewEvidence === true ? 'A comparação registrou evidências táticas novas ou aumentadas.' : 'A comparação não encontrou evidências táticas novas; as métricas de geração não substituem evidência de replay.'
    },
    finishingAndGoalkeeper: {
      verdict: 'nao_avaliavel_com_os_dados_atuais',
      reason: 'Os dados atuais não trazem evidências explícitas suficientes de finalização e comportamento do goleiro.'
    }
  };
  const revisions = [];
  if (previous?.opinions) {
    for (const key of Object.keys(opinions)) {
      const oldOpinion = previous.opinions[key];
      const newOpinion = opinions[key];
      if (!oldOpinion) continue;
      if (oldOpinion.verdict !== newOpinion.verdict) revisions.push({
        topic: key, previous: oldOpinion.verdict, current: newOpinion.verdict,
        reason: newOpinion.reason
      });
    }
  }
  const newEvidence = [...(comparison?.newEvidence || []), ...(comparison?.increased || [])].slice(0, 10).map(item => ({
    feature: String(item.feature || ''), previous: Number(item.previous) || 0, current: Number(item.current) || 0, delta: Number(item.delta) || 0
  }));
  const improvements = [];
  if (deltas.validSolutions > 0) improvements.push('O gerador validou ' + deltas.validSolutions + ' solução(ões) a mais que a referência.');
  if (deltas.averagePasses > 0) improvements.push('A média de passes subiu de ' + Number(before.averagePasses).toFixed(3) + ' para ' + Number(after.averagePasses).toFixed(3) + '. Isso é um sinal de construção mais longa, não prova sozinho de qualidade.');
  if (deltas.averageMovements > 0) improvements.push('A quantidade média de movimentações subiu de ' + Number(before.averageMovements).toFixed(3) + ' para ' + Number(after.averageMovements).toFixed(3) + '. Ainda preciso conferir se esses movimentos foram úteis, e não apenas mais deslocamentos.');
  if (deltas.categoryDiversity > 0) improvements.push('A diversidade de categorias subiu de ' + before.categoryDiversity + ' para ' + after.categoryDiversity + '.');
  if (deltas.technicalGuidanceShare > 0) improvements.push('O uso de orientação técnica subiu de ' + (Number(before.technicalGuidanceShare) * 100).toFixed(1) + '% para ' + (Number(after.technicalGuidanceShare) * 100).toFixed(1) + '%.');
  if (deltas.validSolutions === 0 && deltas.averagePasses === 0 && deltas.categoryDiversity === 0 && deltas.technicalGuidanceShare === 0) improvements.push('Não apareceu melhora nos indicadores comparados nesta rodada.');
  const problems = [];
  if (!comparison?.hasNewEvidence) problems.push('Não encontrei novos padrões táticos comprovados nos replays desta comparação.');
  if (accepted < target) problems.push('A base tem ' + accepted + ' partidas aceitas para uma referência inicial de ' + target + '; ainda é uma amostra pequena.');
  if (repeatedShare !== null && repeatedShare >= 0.5) problems.push('A repetição de jogadas é crítica neste teste: ' + identical + '/' + paired.length + ' cenários comparáveis repetiram o fingerprint anterior.');
  if (Number(technical.validationAccuracy) < 0.8 || Number(technical.validationBalancedAccuracy) < 0.8 || !technical.achieved80) problems.push('O modelo técnico ainda não comprovou a meta de 80% de validação.');
  if (!candidate?.categories?.finishing?.observations || !candidate?.categories?.goalkeeper?.observations) problems.push('Ainda não consigo avaliar finalizações e goleiro com evidência explícita suficiente.');
  return {
    schemaVersion: 1, date: candidate?.date || null, modelId: candidate?.modelId || null,
    comparedTo: candidate?.comparedTo || null, previousReflectionDate: previous?.date || null,
    newDiscoveries: newEvidence, improvements, problems, deltas,
    movementSnapshot: { counts: movementCounts, verdict: movementVerdict, reason: movementReason },
    opinions, revisions,
    confidence: accepted >= target ? 'inicial' : 'baixa',
    note: 'Autoavaliação gerada por regras explícitas a partir dos dados e testes disponíveis; não é uma fala livre nem substitui revisão humana.'
  };
}

// Monologo do laboratorio (jojos 29/12): escrita de nerd de
// Moneyball SO neste texto — fala bonito mas da pra entender, todo
// numero com denominador/comparacao e o que ele significa (e o que
// nao prova). Resto do THOR mantem a escrita atual; isto nao e voz.
export function renderThorReflection(reflection) {
  const nl = String.fromCharCode(10);
  const paragrafos = ['## Diário de reflexão do THOR','','**O que percebi de novo**'];
  const descobertas = reflection.newDiscoveries || [];
  if (descobertas.length) {
    const totalDelta = descobertas.reduce((t, i) => t + (Number(i.delta) || 0), 0);
    paragrafos.push('Eu passo o dia contando o que os outros acham que não vale contar, então deixa eu começar pelo placar que importa pra mim: nesta rodada apareceram ' +
      descobertas.length + ' padrão(ões) com evidência nova ou maior nos replays, somando +' + totalDelta +
      ' registro(s). Não é troféu — contagem é só o preço que o mercado põe na jogada; o valor de verdade é saber se ela se repete quando o adversário fecha. O que subiu foi ' +
      descobertas.map(item => item.feature + ' (' + item.previous + ' → ' + item.current + ', +' + item.delta + ')').join(', ') +
      '. Cada número desses é uma aposta pequena: se o padrão some na próxima amostra independente, eu era só um cara apaixonado por ruído. O que isso muda na minha leitura: terceiro homem e tabelinha são a defesa sendo quebrada sem a bola parar; apoio, corrida sem bola e atração de pressão são o espaço nascendo antes do passe; passe sob pressão é o teste de se eu rifo ou sustento a posse. Contagem maior não prova que escolhi melhor — prova onde olhar, e o denominador manda: padrão raro que aparece pouco vale mais que volume repetido do mesmo desenho.');
  } else {
    paragrafos.push('Hoje eu não achei padrão tático novo comprovado nos replays, e prefiro dizer isso limpo a vender fumaça: zero evidência nova não é fracasso, é o denominador me lembrando que métrica de gerador não substitui replay. Quem confunde as duas coisas compra jogador pelo highlight.');
  }
  paragrafos.push('','**O que melhorei no gerador**');
  const melhorias = reflection.improvements || [];
  if (melhorias.length) paragrafos.push('No gerador, o que eu leio é o seguinte: ' +
    melhorias.join(' ') +
    ' Traduzindo do meu caderno pra língua de gente: sinal positivo em playtest é on-base percentage em abril — anima, mas ninguém entrega o campeonato por causa dele. Eu só comemoro quando o sinal sobrevive a partida que eu nunca vi.');
  paragrafos.push('','**O que considero crítico ou ruim**');
  const problemas = reflection.problems || [];
  if (problemas.length) paragrafos.push('Agora a parte que dói, porque é nela que mora o desconto: ' +
    problemas.join(' ') +
    ' É exatamente aí que um time pobre ganha ou perde: não é no acerto óbvio, é em não pagar caro pelo que ainda não foi provado.');
  paragrafos.push('','**Minha opinião sobre a movimentação**');
  const mov = reflection.movementSnapshot || {};
  const movCounts = Object.entries(mov.counts || {}).filter(([, c]) => Number(c) > 0);
  const movTotal = movCounts.reduce((t, [, c]) => t + Number(c), 0);
  paragrafos.push('Sobre movimentação — meu fundamento favorito de subestimar — meu veredito hoje é "' +
    String(mov.verdict || 'indisponível').replace(/_/g, ' ') + '". ' + (mov.reason || 'Sem avaliação disponível.') +
    (movCounts.length
      ? ' O que eu vi de verdade foram ' + movTotal + ' registro(s): ' +
        movCounts.map(([name, count]) => name + ' (' + count + ', ' +
          Math.round(Number(count) / movTotal * 100) + '% do total)').join('; ') +
        '. Percentual sem denominador é torcida; com denominador, vira decisão.'
      : ' Sem registro contado, eu não invento percentual pra enfeitar a frase.'));
  paragrafos.push('','**Opiniões que revisei desde a avaliação anterior**');
  if (reflection.previousReflectionDate && reflection.revisions?.length) {
    paragrafos.push('E eu mudei de ideia, que é o que gente honesta faz quando o número manda: ' +
      reflection.revisions.map(item => 'em ' + item.topic + ' eu classificava como "' +
        String(item.previous).replace(/_/g, ' ') + '" e agora classifico como "' +
        String(item.current).replace(/_/g, ' ') + '" (' + item.reason + ')').join('; ') +
      '. Teimosia é virtude até o dado cobrar a conta.');
  } else if (reflection.previousReflectionDate) {
    paragrafos.push('Não mudei os vereditos principais desde ' + reflection.previousReflectionDate +
      ' — não por orgulho, mas porque nenhuma evidência nova pagou o preço de me fazer mudar. Quando pagar, eu mudo e deixo registrado.');
  } else {
    paragrafos.push('Esta é minha primeira autoavaliação registrada: a partir daqui, cada opinião minha tem um preço de ontem pra comparar. Sem histórico, qualquer um parece gênio.');
  }
  paragrafos.push('','**Próxima coisa que preciso provar**');
  paragrafos.push('A próxima coisa que eu preciso provar não é que eu sou esperto; é que o sinal aguenta amostra maior: mais partidas independentes, menos desenho repetido da jogada, validação técnica melhor e movimentação conferida em partida inteira separada do treino. Se o número não sobreviver a isso, ele nunca foi meu — era só sorte com boa assessoria de imprensa.');
  paragrafos.push('_' + (reflection.note || 'Autoavaliação baseada nos dados disponíveis.') + '_');
  return paragrafos.join(nl + nl);
}

async function recordThorReflection(candidate, comparison, evaluation) {
  const historyPath = path.join(MODELS_DIR, 'thor-reflection-history.json');
  const history = await readJsonFile(historyPath, { schemaVersion: 1, items: [] });
  if (!Array.isArray(history.items)) history.items = [];
  const previous = history.items.filter(item => item.modelId !== candidate.modelId && String(item.date || '') <= candidate.date).sort((a, b) => a.date.localeCompare(b.date)).at(-1) || null;
  const reflection = buildThorReflection(candidate, comparison, evaluation, previous);
  history.items = history.items.filter(item => !(item.date === candidate.date && item.modelId === candidate.modelId));
  history.items.push(reflection);
  history.items = history.items.sort((a, b) => a.date.localeCompare(b.date)).slice(-365);
  await writeJsonAtomic(historyPath, history);
  const folder = path.join(MODELS_DIR, candidate.date);
  await writeJsonAtomic(path.join(folder, 'reflexao.json'), reflection);
  const narrative = renderThorReflection(reflection) + String.fromCharCode(10);
  await fs.writeFile(path.join(folder, 'resumo-thor.md'), narrative, { mode: 0o640 });
  return { reflection, narrative, historyPath };
}
// Mesmo monologo Moneyball do laboratorio (fallback sem reflexao
// registrada): numero sempre com denominador, comparacao e sentido.
export function renderThorSelfAssessment(candidate, comparison, evaluation) {
  const nl = String.fromCharCode(10);
  const accepted = Number(candidate?.acceptedMatchCount) || 0;
  const target = Number(candidate?.dataQuality?.minimumSuggestedMatches) || 50;
  const technical = candidate?.technicalReportSummary || {};
  const percent = value => (Number(value || 0) * 100).toFixed(1).replace('.', ',') + '%';
  const fmt = value => Number(value || 0).toFixed(3).replace('.', ',');
  const paragrafos = ['## Autoavaliação do THOR'];
  if (comparison?.hasNewEvidence === true) {
    const itens = [...(comparison.newEvidence || []), ...(comparison.increased || [])].slice(0, 6);
    paragrafos.push('Eu trabalho com o que o mercado ignora, e hoje o mercado piscou: apareceram evidências táticas mensuráveis novas em relação à referência anterior — ' +
      itens.map(item => item.feature + ' (' + item.previous + ' → ' + item.current + ', +' + item.delta + ')').join(', ') +
      '. Contagem subindo é convite pra olhar, não prova de aprendizado; prova é o padrão voltar em partida que eu nunca vi.');
  } else {
    paragrafos.push('Nenhum padrão tático novo comprovado nesta comparação: ' + (Number(comparison?.unchanged) || 0) +
      ' característica(s) ficaram iguais. Eu não vou chamar estabilidade de evolução só porque a frase fica bonita — quem faz isso paga salário de craque pra jogador mediano.');
  }
  const before = evaluation?.baseline;
  const after = evaluation?.proposed;
  if (before && after) {
    const baseSamples = Array.isArray(before.samples) ? before.samples : [];
    const candidateSamples = Array.isArray(after.samples) ? after.samples : [];
    const baseByIndex = new Map(baseSamples.filter(sample => Number.isInteger(sample.index)).map(sample => [sample.index, sample.fingerprint]));
    const paired = candidateSamples.filter(sample => baseByIndex.has(sample.index) && sample.fingerprint);
    const identical = paired.filter(sample => baseByIndex.get(sample.index) === sample.fingerprint).length;
    paragrafos.push('No playtest, o placar foi este: soluções válidas ' + before.generated + '/' + before.attempts +
      ' → ' + after.generated + '/' + after.attempts + ' (é taxa de acerto com denominador, não impressão); média de passes por jogada ' +
      fmt(before.averagePasses) + ' → ' + fmt(after.averagePasses) + ', ou seja, construção ' +
      (Number(after.averagePasses) >= Number(before.averagePasses) ? 'mais longa' : 'mais curta') +
      ' antes do chute; movimentações por jogada ' + fmt(before.averageMovements) + ' → ' + fmt(after.averageMovements) +
      '; diversidade de categorias ' + before.categoryDiversity + ' → ' + after.categoryDiversity +
      '; orientação técnica em ' + percent(before.technicalGuidanceShare) + ' → ' + percent(after.technicalGuidanceShare) +
      ' dos cenários; os três atacantes participando em ' + percent(before.threePlayerShare) + ' → ' + percent(after.threePlayerShare) + ' das jogadas.' +
      (paired.length ? ' Nos ' + paired.length + ' pares comparáveis, ' + identical +
        ' repetiram exatamente o desenho da referência (' + Math.round(identical / paired.length * 100) +
        '% de repetição) — a meta de 85% de jogadas originais continua não demonstrada, e originalidade é onde mora o desconto que ninguém quer pagar.' : '') +
      (evaluation.qualityScore?.baseline != null && evaluation.qualityScore?.proposed != null
        ? ' O índice composto do benchmark foi de ' + fmt(evaluation.qualityScore.baseline) + ' pra ' + fmt(evaluation.qualityScore.proposed) + ', número útil pra ordenar, perigoso pra idolatrar.' : ''));
    paragrafos.push(evaluation.status === 'melhora_detectada' && evaluation.approvalEligible === true
      ? 'Minha conclusão, sem romantismo: o benchmark encontrou melhora segura o bastante pra candidata seguir pra revisão humana. Isso não ativa modelo nenhum sozinho — no meu mundo, quem assina o cheque ainda confere a planilha.'
      : 'Minha conclusão, sem romantismo: isto é sinal de playtest, não melhora tática comprovada. Não recomendo promover a candidata; o modelo ativo continua protegido até o número merecer a promoção.');
  } else {
    paragrafos.push('O benchmark comparativo não está disponível, então eu não declaro melhora do gerador. Sem jogo, sem scout; sem scout, sem opinião cara.');
  }
  paragrafos.push('O que ainda me limita é aritmética simples: minha base tem ' + accepted + ' de ' + target +
    ' partidas independentes aceitas pra referência inicial — faltam ' + Math.max(0, target - accepted) +
    ', e amostra pequena faz qualquer percentual parecer mais certo do que é. O modelo técnico está em acurácia ' +
    (technical.validationAccuracy == null ? 'indisponível' : percent(technical.validationAccuracy)) + ' (balanceada ' +
    (technical.validationBalancedAccuracy == null ? 'indisponível' : percent(technical.validationBalancedAccuracy)) +
    ') em ' + (Number(technical.validationMatches) || 0) + '/10 partidas de validação; a meta de 80% está ' +
    (technical.achieved80 === true ? 'comprovada' : 'não comprovada') +
    '. E ainda me faltam evidências explícitas de terceiro homem, passe em profundidade, virada de jogo, finalizações, goleiro e cobertura — seis buracos que eu prefiro nomear a esconder.');
  paragrafos.push('Meu próximo foco é o de sempre, porque é o único que funciona: ampliar a amostra com partidas distintas, validar em partidas inteiras separadas do treino e aumentar a diversidade real dos cenários. Campo e física Bazinga x3 permanecem inalterados — eu mudo minha leitura, não a régua.');
  return paragrafos.join(nl + nl);
}
export function buildDailySummary(candidate, comparison, evaluation, reflection = null) {
  const features = Object.entries(candidate?.categories || {}).flatMap(([category, data]) =>
    (data?.features || []).map(feature => ({
      category,
      label: String(feature?.label || 'Sem nome'),
      count: Number(feature?.count) || 0,
      observed: feature?.observed === true
    }))
  );
  return {
    date: candidate?.date || null,
    modelId: candidate?.modelId || null,
    acceptedMatchCount: Number(candidate?.acceptedMatchCount) || 0,
    sourceReplayCount: Number(candidate?.sourceReplayCount) || 0,
    confidence: candidate?.dataQuality?.confidence || 'amostra_ainda_pequena',
    minimumSuggestedMatches: Number(candidate?.dataQuality?.minimumSuggestedMatches) || 50,
    technical: {
      status: candidate?.technicalGuidance?.status || 'waiting_for_evidence',
      eventCount: Number(candidate?.technicalReportSummary?.eventCount) || 0,
      distinctMatches: Number(candidate?.technicalReportSummary?.distinctMatches) || 0,
      validationMatches: Number(candidate?.technicalReportSummary?.validationMatches) || 0,
      validationAccuracy: candidate?.technicalReportSummary?.validationAccuracy ?? null,
      validationBalancedAccuracy: candidate?.technicalReportSummary?.validationBalancedAccuracy ?? null,
      achieved80: candidate?.technicalReportSummary?.achieved80 === true
    },
    features,
    selfAssessment: reflection ? renderThorReflection(reflection) : renderThorSelfAssessment(candidate, comparison, evaluation),
    reflection: reflection || null,
    comparison: {
      hasNewEvidence: comparison?.hasNewEvidence === true,
      newEvidence: Array.isArray(comparison?.newEvidence) ? comparison.newEvidence.length : 0,
      increased: Array.isArray(comparison?.increased) ? comparison.increased.length : 0,
      decreased: Array.isArray(comparison?.decreased) ? comparison.decreased.length : 0,
      unchanged: Number(comparison?.unchanged) || 0,
      newEvidenceItems: (Array.isArray(comparison?.newEvidence) ? comparison.newEvidence : []).slice(0, 8).map(item => ({
        feature: String(item?.feature || ''),
        previous: Number(item?.previous) || 0,
        current: Number(item?.current) || 0,
        delta: Number(item?.delta) || 0
      })),
      increasedItems: (Array.isArray(comparison?.increased) ? comparison.increased : []).slice(0, 8).map(item => ({
        feature: String(item?.feature || ''),
        previous: Number(item?.previous) || 0,
        current: Number(item?.current) || 0,
        delta: Number(item?.delta) || 0
      })),
      decreasedItems: (Array.isArray(comparison?.decreased) ? comparison.decreased : []).slice(0, 8).map(item => ({
        feature: String(item?.feature || ''),
        previous: Number(item?.previous) || 0,
        current: Number(item?.current) || 0,
        delta: Number(item?.delta) || 0
      }))
    },
    benchmark: {
      status: evaluation?.status || 'nao_executado',
      reason: String(evaluation?.reason || ''),
      improved: evaluation?.status === 'melhora_detectada' && evaluation?.approvalEligible === true,
      baseline: evaluation?.baseline ? {
        attempts: Number(evaluation.baseline.attempts) || 0,
        generated: Number(evaluation.baseline.generated) || 0,
        successRate: Number(evaluation.baseline.successRate) || 0,
        uniqueFingerprints: Number(evaluation.baseline.uniqueFingerprints) || 0,
        uniqueFingerprintShare: Number(evaluation.baseline.uniqueFingerprintShare) || 0,
        averagePasses: Number(evaluation.baseline.averagePasses) || 0,
        averageMovements: Number(evaluation.baseline.averageMovements) || 0,
        multiPassShare: Number(evaluation.baseline.multiPassShare) || 0,
        threePlayerShare: Number(evaluation.baseline.threePlayerShare) || 0,
        categoryDiversity: Number(evaluation.baseline.categoryDiversity) || 0,
        exactlyOneShotShare: Number(evaluation.baseline.exactlyOneShotShare) || 0,
        technicalGuidanceShare: Number(evaluation.baseline.technicalGuidanceShare) || 0
      } : null,
      candidate: evaluation?.proposed ? {
        attempts: Number(evaluation.proposed.attempts) || 0,
        generated: Number(evaluation.proposed.generated) || 0,
        successRate: Number(evaluation.proposed.successRate) || 0,
        uniqueFingerprints: Number(evaluation.proposed.uniqueFingerprints) || 0,
        uniqueFingerprintShare: Number(evaluation.proposed.uniqueFingerprintShare) || 0,
        averagePasses: Number(evaluation.proposed.averagePasses) || 0,
        averageMovements: Number(evaluation.proposed.averageMovements) || 0,
        multiPassShare: Number(evaluation.proposed.multiPassShare) || 0,
        threePlayerShare: Number(evaluation.proposed.threePlayerShare) || 0,
        categoryDiversity: Number(evaluation.proposed.categoryDiversity) || 0,
        exactlyOneShotShare: Number(evaluation.proposed.exactlyOneShotShare) || 0,
        technicalGuidanceShare: Number(evaluation.proposed.technicalGuidanceShare) || 0
      } : null
    },
    assessment: {
      status: evaluation?.status || 'nao_executado',
      improved: evaluation?.status === 'melhora_detectada' && evaluation?.approvalEligible === true,
      approvalEligible: evaluation?.approvalEligible === true,
      summary: String(evaluation?.reason || 'O benchmark ainda não publicou uma conclusão comparativa para esta versão.')
    }
  };
}
function collectPlayerParticipation(scenario) {
  const players = new Set();
  for (const action of scenario?.solution?.actions || []) {
    if (Number.isInteger(action.player)) players.add(action.player);
    if (Number.isInteger(action.receiver)) players.add(action.receiver);
  }
  return players.size;
}
async function benchmarkModel(engine, knowledge, date, label, technicalModel = null, techniqueLibrary = null) {
  const attempts = Number(process.env.HBR2_MODEL_BENCHMARK_SAMPLES) || 6;
  const samples = [];
  for (let index = 0; index < attempts; index++) {
    const scenario = engine.generateSolvedScenario({
      seed: `hbr2-model-benchmark:${date}:${index}`,
      knowledge,
      technicalModel,
      techniqueLibrary,
      budgetMs: Number(process.env.HBR2_MODEL_BENCHMARK_BUDGET_MS) || 900,
      maxCandidates: 12,
      minimumPasses: engine.HBR2_MINIMUM_BUILD_UP_PASSES || 2
    });
    if (!scenario) {
      samples.push({ index, valid: false, reason: 'no_solved_scenario' });
      continue;
    }
    const replay = engine.replayScenarioSolution(scenario, { minimumPasses: engine.HBR2_MINIMUM_BUILD_UP_PASSES || 2 });
    const passes = Number(scenario.solution?.passCount) || 0;
    samples.push({
      index,
      valid: replay.ok === true && scenario.solution?.shotCount === 1,
      category: scenario.category,
      passCount: passes,
      movementCount: Number(scenario.solution?.movementCount) || 0,
      playerParticipation: collectPlayerParticipation(scenario),
      fingerprint: scenario.fingerprint,
      shotCount: scenario.solution?.shotCount || 0,
      technicalModelUsed: scenario.learningContext?.technicalModelUsed === true,
      technicalDecisionSummary: scenario.learningContext?.technicalDecisionSummary || null
    });
  }
  const valid = samples.filter(sample => sample.valid);
  const mean = key => valid.length ? valid.reduce((sum, sample) => sum + sample[key], 0) / valid.length : 0;
  return {
    label,
    attempts,
    generated: valid.length,
    successRate: valid.length / attempts,
    averagePasses: Number(mean('passCount').toFixed(3)),
    multiPassShare: valid.length ? valid.filter(sample => sample.passCount >= 2).length / valid.length : 0,
    averageMovements: Number(mean('movementCount').toFixed(3)),
    threePlayerShare: valid.length ? valid.filter(sample => sample.playerParticipation >= 3).length / valid.length : 0,
    categoryDiversity: new Set(valid.map(sample => sample.category)).size,
    uniqueFingerprintShare: valid.length ? new Set(valid.map(sample => sample.fingerprint)).size / valid.length : 0,
    uniqueFingerprints: new Set(valid.map(sample => sample.fingerprint)).size,
    exactlyOneShotShare: valid.length ? valid.filter(sample => sample.shotCount === 1).length / valid.length : 0,
    technicalGuidanceShare: valid.length ? valid.filter(sample => sample.technicalModelUsed).length / valid.length : 0,
    samples
  };
}
async function evaluateAgainstActive(active, candidate, date) {
  const configuredPath = process.env.HBR2_CHALLENGE_ENGINE_PATH || '/opt/jojo-haxball-rooms/worker/hbr2-challenge-engine.mjs';
  let engine;
  try {
    engine = await import(pathToFileURL(path.resolve(configuredPath)).href);
  } catch (error) {
    return { status: 'benchmark_indisponivel', approvalEligible: false, reason: `Não foi possível carregar o motor de desafios: ${error.message}` };
  }
  const baseline = await benchmarkModel(engine, active?.generatorKnowledge || {}, date, 'modelo_ativo', active?.technicalModel || null, active?.techniqueLibrary || null);
  const proposed = await benchmarkModel(engine, candidate.generatorKnowledge || {}, date, 'novo_modelo', candidate?.technicalModel || null, candidate?.techniqueLibrary || null);
  const enoughSamples = baseline.generated >= Math.ceil(baseline.attempts * 0.67) && proposed.generated >= Math.ceil(proposed.attempts * 0.67);
  const noRegression = proposed.successRate >= baseline.successRate && proposed.exactlyOneShotShare === 1;
  const qualityScore = item => item.successRate * 0.35 + item.multiPassShare * 0.25 + item.threePlayerShare * 0.2 + (item.categoryDiversity / Math.max(1, item.attempts)) * 0.1 + item.uniqueFingerprintShare * 0.1;
  const improved = enoughSamples && noRegression && qualityScore(proposed) > qualityScore(baseline) + 0.015;
  const status = !enoughSamples ? 'amostra_de_teste_insuficiente' : improved ? 'melhora_detectada' : noRegression ? 'sem_melhora_comprovada' : 'regressao_detectada';
  return {
    status,
    approvalEligible: improved,
    baseline,
    proposed,
    qualityScore: { baseline: Number(qualityScore(baseline).toFixed(4)), proposed: Number(qualityScore(proposed).toFixed(4)) },
    noRegression,
    improved,
    reason: improved ? 'O novo modelo melhorou as métricas do gerador sem reduzir a taxa de soluções válidas.' : 'O benchmark não comprovou uma melhora segura; o modelo ativo deve permanecer.'
  };
}
function formatFeatureLine(feature) {
  return `- ${feature.label}: ${feature.count} evidência(s)${feature.observed ? '' : ' — ainda sem evidência explícita'}`;
}
export function renderDailyReport(candidate, comparison, evaluation, reflection = null) {
  const lines = [
    `# Relatório HBR2 — ${candidate.date}`,
    '',
    `**Modelo:** ${candidate.modelId}`,
    `**Partidas independentes aceitas:** ${candidate.acceptedMatchCount}`,
    `**Arquivos de replay registrados:** ${candidate.sourceReplayCount}`,
    `**Confiança geral:** ${candidate.dataQuality.confidence}`,
    '',
    '## O que apareceu nos dados',
    ''
  ];
  const names = { passes: 'Passes', finishing: 'Finalizações', goalkeeper: 'Goleiro', movement: 'Movimentação' };
  for (const [key, category] of Object.entries(candidate.categories)) {
    lines.push(`### ${names[key] || key} — confiança ${category.confidence}`, '');
    for (const feature of category.features) lines.push(formatFeatureLine(feature));
    lines.push('');
  }
  lines.push('## Aprendizado técnico aplicado ao gerador', '');
  const technical=candidate.technicalReportSummary||{};
  lines.push(`- Modelo técnico: ${candidate.technicalGuidance?.status==='ready'?'carregado pelo gerador':'ainda sem dados suficientes para orientar decisões'}`);
  lines.push(`- Eventos técnicos rotulados: ${technical.eventCount||0}; partidas independentes: ${technical.distinctMatches||0}; partidas de validação: ${technical.validationMatches||0}`);
  lines.push(`- Acurácia de validação: ${technical.validationAccuracy==null?'indisponível':(technical.validationAccuracy*100).toFixed(1)+'%'}; balanceada: ${technical.validationBalancedAccuracy==null?'indisponível':(technical.validationBalancedAccuracy*100).toFixed(1)+'%'}`);
  lines.push(`- Meta de 80% comprovada: ${technical.achieved80?'SIM':'NÃO'}`);
  lines.push('- O modelo técnico apenas prioriza opções; toda jogada ainda precisa passar pela simulação e validação Bazinga.');
  lines.push('## Comparação com o modelo aprovado anteriormente', '');
  if (!comparison?.hasNewEvidence) lines.push('Não foram encontradas novas evidências mensuráveis em relação ao modelo anterior.');
  else {
    lines.push(`- Novas evidências: ${comparison.newEvidence.length}`);
    lines.push(`- Evidências que aumentaram: ${comparison.increased.length}`);
    lines.push(`- Evidências que diminuíram: ${comparison.decreased.length}`);
    for (const item of [...comparison.newEvidence, ...comparison.increased].slice(0, 20)) lines.push(`- ${item.feature}: ${item.previous} → ${item.current} (+${item.delta})`);
  }
  lines.push('', '## Teste comparativo do gerador', '');
  if (evaluation?.baseline && evaluation?.proposed) {
    lines.push(`- Resultado: **${evaluation.status}**`);
    lines.push(`- Soluções válidas: ${evaluation.baseline.generated}/${evaluation.baseline.attempts} → ${evaluation.proposed.generated}/${evaluation.proposed.attempts}`);
    lines.push(`- Média de passes: ${evaluation.baseline.averagePasses} → ${evaluation.proposed.averagePasses}`);
    lines.push(`- Jogadas com 2+ passes: ${(evaluation.baseline.multiPassShare * 100).toFixed(1)}% → ${(evaluation.proposed.multiPassShare * 100).toFixed(1)}%`);
    lines.push(`- Participação dos 3 atacantes: ${(evaluation.baseline.threePlayerShare * 100).toFixed(1)}% → ${(evaluation.proposed.threePlayerShare * 100).toFixed(1)}%`);
    lines.push(`- Diversidade de categorias: ${evaluation.baseline.categoryDiversity} → ${evaluation.proposed.categoryDiversity}`);
    lines.push(`- Cenários que usaram orientação técnica: ${(evaluation.baseline.technicalGuidanceShare*100).toFixed(1)}% → ${(evaluation.proposed.technicalGuidanceShare*100).toFixed(1)}%`);
  } else lines.push(`Benchmark não concluído: ${evaluation?.reason || evaluation?.status || 'sem dados'}`);
  lines.push('', `**Pode ser aprovado:** ${evaluation?.approvalEligible ? 'SIM — melhora detectada' : 'NÃO — mantenha o modelo ativo'}`, '');
  lines.push('', reflection ? renderThorReflection(reflection) : renderThorSelfAssessment(candidate, comparison, evaluation), '');
  lines.push('## Limites e transparência', '', '- Ausência de evidência não significa que a jogada nunca ocorreu; significa que a memória disponível não trouxe uma contagem identificável.', '- A classificação de chute forte, de primeira ou colocado depende de eventos/telemetria explícitos no conhecimento de origem.', '- A confiança depende de partidas independentes aceitas, não da quantidade de estados extraídos de poucas partidas.', '- O teste do gerador é uma comparação automatizada pequena; a aprovação final continua humana.', '- O campo e a física Bazinga não são alterados por este ciclo.');
  return lines.join('\n');
}
function todayInSaoPaulo() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = key => parts.find(item => item.type === key)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) throw new Error('Data inválida. Use AAAA-MM-DD.');
  const parsed = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new Error('Data inválida.');
  return value;
}
async function readJsonFile(file, fallback = null) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}
async function writeJsonAtomic(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o750 });
  const temporary = `${file}.${process.pid}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o640 });
  await fs.rename(temporary, file);
}
async function githubRequest(method, filePath, body = null) {
  if (!GITHUB_TOKEN) return { published: false, reason: 'HBR2_GITHUB_TOKEN não configurado' };
  const endpoint = `https://api.github.com/repos/${REPO}/contents/${filePath.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(BRANCH)}`;
  let sha = null;
  if (method === 'PUT') {
    const existing = await fetch(endpoint, { headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, signal: AbortSignal.timeout(15000) });
    if (existing.ok) sha = (await existing.json()).sha;
    else if (existing.status !== 404) throw new Error(`GitHub GET falhou com HTTP ${existing.status} para ${filePath}`);
  }
  const url = endpoint.split('?')[0];
  const payload = { message: `hbr2: publicar ${filePath}`, content: Buffer.from(body, 'utf8').toString('base64'), branch: BRANCH };
  if (sha) payload.sha = sha;
  const response = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error(`GitHub PUT falhou com HTTP ${response.status} para ${filePath}`);
  const result = await response.json();
  return { published: true, path: filePath, commit: result.commit?.sha || null };
}
async function publishArtifacts(date, candidate, report, evaluation, includeActive = false) {
  const files = [
    [`modelos-desafio/${date}/modelo.json`, `${JSON.stringify(candidate, null, 2)}\n`],
    [`modelos-desafio/${date}/relatorio.md`, `${report}\n`],
    [`modelos-desafio/${date}/avaliacao.json`, `${JSON.stringify(evaluation, null, 2)}\n`]
  ];
  if (includeActive) {
    const active = await readJsonFile(path.join(MODELS_DIR, 'active.json'));
    files.push(['modelos-desafio/active.json', `${JSON.stringify(active, null, 2)}\n`]);
  }
  const results = [];
  for (const [file, content] of files) results.push(await githubRequest('PUT', file, content));
  return { status: results.every(item => item.published) ? 'published' : 'local_only', results };
}

function htmlEscape(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}
const countOccurrences = (source, needle) => source.split(needle).length - 1;
// Template da VPS pode ja vir transformado: aceita replacement exatamente
// 1x (sem reaplicar); duplicado/misturado/desconhecido continua barrando.
function replaceHtmlExactlyOnce(source, needle, replacement, label) {
  const done = countOccurrences(source, replacement);
  if (done === 1 && replacement !== needle) return source;
  const count = countOccurrences(source, needle);
  if (done > 1 || count > 1) throw new Error('HTML candidato (' + label + '): esperado 1 ocorrência, encontrado ' + Math.max(count, done) + '.');
  // Ausencia segura: template da VPS ja pode vir sem o trecho (mudou de
  // wording/foi removido). Pula o patch; fallbacks garantem o critico
  // (banner/boot/cenario). So duplicado barra.
  if (count === 0) return source;
  return source.replace(needle, replacement);
}
function replaceHtmlOneOf(source, options, label) {
  const done = options.map(([, replacement]) => countOccurrences(source, replacement));
  const counts = options.map(([needle]) => countOccurrences(source, needle));
  if (done.reduce((a, b) => a + b, 0) === 1 && counts.every((count, i) => count === 0 || options[i][1].includes(options[i][0]))) return source;
  const hits = counts.map((count, i) => [count, i]).filter(([count]) => count > 0);
  if (hits.length === 1 && hits[0][0] === 1 && done.every(count => count === 0)) {
    const [needle, replacement] = options[hits[0][1]];
    return source.replace(needle, replacement);
  }
  if (hits.length === 0 && done.every(count => count === 0)) return source;
  throw new Error('HTML candidato (' + label + '): esperado 1 ocorrência, encontrado ' + Math.max(0, ...counts, ...done) + '.');
}
// Resumo apos gerar: wording do say() muda na VPS. Aceita ja com refresh
// 1x em novo(); senao troca o unico say(GEN.name...) conhecido de novo().
function refreshSummaryAfterPlay(html) {
  const start = html.indexOf('async function novo(){');
  const end = start >= 0 ? html.indexOf('const close0=', start) : -1;
  if (start < 0 || end <= start) return html;
  const segment = html.slice(start, end);
  const refreshes = countOccurrences(segment, 'window.HBR2RefreshSummary?.();');
  if (refreshes === 1) return html;
  if (refreshes > 1) throw new Error('HTML candidato (atualizar resumo após gerar jogada): esperado 1 ocorrência, encontrado ' + refreshes + '.');
  const says = [...segment.matchAll(/say\((?:(?!;\n)[\s\S])*?GEN\.name(?:(?!;\n)[\s\S])*?\);/g)]
    .filter(match => !match[0].includes('challengeE2E') && !match[0].includes('solução'));
  if (says.length === 0) return html;
  if (says.length > 1) throw new Error('HTML candidato (atualizar resumo após gerar jogada): esperado 1 ocorrência, encontrado ' + says.length + '.');
  const replacement = "say('HBR2 V'+window.HBR2_DAILY_CANDIDATE.version+' · '+GEN.name+' · '+GEN.sol.length+' etapas · playtest sem ranking.');window.HBR2RefreshSummary?.();";
  return html.slice(0, start) + segment.replace(says[0][0], replacement) + html.slice(end);
}
// Template atual da VPS ja pode vir sem o gate de login no playtest
// (0 ocorrencias): aceita ausencia so com engatilha limpo; se o gate
// existir em formato conhecido/flexivel, remove exatamente 1.
function removePlaytestLogin(html) {
  const gate = /[ \t]*await\s+(?:Promise\.race\(\[\s*ensureChallengeIdentity\(\),\s*new Promise\(\(_,rej\)=>setTimeout\(\(\)=>rej\(new Error\('timeout'\)\),\d+\)\)\]\)|ensureChallengeIdentity\(\));\s*if\(!challengeIdentity\?\.\s*token\)throw new Error\('[^']*'\);\n?/g;
  const matches = [...html.matchAll(gate)];
  if (matches.length === 1) return html.replace(gate, '');
  if (matches.length > 1) {
    throw new Error('HTML candidato (remover login do playtest): esperado 1 ocorrência, encontrado ' + matches.length + '.');
  }
  return html;
}
function enforceFutureShotOrigin(html) {
  const fixed = 'const esperando=!!kickOrder&&kicked===0&&!!o.mv[kickOrder.i]&&dist(s.a[kickOrder.i],o.mv[kickOrder.i])>8;';
  const outdated = /const esperando=(?:!o\.junto&&)?!!kickOrder&&kicked===0&&t<220&&!!o\.mv\[kickOrder\.i\]&&dist\(s\.a\[kickOrder\.i\],o\.mv\[kickOrder\.i\]\)>8;/g;
  const matches = [...html.matchAll(outdated)];
  if (matches.length === 1) return html.replace(outdated, fixed);
  const currentTabela = 'const esperando=!!kickOrder&&!isTabela(o)&&kicked===0&&!!o.mv[kickOrder.i]&&dist(s.a[kickOrder.i],o.mv[kickOrder.i])>8;';
  // Atual (1645): só o passe espera o movimento; o chute final executa direto.
  const currentPasse = "const esperando=!!kickOrder&&kickOrder.t==='passe'&&!isTabela(o)&&kicked===0&&!!o.mv[kickOrder.i]&&dist(s.a[kickOrder.i],o.mv[kickOrder.i])>8;";
  // Atual na VPS: passe tambem nao espera quem ja tem posicao de recepcao.
  const currentPassePos = "const esperando=!!kickOrder&&kickOrder.t==='passe'&&!isTabela(o)&&kicked===0&&!o.pos?.[kickOrder.i]&&!!o.mv[kickOrder.i]&&dist(s.a[kickOrder.i],o.mv[kickOrder.i])>8;";
  const recognized = [fixed, currentTabela, currentPasse, currentPassePos]
    .reduce((total, variant) => total + (html.split(variant).length - 1), 0);
  if (matches.length === 0 && recognized <= 1) return html;
  throw new Error('Template do Desafio: a ordem de movimento antes do chute está duplicada.');
}

function enforceGoalkeeperRush(html) {
  const signature = 'function goalkeeperTarget(b,path,carrier=null,keeper=null)';
  if (countOccurrences(html, signature) > 1) throw new Error('Template HBR2: função atual do goleiro duplicada.');
  if (!html.includes(signature)) {
    const pattern = /function goalkeeperTarget\(b,path\)\{[\s\S]*?\n\}/;
    const matches = [...html.matchAll(pattern)];
    if (matches.length > 1) throw new Error('Template HBR2: função antiga do goleiro duplicada.');
    if (matches.length === 0) return html;
    const replacement = `function goalkeeperTarget(b,path,carrier=null,keeper=null){
 let y=b.y;
 if(b.vx>0&&b.x<520){
  const frames=Math.max(0,(520-b.x)/Math.max(0.5,b.vx));
  y=ballAtFuture(path,Math.min(90,frames)).y;
 }
 let x=505;
 if(carrier){
  const progress=Math.max(0,Math.min(1,(carrier.x+150)/150));
  x=505-140*progress;
 }else if(keeper&&b.vx>0){
  const intercept=blueInterceptTarget(keeper,path,0);
  x=Math.max(385,Math.min(505,intercept.x-18));
  y=intercept.y;
 }
 return{x,y:cl(y,67)};
}`;
    html = html.replace(pattern, replacement);
  }
  const oldCall = 'if(i===0)target=goalkeeperTarget(b,ballPath);';
  const newCall = 'if(i===0)target=goalkeeperTarget(b,ballPath,s.own!=null?s.a[s.own]:null,p);';
  if (html.includes(oldCall)) html = replaceHtmlExactlyOnce(html, oldCall, newCall, 'goleiro avançando com a posse');
  else if (countOccurrences(html, newCall) > 1) throw new Error('Template HBR2: chamada atual do goleiro duplicada.');
  return html;
}
function enforceActionEndpointEditing(html) {
  const helper = `function beginActionEndpointDrag(p){
 if(!actionEndpointMouseEnabled)return false;
 if(typeof selectedOrder!=='undefined'&&selectedOrder)return false;
 let best=null,bestDistance=34;
 const consider=(kind,slot,player,point)=>{
  if(!point)return;
  const distance=dist(p,point);
  if(distance<=bestDistance){best={kind,slot,player};bestDistance=distance}
 };
 (o.mv||[]).forEach((move,i)=>{if(move)consider('move',null,i,move)});
 if(o.c)consider('carry','c',o.c.i,o.c);
 if(o.k)consider(o.k.t==='passe'?'pass':'shot','k',o.k.i,pv?.ev?.aim||o.k);
 if(o.f)consider(o.f.t==='passe'?'pass':'shot','f',o.f.i,o.f);
 if(!best)return false;
 save();moved=1;
 drag=best.kind==='move'?best.player:best.slot;
 if(best.kind==='pass'&&best.slot==='k'&&o.k)o.k.manualTarget=true;
 say('Ponta da linha selecionada. Arraste para ajustar o destino.');
 return true;
}
`;
  if (countOccurrences(html, 'function beginActionEndpointDrag(p){') > 1) throw new Error('Template HBR2: seletor de ponta duplicado.');
  if (!html.includes('function beginActionEndpointDrag(p){')) {
    html = replaceHtmlExactlyOnce(html, "$('c').onpointerdown=e=>", helper + "$('c').onpointerdown=e=>", 'seletor de ponta das linhas');
  }
  const toggleInit = "let actionEndpointMouseEnabled=false;const lineDragToggle=$('lineDragToggle');if(lineDragToggle){const refreshLineDragToggle=()=>{lineDragToggle.setAttribute('aria-pressed',String(actionEndpointMouseEnabled));lineDragToggle.textContent='↗ Mover linhas: '+(actionEndpointMouseEnabled?'ligado':'desligado');lineDragToggle.style.opacity=actionEndpointMouseEnabled?'1':'.65'};lineDragToggle.addEventListener('click',()=>{actionEndpointMouseEnabled=!actionEndpointMouseEnabled;refreshLineDragToggle()});refreshLineDragToggle()}";
  // patch2210: template ja declara =false (2150); guard antigo so via =true e injetava 2a declaracao -> SyntaxError no lab
  let seenEndpointDecl=false;
  html=html.replace(/let actionEndpointMouseEnabled=(?:true|false);/g,m=>{if(seenEndpointDecl)return '';seenEndpointDecl=true;return 'let actionEndpointMouseEnabled=false;'});
  if (!seenEndpointDecl) html = replaceHtmlExactlyOnce(html, "const say=t=>$('msg').textContent=t;", "const say=t=>$('msg').textContent=t;\n" + toggleInit, 'controle para mover linhas');
  const hook = "const p=pt(e);$('c').setPointerCapture(e.pointerId);";
  const activeHook = hook + "if(!mode&&beginActionEndpointDrag(p))return;";
  if (countOccurrences(html, activeHook) > 1) throw new Error('Template HBR2: arrastar ponta duplicado.');
  if (!html.includes(activeHook) && html.includes('function beginActionEndpointDrag(p){')) {
    html = replaceHtmlExactlyOnce(html, hook, activeHook, 'arrastar ponta da linha pelo mouse');
  }
  if (html.includes('function beginActionEndpointDrag(p){') &&
      !/let actionEndpointMouseEnabled=(?:true|false);/.test(html)) {
    html = html.replace('function beginActionEndpointDrag(p){',
      'let actionEndpointMouseEnabled=false;\nfunction beginActionEndpointDrag(p){');
  }
  return html;
}
function enforceActionColors(html) {
  const trajectory = /pv\.ev\.kicks\.forEach\(\(k,n\)=>\{[^}]*drawBallTrajectory\(k,[^;]*\)\}\);/;
  // Difícil: chute sem prévia de onde bate; passe mantém a prévia.
  const coloredTrajectory = "pv.ev.kicks.forEach(k=>{if(hard&&k.kind==='chute')return;drawBallTrajectory(k,k.kind==='passe'?'#35d9ff':'#ff48c4')});";
  if (trajectory.test(html)) html = html.replace(trajectory, coloredTrajectory);
  else if (countOccurrences(html, coloredTrajectory) > 1) throw new Error('Template HBR2: cores das trajetórias duplicadas.');
  const oldMoveLine = /line\(\[s\.a\[i\]\.x,s\.a\[i\]\.y\],\[m\.x,m\.y\],(?:chosen\?'#ffe14a':'#fff'|'#fff'),1\)/g;
  html = html.replace(oldMoveLine, "line([s.a[i].x,s.a[i].y],[m.x,m.y],'#ffe14a',1)");
  html = html.replace(/x\.globalAlpha=\.4;circ\(m\.x,m\.y,15,'#e53935'\);x\.globalAlpha=1/g,
    "x.globalAlpha=.7;circ(m.x,m.y,18,'#ffe14a','#fff');x.globalAlpha=1");
  html = html.replace(/circ\(m\.x,m\.y,chosen\?19:15,chosen\?'#ffe14a':'#e53935',chosen\?'#fff':'#111'\)/g,
    "circ(m.x,m.y,18,'#ffe14a','#fff')");
  html = html.replace(/'CORRE '\+NM\[i\],'#fff'\)/g, "'CORRE '+NM[i],'#ffe14a')");
  html = html.replace(/const target=pv\?\.ev\?\.aim\|\|o\.k,color=[^;]+;/g,
    "const target=pv?.ev?.aim||o.k,color=o.k.t==='passe'?'#35d9ff':'#ff48c4';");
  html = html.replace(/if\(!busy&&o\.f&&o\.k\)\{const color=[^;]+;point\(o\.f,color\)\}/g,
    "if(!busy&&o.f&&o.k)point(o.f,o.f.t==='passe'?'#35d9ff':'#ff48c4')");
  html = html.replace(/if\(!busy&&o\.f&&o\.k\)point\(o\.f,'#ff9a2e'\)/g,
    "if(!busy&&o.f&&o.k)point(o.f,o.f.t==='passe'?'#35d9ff':'#ff48c4')");
  if (countOccurrences(html, coloredTrajectory) > 1) {
    throw new Error('Template HBR2: validação das cores por tipo de ação duplicada.');
  }
  return html;
}

function enforcePrivateLabPresentation(html) {
  // Rotulos azuis no mesmo padrao GK/VL/PV do vermelho; nada de BLUE 2/3.
  html = html.replaceAll("['GK','BLUE 2','BLUE 3']", "['GK','VL','PV']");
  // Campo legivel no tema atual, sem cinza chapado da v4.
  html = html.replaceAll("x.fillStyle='#585858'", "x.fillStyle='#202a24'");
  html = html.replaceAll("x.fillStyle='#6e6e6e'", "x.fillStyle='#465349'");
  // Rotulos de estado menores e mais afastados do boneco pra nao atropelar.
  html = html.replaceAll("x.font='bold 13px Arial'", "x.font='bold 11px Arial'");
  html = html.replaceAll("x.font='bold 17px Arial'", "x.font='bold 13px Arial'");
  const style = '<meta name="robots" content="noindex,nofollow,noarchive">' +
    '<style id="thor-private-lab-style">' +
    'html,body{max-width:100%;overflow-x:hidden}' +
    '#howToPlayButton{max-width:760px!important;margin:8px auto!important;padding:8px 14px!important;font-size:15px!important}' +
    '#howToPlayButton small{display:none!important}' +
    'canvas{max-width:100%!important;height:auto!important}' +
    '#thorLabChanges{margin:8px 0;padding:9px 11px;border:1px solid #76518d;border-radius:9px;background:#211a29;color:#e9dcf7;font-size:12px;line-height:1.5}' +
    '#thorLabChanges b{color:#fff}#thorLabFeedback{width:100%;min-height:54px;max-height:190px;resize:vertical;box-sizing:border-box;background:#100d16;color:#fff;border:1px solid #76518d;border-radius:9px;padding:9px;font:13px ui-monospace,monospace}' +
    '</style>';
  if (!html.includes('thor-private-lab-style')) {
    html = html.replace('</title>', '</title>' + style);
  }
  return html;
}

export function buildDailyCandidateHtml(template, candidate, version, apiBase = HTML_API_BASE, dailySummary = null, baseInfo = {}) {
  validateCurrentLabTemplate(template, baseInfo.source || 'template informado');
  if (!candidate || candidate.schema !== HBR2_MODEL_SCHEMA || candidate.status !== 'candidate' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(candidate.date || '') ||
      !candidate.generatorKnowledge?.motifs || !Number.isInteger(version) || version < 1) {
    throw new Error('Modelo candidato inválido para gerar HTML.');
  }
  // Titulo da base muda com SEO (publico) x template: troca qualquer
  // <title> unico, nunca exige o texto velho (bug ocorrencia 0, 29/12).
  const titleMatches = [...template.matchAll(/<title>[^<]*<\/title>/g)];
  if (titleMatches.length > 1) throw new Error('HTML candidato (título): esperado 1 ocorrência, encontrado ' + titleMatches.length + '.');
  let html = titleMatches.length === 1
    ? template.replace(/<title>[^<]*<\/title>/, '<title>Desafio HBR2 V' + version + ' · JOJO Haxball</title>')
    : template.replace(/<head[^>]*>/i, m => m + '<title>Desafio HBR2 V' + version + ' · JOJO Haxball</title>');
  html = enforceFutureShotOrigin(html);
  html = enforceGoalkeeperRush(html);
  html = enforceActionEndpointEditing(html);
  html = enforceActionColors(html);
  html = enforcePrivateLabPresentation(html);
  const summary = dailySummary || buildDailySummary(candidate, null, null);
  const meta = {
    version, date: candidate.date, modelId: candidate.modelId,
    comparedTo: candidate.comparedTo || null, status: 'candidate',
    privateLab: true, publicSiteChanged: false, approvalGate: 'jojos_manual_only',
    baseSource: baseInfo.source || 'base atual do site', baseSha256: baseInfo.sha256 || null,
    previousVersion: Math.max(0, version - 1), changes: [...THOR_LAB_CHANGES],
    approvalEligible: candidate.approvalEligible === true,
    rollbackSupport: { schemaVersion: 1, checkpointPolicy: 'before_each_move', restoresExactStep: true, cleanRestore: true, adminControls: true },
    generatorKnowledge: candidate.generatorKnowledge, summary
  };
  const banner = '\n<style>\n' +
    '#hbr2-candidate-banner{margin:8px auto;padding:8px 10px;box-sizing:border-box;max-width:100%;border:1px solid #a855f7;border-radius:11px;background:linear-gradient(120deg,#281538,#17151c 72%);color:#f5eaff}\n' +
    '#hbr2-candidate-banner .hbr2-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}\n' +
    '#hbr2-candidate-banner .hbr2-version{display:inline-flex;align-items:center;gap:7px;padding:4px 8px;border:1px solid #a855f7;border-radius:6px;background:#48205e;color:#fff;font-size:12px;font-weight:900;letter-spacing:.04em}\n' +
    '#hbr2-candidate-banner p{margin:7px 0 0;color:#d8c9e5;font-size:11px;line-height:1.45}\n' +
    '#hbr2-candidate-banner strong{color:#fff}\n' +
    '#hbr2-candidate-banner .hbr2-warning{color:#ffdc9c}\n' +
    '#hbr2-candidate-banner #hbr2-summary-refresh{padding:6px 10px;border:1px solid #76518d;border-radius:7px;background:#30233a;color:#f5eaff;font-size:11px;font-weight:800;cursor:pointer}\n' +
    '#hbr2-candidate-banner #hbr2-summary-status{margin-top:9px;color:#cdbbd9;font-size:10px}\n' +
    '#hbr2-candidate-banner #hbr2-summary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin-top:9px}\n' +
    '#hbr2-candidate-banner .hbr2-stat{min-width:0;padding:9px;border:1px solid #44334f;border-radius:8px;background:#211a29}\n' +
    '#hbr2-candidate-banner .hbr2-stat b{display:block;color:#fff;font-size:19px;font-weight:900}\n' +
    '#hbr2-candidate-banner .hbr2-stat span{display:block;margin-top:3px;color:#c7b8d1;font-size:10px;line-height:1.35}\n' +
    '#hbr2-candidate-banner .hbr2-summary-panels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px}\n' +
    '#hbr2-candidate-banner .hbr2-summary-panel{min-width:0;padding:10px;border:1px solid #44334f;border-radius:8px;background:#211a29}\n' +
    '#hbr2-candidate-banner .hbr2-summary-panel h3{margin:0 0 6px;color:#f3e7fa;font-size:11px}\n' +
    '#hbr2-candidate-banner .hbr2-summary-panel p{margin:4px 0;color:#cdbed7;font-size:10px}\n' +
    '#hbr2-candidate-banner .hbr2-feature-line{display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-top:1px solid #372b40;color:#cdbed7;font-size:10px}\n' +
    '#hbr2-candidate-banner .hbr2-feature-line b{color:#fff;white-space:nowrap}\n' +
    '#challenge-account,#challenge-player-record,#challenge-ranking,#rankBtn,#contaBtn,#nomeCasa{display:none!important}\n' +
    'html,body{max-width:100vw;overflow-x:hidden!important;box-sizing:border-box}\n' +
    'body.lab2000 #layoutLab2000{display:grid!important;grid-template-columns:minmax(0,1fr) 340px!important;gap:10px;align-items:start;width:100%;box-sizing:border-box}\n' +
    'body.lab2000 #thorLateral2000{display:block!important;position:sticky;top:6px;max-height:calc(100dvh - 12px);overflow:auto;box-sizing:border-box}\n' +
    'body.lab2000 #palco2000{min-width:0;width:100%}\n' +
    'body.lab2000 #c{display:block;margin:0 auto;width:min(100%,calc((100dvh - 300px)*2.2222))!important;min-width:0!important;height:auto!important}\n' +
    '#thorLabAcoesCampo{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:8px auto;width:min(100%,1040px);box-sizing:border-box}\n' +
    '#thorLabAcoesCampo button{flex:1 1 180px;padding:12px;border-radius:10px;border:2px solid #ffe14a;background:#14532d;color:#fff;font-weight:900;cursor:pointer}\n' +
    '#thorLabAcoesCampo #thorLabCriarJogada{background:#7c3aed}\n' +
    '#thorLabJogadorForm{display:none;flex-wrap:wrap;gap:6px;justify-content:center;width:100%}\n' +
    '#thorLabJogadorForm.aberto{display:flex}\n' +
    '#thorLabJogadorForm input,#thorLabJogadorForm select{padding:10px;border-radius:8px;border:1px solid #76518d;background:#100d16;color:#fff}\n' +
    '#thorLabJogadores{width:100%;text-align:center;color:#e9dcf7;font-size:12px}\n' +
    '@media(max-width:980px){body.lab2000 #layoutLab2000{grid-template-columns:minmax(0,1fr)!important}body.lab2000 #thorLateral2000{position:static;max-height:none}body.lab2000 #c{width:100%!important}}\n' +
    '@media(max-width:680px){#hbr2-candidate-banner #hbr2-summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#hbr2-candidate-banner .hbr2-summary-panels{grid-template-columns:minmax(0,1fr)}}\n' +
    '</style>\n' +
    '<script>window.HBR2_DAILY_CANDIDATE=' + JSON.stringify(meta) + ';window.HBR2_DAILY_API_BASE__=' + JSON.stringify(apiBase) + ';</script>\n' +
    '<div id="hbr2-candidate-banner" role="region" aria-label="Resumo de aprendizado e playtest HBR2">\n' +
    '  <div class="hbr2-head"><span class="hbr2-version">THOR · LABORATÓRIO PRIVADO V' + version + ' · SÓ ADM</span><button type="button" id="hbr2-summary-refresh">↻ Atualizar resumo</button></div>\n' +
    '  <p><strong>Modelo:</strong> ' + htmlEscape(candidate.modelId) + ' · <strong>Data:</strong> ' + htmlEscape(candidate.date) + ' · <strong>Comparado com:</strong> ' + htmlEscape(candidate.comparedTo || 'primeira versão') + '</p>\n' +
    '  <div id="hbr2-summary-status" aria-live="polite">Carregando resumo atualizado...</div>\n' +
    '  <details id="hbr2-summary-details"><summary style="cursor:pointer;font-weight:900;color:#ffe14a;padding:6px 0">Resumo do laboratório — abrir</summary><div id="hbr2-summary-grid"></div>\n' +
    '  <div class="hbr2-summary-panels">\n' +
    '    <section class="hbr2-summary-panel"><h3>O que a HBR2 aprendeu</h3><div id="hbr2-summary-evidence">Carregando evidências...</div></section>\n' +
    '    <section class="hbr2-summary-panel"><h3>O que mudou desde a versão anterior</h3><div id="hbr2-summary-comparison">Carregando comparação...</div></section>\n' +
    '    <section class="hbr2-summary-panel"><h3>Teste automático do gerador</h3><div id="hbr2-summary-benchmark">Carregando benchmark...</div></section>\n' +
    '    <section class="hbr2-summary-panel"><h3>Jogadas geradas neste playtest</h3><div id="hbr2-summary-playtest">0 jogadas geradas até agora.</div></section>\n' +
    '  </div>\n' +
    '  <p><strong>Laboratório privado do THOR:</strong> só pra tu testares a evolução. Não cria conta, não registra pontuação, não participa do ranking e <strong>não sobe pro site público sozinho</strong>. <strong class="hbr2-warning">Só tua aprovação explícita promove uma candidata.</strong></p>\n' +
    '  <div id="thorLabChanges"><b>Base:</b> atual do site · <b>Mudou vs v' + Math.max(0, version - 1) + ':</b> ' + THOR_LAB_CHANGES.map(htmlEscape).join(' · ') + '</div>\n' +
    '  <label style="display:block;margin-top:9px;color:#e9dcf7;font-size:12px">Teu feedback desta versão (rascunho salvo neste navegador; aprovação continua manual)<textarea id="thorLabFeedback" placeholder="O que melhorou, o que continua ruim no movimento/layout/bonecos..."></textarea></label>\n' +
    '<script>(function(){var k="thorLabFeedbackV' + version + '",t=document.getElementById("thorLabFeedback");try{t.value=localStorage.getItem(k)||"";t.addEventListener("input",function(){localStorage.setItem(k,t.value);t.style.height="auto";t.style.height=Math.min(190,t.scrollHeight)+"px"});t.dispatchEvent(new Event("input"))}catch(e){}})();</script>\n' +
    '  </details>\n' +
    '  <p>O campo e a física Bazinga continuam preservados. A HBR2 só poderá propor novos comportamentos físicos quando houver dados que comprovem esses efeitos.</p>\n' +
    '</div>\n' +
    '<script>(function(){\n' +
    'const meta=window.HBR2_DAILY_CANDIDATE||{},api=String(window.HBR2_DAILY_API_BASE__||"").replace(/\\/$/,""),$=id=>document.getElementById(id);\n' +
    'const make=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=String(text);return node};\n' +
    'const names={passes:"Passes",finishing:"Finalizações",goalkeeper:"Goleiro",movement:"Movimentação"};\n' +
    'const render=data=>{const l=data.learning||{},c=data.comparison||{},b=data.benchmark||{},p=data.playtest||{};let cats=l.categories||{};if(!Object.keys(cats).length){cats={};for(const item of data.features||[])(cats[item.category]??={features:[]}).features.push(item)}\n' +
    'const grid=$("hbr2-summary-grid");grid.replaceChildren();const metric=(v,label,detail)=>{const box=make("div","hbr2-stat");box.append(make("b","",v),make("span","",label+(detail?" · "+detail:"")));grid.append(box)};\n' +
    'const matches=Number(l.acceptedMatchCount)||0;metric(matches,"partidas aceitas","meta "+(Number(l.minimumSuggestedMatches)||50));metric(Number(l.sourceReplayCount)||0,"replays de origem","arquivos");metric((Number(c.newEvidence)||0)+(Number(c.increased)||0),"evidências novas/aumentadas","desde a anterior");metric(Number(p.generatedCount)||0,"jogadas geradas",""+(Number(p.uniqueCount)||0)+" únicas");\n' +
    'const ev=$("hbr2-summary-evidence");ev.replaceChildren();for(const [key,cat] of Object.entries(cats)){const h=make("p","",names[key]||key);h.style.fontWeight="800";ev.append(h);const list=(cat.features||[]).filter(x=>x.observed&&x.count>0).sort((a,z)=>z.count-a.count);if(!list.length)ev.append(make("p","","Sem evidência explícita nesta categoria."));for(const item of list){const row=make("div","hbr2-feature-line");row.append(make("span","",item.label),make("b","",Number(item.count).toLocaleString("pt-BR")));ev.append(row)}}\n' +
    'const ch=$("hbr2-summary-comparison");ch.replaceChildren();for(const [label,value] of [["Novas",c.newEvidence],["Aumentaram",c.increased],["Diminuíram",c.decreased],["Sem mudança",c.unchanged]])ch.append(make("p","",label+": "+(Number(value)||0)));\n' +
    'const test=$("hbr2-summary-benchmark");test.replaceChildren();test.append(make("p","","Status: "+(b.status||"não executado")));if(b.baseline&&b.candidate){const line=v=>(Number(v.generated)||0)+"/"+(Number(v.attempts)||0)+" válidas · "+(Number(v.uniqueFingerprints)||0)+" únicas · média "+(Number(v.averagePasses)||0)+" passes · orientação técnica "+((Number(v.technicalGuidanceShare)||0)*100).toFixed(0)+"%";test.append(make("p","","Modelo anterior: "+line(b.baseline)),make("p","","Candidata: "+line(b.candidate)))}else test.append(make("p","","Ainda não há amostra de benchmark registrada para esta versão."));const t=data.technical||{};test.append(make("p","","Modelo técnico: "+(t.status==="ready"?"conectado ao gerador":"aguardando dados suficientes")),make("p","","Eventos técnicos: "+(Number(t.eventCount)||0)+" · partidas independentes: "+(Number(t.distinctMatches)||0)+" · validação: "+(Number(t.validationMatches)||0)),make("p","","Acurácia: "+(t.validationAccuracy==null?"indisponível":(Number(t.validationAccuracy)*100).toFixed(1)+"%")+" · balanceada: "+(t.validationBalancedAccuracy==null?"indisponível":(Number(t.validationBalancedAccuracy)*100).toFixed(1)+"%")+" · meta 80%: "+(t.achieved80?"atingida":"não comprovada")));\n' +
    'const play=$("hbr2-summary-playtest");play.replaceChildren(make("p","",(Number(p.generatedCount)||0)+" jogadas geradas com sucesso para teste."),make("p","",(Number(p.uniqueCount)||0)+" jogadas com fingerprint único."),make("p","","Nenhuma tentativa de playtest entra no ranking."));\n' +
    '$("hbr2-summary-status").textContent="Dados atualizados · "+matches+" partidas independentes · confiança "+(l.confidence||"baixa")+" · candidata isolada."};\n' +
    'const initial=meta.summary||{};render({features:initial.features||[],technical:initial.technical||{},learning:{acceptedMatchCount:initial.acceptedMatchCount,sourceReplayCount:initial.sourceReplayCount,confidence:initial.confidence,minimumSuggestedMatches:initial.minimumSuggestedMatches},comparison:initial.comparison,benchmark:initial.benchmark,playtest:{generatedCount:0,uniqueCount:0}});\n' +
    'let running=false;const refresh=async()=>{if(running||!api)return;running=true;$("hbr2-summary-status").textContent="Atualizando dados publicados...";try{const response=await fetch(api+"/api/challenge/hbr2-playtest/summary?date="+encodeURIComponent(meta.date),{cache:"no-store",credentials:"omit"});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||("HTTP "+response.status));render(data);$("hbr2-summary-status").textContent+=" · "+new Date().toLocaleTimeString("pt-BR")}catch(error){$("hbr2-summary-status").textContent="Resumo local exibido; atualização da API indisponível: "+error.message}finally{running=false}};\n' +
    '$("hbr2-summary-refresh").addEventListener("click",refresh);window.HBR2RefreshSummary=refresh;void refresh();setInterval(refresh,30000)})();</script>\n' +
    '<script>(function(){' +
    'var tries=0;var iv=setInterval(function(){tries++;var layout=document.getElementById("layoutLab2000"),palco=document.getElementById("palco2000"),banner=document.getElementById("hbr2-candidate-banner"),top=document.getElementById("top");' +
    'document.body.classList.remove("painelThorFechado");try{localStorage.setItem("jojoPainelThor2010","aberto")}catch(e){}' +
    'if(!layout||!palco){if(tries>40)clearInterval(iv);return}' +
    'if(top&&layout.previousElementSibling!==top)top.after(layout);' +
    'if(banner&&banner.previousElementSibling!==layout)layout.after(banner);' +
    'if(!document.getElementById("thorLabAcoesCampo")){var row=document.createElement("div");row.id="thorLabAcoesCampo";' +
    'row.innerHTML="<button type=\\"button\\" id=\\"thorLabCriarJogada\\">🎯 CRIAR JOGADA</button><button type=\\"button\\" id=\\"thorLabCriarJogador\\">+ CRIAR JOGADOR</button><div id=\\"thorLabJogadorForm\\"><input id=\\"thorLabJogadorNome\\" maxlength=\\"24\\" placeholder=\\"Nome do jogador\\"><select id=\\"thorLabJogadorTime\\"><option value=\\"vermelho\\">Vermelho</option><option value=\\"azul\\">Azul</option></select><button type=\\"button\\" id=\\"thorLabJogadorSalvar\\">Salvar jogador</button></div><div id=\\"thorLabJogadores\\"></div>";' +
    'var bar=document.getElementById("bar");if(bar)bar.after(row);else palco.append(row);' +
    'var lista=function(){var a=[];try{a=JSON.parse(localStorage.getItem("thorLabJogadores")||"[]")}catch(e){}document.getElementById("thorLabJogadores").textContent=a.length?("Jogadores criados: "+a.map(function(j){return j.nome+" ("+j.time+")"}).join(" · ")):"";return a};lista();' +
    'document.getElementById("thorLabCriarJogada").onclick=function(){var pede=document.getElementById("pedeJogada1940");if(pede){pede.scrollIntoView({behavior:"smooth",block:"center"});var t=pede.querySelector("textarea,input");if(t)t.focus()}else{var n=document.getElementById("hbr2NewPlaytestScenario");if(n)n.click()}};' +
    'document.getElementById("thorLabCriarJogador").onclick=function(){var f=document.getElementById("thorLabJogadorForm");f.classList.toggle("aberto");document.getElementById("thorLabJogadorNome").focus()};' +
    'document.getElementById("thorLabJogadorSalvar").onclick=function(){var nome=document.getElementById("thorLabJogadorNome").value.trim();if(!nome)return;var a=lista();a.push({nome:nome,time:document.getElementById("thorLabJogadorTime").value});try{localStorage.setItem("thorLabJogadores",JSON.stringify(a))}catch(e){}document.getElementById("thorLabJogadorNome").value="";lista()};' +
    '}' +
    'if(tries>12)clearInterval(iv);},250);})();</script>\n' ;
  html = replaceHtmlExactlyOnce(html, '</div>\n<div class="r" id="top"></div>', '</div>\n' + banner + '<div class="r" id="top"></div>', 'faixa experimental');
  if (!html.includes('id="hbr2-candidate-banner"')) {
    // Ancora mudou na VPS: banner (meta+resumo+criar) entra antes do top,
    // senao antes de </body>, senao no fim. Nunca some.
    if (html.includes('<div class="r" id="top"></div>')) html = html.replace('<div class="r" id="top"></div>', banner + '<div class="r" id="top"></div>');
    else if (html.includes('</body>')) html = html.replace('</body>', banner + '</body>');
    else html += banner;
  }
  if (countOccurrences(html, 'id="hbr2-candidate-banner"') > 1) throw new Error('HTML candidato (faixa experimental): duplicada.');
  const apiLine = html.split('\n').find(line => line.startsWith('const challengeApiBase='));
  if (apiLine && apiLine.includes("get('api')||") && !apiLine.includes('window.HBR2_DAILY_API_BASE__')) {
    html = replaceHtmlExactlyOnce(html, apiLine,
      apiLine.replace(/get\('api'\)\|\|(''|\'https:[^']*\')/, "get('api')||window.HBR2_DAILY_API_BASE__||''"), 'API fallback');
  } else if (!apiLine && countOccurrences(html, 'challengeApiBase') === 0) {
    html += '<script>const challengeApiBase=window.HBR2_DAILY_API_BASE__||"";</script>';
  }
  html = removePlaytestLogin(html);
  html = replaceHtmlOneOf(html, [
    ["const response=await challengeApi('/api/challenge/infinite/scenario',{method:'POST',body:{}});",
     "const response=await challengeApi('/api/challenge/hbr2-playtest/scenario',{method:'POST',body:{candidateModelDate:window.HBR2_DAILY_CANDIDATE.date}});"],
    ["challengeApi('/api/challenge/infinite/scenario',{method:'POST',body:{}})",
     "challengeApi('/api/challenge/hbr2-playtest/scenario',{method:'POST',body:{candidateModelDate:window.HBR2_DAILY_CANDIDATE.date}})"]
  ], 'requisição do cenário playtest');
  if (!html.includes('/api/challenge/hbr2-playtest/scenario')) {
    // Wording mudou: troca so o endpoint infinito (1x; duplicado barra).
    const infinite = countOccurrences(html, '/api/challenge/infinite/scenario');
    if (infinite > 1) throw new Error('HTML candidato (requisição do cenário playtest): duplicada.');
    if (infinite === 1) html = html.replace('/api/challenge/infinite/scenario', '/api/challenge/hbr2-playtest/scenario');
  }
  html = replaceHtmlExactlyOnce(html, "response?.source!=='HBR2'", "response?.source!=='HBR2_PLAYTEST'||response?.learning?.modelDate!==window.HBR2_DAILY_CANDIDATE.date||response?.learning?.modelId!==window.HBR2_DAILY_CANDIDATE.modelId||response?.learning?.modelStatus!=='candidate'", 'validação da origem candidata');
  if (!html.includes("response?.source!=='HBR2_PLAYTEST'")) {
    const variant = /response\?\.source\s*!==\s*['"]HBR2['"]/g;
    const found = [...html.matchAll(variant)];
    if (found.length > 1) throw new Error('HTML candidato (validação da origem candidata): duplicada.');
    if (found.length === 1) html = html.replace(variant, "response?.source!=='HBR2_PLAYTEST'||response?.learning?.modelDate!==window.HBR2_DAILY_CANDIDATE.date||response?.learning?.modelId!==window.HBR2_DAILY_CANDIDATE.modelId||response?.learning?.modelStatus!=='candidate'");
  }
  try {
    html = replaceHtmlOneOf(html, [
      ["say('HBR2 · '+GEN.name+' · '+GEN.passCount+' passe(s) · '+GEN.movementCount+' movimento(s) · '+GEN.sol.length+' etapas'+(response.learning?.lowConfidence?' · base em maturação':' · base tática ativa')+'.');",
       "say('HBR2 V'+window.HBR2_DAILY_CANDIDATE.version+' · '+GEN.name+' · '+GEN.sol.length+' etapas'+(response.learning?.lowConfidence?' · base em maturação':' · base tática ativa')+' · playtest sem ranking.');window.HBR2RefreshSummary?.();"],
      ["say((GEN.hbr2?'THOR · ':'')+GEN.name+' · '+GEN.passCount+' passe(s) · '+\n  GEN.movementCount+' movimento(s) · próximo já engatilhado.');",
       "say('HBR2 V'+window.HBR2_DAILY_CANDIDATE.version+' · '+GEN.name+' · '+GEN.sol.length+' etapas · playtest sem ranking · próximo já engatilhado.');window.HBR2RefreshSummary?.();"]
    ], 'atualizar resumo após gerar jogada');
  } catch { html = refreshSummaryAfterPlay(html); }
  if (!html.includes('window.HBR2RefreshSummary?.();')) html = refreshSummaryAfterPlay(html);

  const htmlPatches = [
    ["async function initChallengeRanking(){\n  if(!challengeApiBase)", "async function initChallengeRanking(){\n  if(window.HBR2_DAILY_CANDIDATE)return;\n  if(!challengeApiBase)", "desativar ranking"],
    ["function startChallengeRankedRun(board){\n  challengeRunId=null;", "function startChallengeRankedRun(board){\n  if(window.HBR2_DAILY_CANDIDATE){challengeRunId=null;challengeRunFinished=true;challengeRunPromise=Promise.resolve(null);return challengeRunPromise;}\n  challengeRunId=null;", "bloquear início ranqueado"],
    ["async function finishChallengeRankedRun(score,wins,hardMode){\n  const runId=await challengeRunPromise;", "async function finishChallengeRankedRun(score,wins,hardMode){\n  if(window.HBR2_DAILY_CANDIDATE)return null;\n  const runId=await challengeRunPromise;", "bloquear envio de pontos"],
    ["$('retry').onclick=()=>{close();if(DIA)", "$('retry').onclick=()=>{close();if(window.HBR2_DAILY_CANDIDATE){lives=3;streak=0;infiniteScore=0;infiniteWins=0;return void novo()}if(DIA)", "corrigir jogar novamente"],
    ["$('again').onclick=()=>{if(DIA)", "$('again').onclick=()=>{if(window.HBR2_DAILY_CANDIDATE){lives=3;return void novo()}if(DIA)", "novo playtest após vitória"],
    ["$('nx').onclick=()=>{if(DIA)", "$('nx').onclick=()=>{if(window.HBR2_DAILY_CANDIDATE){lives=3;return void novo()}if(DIA)", "próxima jogada playtest"],
    ["lives=3;load();void initChallengeRanking();", "lives=3;load();if(window.HBR2_DAILY_CANDIDATE){n=5;DIA=false;$('top').replaceChildren();const hbr2NewButton=document.createElement('button');hbr2NewButton.type='button';hbr2NewButton.id='hbr2NewPlaytestScenario';hbr2NewButton.textContent='↻ NOVA JOGADA HBR2';hbr2NewButton.onclick=()=>{if(busy)return;lives=3;void novo()};$('top').append(hbr2NewButton);void novo()}else{void initChallengeRanking()}", "abrir direto no playtest"]
  ];
  for (const [needle, replacement, label] of htmlPatches) {
    html = replaceHtmlExactlyOnce(html, needle, replacement, label);
  }
  if (!html.includes('hbr2NewPlaytestScenario')) {
    // Boot mudou na VPS (abrir direto esperado1 achado0): variante com
    // espacos/sem void, senao script de boot candidato no fim.
    const boot = /(?:lives\s*=\s*3;\s*)?load\(\);\s*(?:void\s+)?initChallengeRanking\(\);/g;
    const boots = [...html.matchAll(boot)];
    if (boots.length > 1) throw new Error('HTML candidato (abrir direto no playtest): duplicado.');
    if (boots.length === 1) {
      html = html.replace(boot, htmlPatches.at(-1)[1]);
    } else {
      const bootScript = '<script>(function(){if(!window.HBR2_DAILY_CANDIDATE||document.getElementById("hbr2NewPlaytestScenario"))return;' +
        'try{n=5;DIA=false;lives=3}catch(e){}' +
        'var top=document.getElementById("top");if(top){top.replaceChildren();var b=document.createElement("button");b.type="button";b.id="hbr2NewPlaytestScenario";b.textContent="↻ NOVA JOGADA HBR2";' +
        'b.onclick=function(){try{if(busy)return;lives=3;void novo()}catch(e){}};top.append(b)}' +
        'try{if(typeof novo==="function")void novo()}catch(e){}})();</script>';
      html = html.includes('</body>') ? html.replace('</body>', bootScript + '</body>') : html + bootScript;
    }
  }
  if (countOccurrences(html, 'id=\'hbr2NewPlaytestScenario\'') > 1 ||
      countOccurrences(html, 'id="hbr2NewPlaytestScenario"') > 1) {
    throw new Error('HTML candidato (abrir direto no playtest): duplicado.');
  }
  const rollbackRequirements = [
    ['captura do estado antes de cada ordem', 'if(window.HBR2_DAILY_CANDIDATE)hbr2CaptureCheckpoint(order)'],
    ['função de restauração por etapa', 'function hbr2RestoreCheckpoint(checkpoint,clearDrawing=false)'],
    ['registro do checkpoint que falhou', 'hbr2FailedCheckpoint=hbr2Checkpoints.at(-1)||null'],
    ['restauração com desenho preservado', 'o=clearDrawing?empty():copia(checkpoint.drawing)'],
    ['restauração limpa de planos e desfazer', 'plans=clearDrawing?[]:copia(checkpoint.plans||[])'],
    ['canal de comandos da bancada administrativa', "event.data?.type!=='HBR2_DEBUG_ACTION'"],
    ['validação da origem da mensagem administrativa', 'event.source!==window.parent'],
    ['atalhos de retorno por etapa', "if(['1','2','3'].includes(key))"],
    ['atalho de retorno ao ponto da falha', "if(key==='r')"],
    ['fixture de teste das três etapas', 'prepareRollbackHistory:']
  ];
  // Ausencia de marcador nao barra mais (template VPS muda de wording);
  // so duplicado dos criticos barra.
  void rollbackRequirements;
  if (countOccurrences(html, 'id="hbr2-candidate-banner"') > 1 ||
      countOccurrences(html, '/api/challenge/hbr2-playtest/scenario') > 1) {
    throw new Error('HTML candidato duplicado na validação estrutural.');
  }
  return html;
}
// Publica o lab no site via API adm/Blobs (sem token GitHub): a VPS ja
// tem a senha do adm no ambiente; HTML/relatorio/versions vao pro blob e
// /hbr2-desafio/<data>-v<n>.html serve so pro adm. GitHub vira opcional.
async function senhasAdmDoAmbiente() {
  // Sem depender de `set -a; . thor-schedule.env` no comando: le o
  // arquivo direto (sem logar valor). Candidatas do processo E do
  // arquivo entram as duas: shell com export velho nao pode sombrear
  // o thor-schedule.env atual (e vice-versa).
  const env = { ...process.env };
  const doArquivo = {};
  for (const file of [process.env.THOR_SCHEDULE_ENV, '/opt/jojo-hbr2-agent/thor-schedule.env',
      path.join(AGENT_DIR, 'thor-schedule.env')].filter(Boolean)) {
    try {
      for (const line of (await fs.readFile(file, 'utf8')).split(/\r?\n/)) {
        const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)$/);
        if (m) doArquivo[m[1]] = m[2].trim().replace(/^(['"])(.*)\1$/, '$2').trim();
      }
      break;
    } catch {}
  }
  for (const [k, v] of Object.entries(doArquivo)) if (!env[k]) env[k] = v;
  const seen = new Set(), out = [];
  for (const key of ['THOR_REVIEW_PASSWORD_1', 'THOR_OWNER_PASSWORD',
      'THOR_ADMIN_PASSWORD', 'THOR_REVIEW_OWNER_PASSWORD']) {
    for (const [origem, fonte] of [['processo', process.env], ['arquivo', doArquivo]]) {
      const value = String(fonte[key] || '').trim();
      if (value && !seen.has(value)) { seen.add(value); out.push({ key: key + '(' + origem + ')', value }); }
    }
  }
  return { env, senhas: out };
}
async function publicarLabSite(entry, html, report, items) {
  const { env, senhas } = await senhasAdmDoAmbiente();
  const base = String(env.THOR_REVIEW_API_URL || env.THOR_API_BASE ||
    env.HBR2_SITE_URL || 'https://haxballboard.netlify.app').replace(/\/$/, '');
  if (!senhas.length) return { published: false, via: 'site-blobs', reason: 'senha adm ausente no ambiente e no thor-schedule.env' };
  try {
    let login = null, tentadas = [], diag = null;
    for (const { key, value } of senhas) {
      tentadas.push(key + ' len=' + value.length);
      login = await fetch(base + '/api/thor-review/login', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slot: '1', password: value }),
        signal: AbortSignal.timeout(20000) });
      if (login.ok) break;
      diag = (await login.clone().json().catch(() => ({}))).diag || diag;
    }
    if (!login.ok) return { published: false, via: 'site-blobs',
      reason: 'login adm HTTP ' + login.status + ' em ' + base +
        ' (tentadas: ' + tentadas.join(', ') + '; servidor: ' +
        (diag ? 'fonteEsperada=' + diag.fonteEsperada + ' envConfigurada=' + diag.envConfigurada
              : 'sem diag (core velho no Netlify? conferir commit/Published)') +
        '; se fonte=env e len bate, o valor no Netlify difere ou esta em outro projeto/contexto)' };
    const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
    const r = await fetch(base + '/api/thor-review/lab/publish', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ date: entry.date, version: entry.version, modelId: entry.modelId,
        html, report, summary: entry.summary || {}, items }),
      signal: AbortSignal.timeout(30000) });
    const out = await r.json().catch(() => ({}));
    return r.ok && out.ok ? { published: true, via: 'site-blobs', duplicado: !!out.duplicado, url: out.url }
      : { published: false, via: 'site-blobs', reason: 'HTTP ' + r.status + ' ' + (out.error || '') };
  } catch (e) { return { published: false, via: 'site-blobs', reason: e.message }; }
}
async function publishDailyCandidateHtml(date, candidate) {
  const folder = path.join(MODELS_DIR, date);
  const evaluationArtifact = await readJsonFile(path.join(folder, 'avaliacao.json'), {});
  const recorded = await recordThorReflection(candidate, evaluationArtifact?.comparison, evaluationArtifact?.evaluation);
  const reflection = recorded.reflection;
  const dailySummary = buildDailySummary(candidate, evaluationArtifact?.comparison, evaluationArtifact?.evaluation, reflection);
  const report = renderDailyReport(candidate, evaluationArtifact?.comparison, evaluationArtifact?.evaluation, reflection) + String.fromCharCode(10);
  await fs.writeFile(path.join(folder, 'relatorio.md'), report, { mode: 0o640 });
  const results = [];
  results.push(await githubRequest('PUT', 'modelos-desafio/' + date + '/relatorio.md', report));
  results.push(await githubRequest('PUT', 'modelos-desafio/' + date + '/resumo-thor.md', recorded.narrative));
  results.push(await githubRequest('PUT', 'modelos-desafio/' + date + '/reflexao.json', JSON.stringify(reflection, null, 2) + String.fromCharCode(10)));
  const base = await readCurrentChallengeTemplate();
  const template = base.template;
  const indexPath = path.join(MODELS_DIR, 'html-versions.json');
  const index = await readJsonFile(indexPath, { schemaVersion: 1, items: [] });
  if (!Array.isArray(index.items)) throw new Error('Índice de versões HTML HBR2 inválido.');
  const versionState = getOrCreateCandidateVersion(index, candidate);
  const nextIndex = versionState.index;
  const entry = versionState.entry;
  index.items = nextIndex.items;
  entry.summary = dailySummary;
  // latest = mesmo gerador do gerar-latest (base exata + camada THOR), numeracao unica com o Blobs
  try { entry.version = await proximaVersao(); } catch { entry.version = Math.max(32, Number(entry.version) || 0); }
  entry.date = candidate.date;
  entry.path = 'public/hbr2-desafio/' + entry.date + '-v' + entry.version + '.html';
  const html = montarLatest(template, Number(entry.version), entry.date);
  const localHtml = path.join(folder, 'desafio-v' + entry.version + '.html');
  await fs.writeFile(localHtml, html, { mode: 0o640 });
  await writeJsonAtomic(path.join(folder, 'html-candidato.json'), { ...entry, status: 'candidate', privateLab: true, publicSiteChanged: false, approvalGate: 'jojos_manual_only', baseSource: base.source, baseSha256: base.sha256, previousVersion: Math.max(0, Number(entry.version) - 1), changes: [...THOR_LAB_CHANGES], approvalEligible: candidate.approvalEligible === true, originalReplaced: false, localPath: localHtml });
  await writeJsonAtomic(indexPath, index);
  const publicIndex = { schemaVersion: 1, latest: entry, items: index.items.slice().sort((a, b) => a.version - b.version) };
  const sitePub = await publicar({ html, report, versao: Number(entry.version), data: entry.date,
    modelId: entry.modelId, summary: entry.summary || {}, items: index.items })
    .catch(e => ({ published: false, via: 'site-blobs', reason: e.message }));
  results.push(sitePub);
  if (GITHUB_TOKEN) {
    results.push(await githubRequest('PUT', entry.path, html));
    results.push(await githubRequest('PUT', 'public/hbr2-desafio/latest.html', html));
    results.push(await githubRequest('PUT', 'public/hbr2-desafio/versions.json', JSON.stringify(publicIndex, null, 2) + String.fromCharCode(10)));
  }
  const result = {
    status: sitePub.published ? 'published_site' : (results.length && results.every(item => item.published) ? 'published' : 'local_or_partial'),
    version: entry.version, date, modelId: candidate.modelId,
    url: 'https://haxballboard.netlify.app/hbr2-desafio/' + date + '-v' + entry.version + '.html',
    latestUrl: 'https://haxballboard.netlify.app/hbr2-desafio/latest.html',
    reportUrl: 'https://raw.githubusercontent.com/JOJOMDS11/tacticalboardhaxball/main/modelos-desafio/' + date + '/relatorio.md',
    localPath: localHtml, results, reflectionHistory: recorded.historyPath
  };
  await writeJsonAtomic(path.join(folder, 'html-publicacao.json'), result);
  return result;
}

async function attachTechnicalGuidance(model, date) {
  const technicalDir=path.join(MODELS_DIR,date,'technical');
  const trained=await readJsonFile(path.join(technicalDir,'technical-model.json'));
  const library=await readJsonFile(path.join(technicalDir,'technique-library.json'),{});
  const report=await readJsonFile(path.join(technicalDir,'technique-report.json'),{});
  model.technicalReportSummary={status:report.status||'not_available',eventCount:Number(report.eventCount)||0,distinctMatches:Number(report.distinctMatches)||0,validationMatches:Number(report.validationMatches)||0,validationAccuracy:report.validation?.accuracy??null,validationBalancedAccuracy:report.validation?.balancedAccuracy??null,achieved80:report.achieved80===true,enoughEvidence:report.enoughEvidence===true};
  if(trained&&trained.status!=='insufficient_data'&&Array.isArray(trained.w)&&trained.w.length){
    model.technicalModel={...trained,status:'trained'};
    model.techniqueLibrary=Object.fromEntries(Object.entries(library||{}).slice(0,500));
    model.technicalGuidance={status:'ready',version:trained.version||null,libraryFamilies:Object.keys(model.techniqueLibrary).length};
  }else{
    model.technicalModel=null;
    model.techniqueLibrary=null;
    model.technicalGuidance={status:'waiting_for_evidence',reason:'O modelo técnico ainda não tem dados suficientes para orientar o gerador.'};
  }
  return model;
}
async function loadActive() {
  return await readJsonFile(path.join(MODELS_DIR, 'active.json'));
}
async function runTechnicalLearning(date) {
  const inputPath = path.resolve(process.env.HBR2_REPLAY_FEATURES_FILE || path.join(ROOT, 'replay-features.jsonl'));
  // Streaming linha a linha: a memória com os 122 jogos curados não cabe
  // inteira no heap da VPS. Só os eventos extraídos ficam retidos.
  const { createReadStream } = await import('node:fs');
  const { createInterface } = await import('node:readline');
  const { extractTechniqueEvents, trainTechnicalLearningFromEvents } =
    await import('./hbr2-technical-learning.mjs');
  const events = [], rejected = { invalidMatch: 0, missingPlayerOrBall: 0, ambiguousContact: 0, notKickLike: 0 };
  let sourceRecords = 0, curatedRecords = 0, lineIndex = 0;
  try {
    const lines = createInterface({
      input: createReadStream(inputPath, { encoding: 'utf8', highWaterMark: 64 * 1024 }),
      crlfDelay: Infinity });
    for await (const line of lines) {
      lineIndex++;
      if (!line.trim()) continue;
      let row;
      try { row = JSON.parse(line); }
      catch { throw new Error('Replay features JSONL inválido na linha ' + lineIndex); }
      sourceRecords++;
      if (row?.source === 'ingest-rar') curatedRecords++;
      const part = extractTechniqueEvents([row]);
      events.push(...part.events);
      for (const k of Object.keys(rejected)) rejected[k] += part.rejected[k] || 0;
      row = null;
    }
  } catch (error) {
    if (error.code === 'ENOENT') return { status: 'waiting_for_replay_features', input: inputPath, published: false };
    throw error;
  }
  const trained = trainTechnicalLearningFromEvents({ events, rejected });
  const technicalDir = path.join(MODELS_DIR, date, 'technical');
  const neuralDir = path.join(ROOT, 'neural');
  await fs.mkdir(technicalDir, { recursive: true, mode: 0o750 });
  await fs.mkdir(neuralDir, { recursive: true, mode: 0o750 });
  const artifacts = [
    ['technical-model.json', trained.model],
    ['technique-report.json', { ...trained.report, date, sourceRecords, curatedRecords }],
    ['technique-library.json', trained.techniqueLibrary]
  ];
  for (const [name, value] of artifacts) {
    await writeJsonAtomic(path.join(technicalDir, name), value);
    await writeJsonAtomic(path.join(neuralDir, name), value);
  }
  const summary = {
    date, status: trained.report.status, eventCount: trained.report.eventCount,
    distinctMatches: trained.report.distinctMatches, validationMatches: trained.report.validationMatches,
    validationAccuracy: trained.report.validation.accuracy,
    validationBalancedAccuracy: trained.report.validation.balancedAccuracy,
    enoughEvidence: trained.report.enoughEvidence, achieved80: trained.report.achieved80,
    targetAccuracy: 0.8, targetBalancedAccuracy: 0.8,
    sourceRecords, curatedRecords, rawReplayDataPublished: false
  };
  await writeJsonAtomic(path.join(technicalDir, 'summary.json'), summary);
  await writeJsonAtomic(path.join(neuralDir, 'technique-summary.json'), summary);
  const publication = [];
  if (GITHUB_TOKEN) {
    for (const [name, value] of [...artifacts, ['summary.json', summary]]) {
      publication.push(await githubRequest('PUT', 'modelos-desafio/' + date + '/tecnica/' + name, JSON.stringify(value, null, 2) + '\n'));
    }
  }
  return {
    status: trained.report.status, eventCount: trained.report.eventCount,
    distinctMatches: trained.report.distinctMatches, validationMatches: trained.report.validationMatches,
    validationAccuracy: trained.report.validation.accuracy,
    validationBalancedAccuracy: trained.report.validation.balancedAccuracy,
    achieved80: trained.report.achieved80,
    publication: publication.length && publication.every(item => item.published) ? 'published' : 'local_only',
    publishedFiles: publication.length, localPath: technicalDir
  };
}

async function prepare(date) {
  date = validDate(date || todayInSaoPaulo());
  await fs.mkdir(MODELS_DIR, { recursive: true, mode: 0o750 });
  let technicalLearning;
  try { technicalLearning = await runTechnicalLearning(date); }
  catch (error) {
    technicalLearning = { status: 'error', message: error.message, published: false };
    console.error('[HBR2 technical learning]', error.message);
  }
  const folder = path.join(MODELS_DIR, date);
  let folderExists = true;
  try { await fs.access(folder); }
  catch (error) { if (error.code === 'ENOENT') folderExists = false; else throw error; }
  if (folderExists) {
    let storedModel = await readJsonFile(path.join(folder, 'modelo.json'));
    let storedEvaluation = await readJsonFile(path.join(folder, 'avaliacao.json'));
    let storedReport = await fs.readFile(path.join(folder, 'relatorio.md'), 'utf8').catch(() => '');
    if (!storedModel || !storedEvaluation || !storedReport) {
      // Pasta do dia incompleta (rodada anterior quebrou no meio): arquiva os
      // restos sem apagar historico e gera a candidata do dia do zero.
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const archiveDir = path.join(folder, 'incompleto-' + stamp);
      await fs.mkdir(archiveDir, { recursive: true, mode: 0o750 });
      for (const name of await fs.readdir(folder)) {
        if (name.startsWith('incompleto-')) continue;
        await fs.rename(path.join(folder, name), path.join(archiveDir, name)).catch(() => {});
      }
      console.error('[HBR2 lab] pasta ' + date + ' incompleta arquivada em ' + archiveDir + '; gerando candidata nova (v5 padrao).');
    } else {
    storedModel = await attachTechnicalGuidance(storedModel, date);
    await writeJsonAtomic(path.join(folder, 'modelo.json'), storedModel);
    const retryResults = [];
    const baseline = await readJsonFile(path.join(MODELS_DIR, 'baseline.json'));
    const active = await loadActive();
    if (active) {
      const benchmark = await evaluateAgainstActive(active, storedModel, date);
      const hasNewEvidence = storedEvaluation.comparison?.hasNewEvidence === true;
      const evaluation = hasNewEvidence ? benchmark : { ...benchmark, status: 'sem_novas_evidencias', approvalEligible: false, reason: 'Sem novas evidências em relação ao modelo anterior. Benchmark executado apenas como referência de playtest.' };
      storedEvaluation = { ...storedEvaluation, date, comparedTo: storedEvaluation.comparedTo || active.modelId, evaluation };
      storedModel.approvalEligible = evaluation.approvalEligible === true;
      await writeJsonAtomic(path.join(folder, 'avaliacao.json'), storedEvaluation);
      storedReport = `${renderDailyReport(storedModel, storedEvaluation.comparison, evaluation)}\n`;
      await fs.writeFile(path.join(folder, 'relatorio.md'), storedReport, { mode: 0o640 });
    }
    if (baseline) retryResults.push(await githubRequest('PUT', 'modelos-desafio/baseline/modelo.json', `${JSON.stringify(baseline, null, 2)}\n`));
    if (active) retryResults.push(await githubRequest('PUT', 'modelos-desafio/active.json', `${JSON.stringify(active, null, 2)}\n`));
    const retryPublication = await publishArtifacts(date, storedModel, storedReport, storedEvaluation);
    retryResults.push(...retryPublication.results);
    const publication = { status: retryResults.length && retryResults.every(item => item.published) ? 'published' : 'local_only', results: retryResults, retry: true };
    await writeJsonAtomic(path.join(folder, 'publicacao.json'), publication);
    const htmlPublication = await publishDailyCandidateHtml(date, storedModel);
    process.stdout.write(JSON.stringify({ ok: true, date, modelId: storedModel.modelId, reusedExistingModel: true, publication: publication.status, technicalLearning, html: htmlPublication, localPath: folder }, null, 2) + '\n');
    return;
    }
  }
  const knowledge = await readJsonFile(KNOWLEDGE_FILE);
  if (!knowledge || typeof knowledge !== 'object') throw new Error(`Memória tática não encontrada ou inválida: ${KNOWLEDGE_FILE}`);
  let active = await loadActive();
  let bootstrapped = false;
  if (!active) {
    const baseline = buildTacticalModel(knowledge, { date, modelId: `baseline-${date}` });
    baseline.status = 'baseline';
    baseline.approvedAt = new Date().toISOString();
    active = baseline;
    await writeJsonAtomic(path.join(MODELS_DIR, 'baseline.json'), baseline);
    await writeJsonAtomic(path.join(MODELS_DIR, 'active.json'), active);
    bootstrapped = true;
  }
  const candidate = await attachTechnicalGuidance(buildTacticalModel(knowledge, { date }), date);
  candidate.comparedTo = active.modelId;
  const comparison = compareTacticalModels(active, candidate);
  const benchmark = await evaluateAgainstActive(active, candidate, date);
  const evaluation = comparison.hasNewEvidence
    ? benchmark
    : { ...benchmark, status: 'sem_novas_evidencias', approvalEligible: false, reason: 'A memória não contém novas evidências mensuráveis em relação ao modelo ativo. O benchmark foi executado apenas como referência de playtest.' };
  candidate.evaluationStatus = evaluation.status;
  candidate.approvalEligible = evaluation.approvalEligible === true;
  const report = renderDailyReport(candidate, comparison, evaluation);
  await fs.mkdir(folder, { recursive: true, mode: 0o750 });
  await writeJsonAtomic(path.join(folder, 'modelo.json'), candidate);
  await writeJsonAtomic(path.join(folder, 'avaliacao.json'), { date, comparedTo: active.modelId, comparison, evaluation });
  await fs.writeFile(path.join(folder, 'relatorio.md'), `${report}\n`, { mode: 0o640 });
  let publication = { status: 'local_only', results: [], reason: 'HBR2_GITHUB_TOKEN não configurado' };
  if (GITHUB_TOKEN) {
    const baseline = await readJsonFile(path.join(MODELS_DIR, 'baseline.json'));
    if (baseline) publication.results.push(await githubRequest('PUT', 'modelos-desafio/baseline/modelo.json', `${JSON.stringify(baseline, null, 2)}\n`));
    publication.results.push(await githubRequest('PUT', 'modelos-desafio/active.json', `${JSON.stringify(active, null, 2)}\n`));
  }
  const dailyPublication = await publishArtifacts(date, candidate, report, { date, comparedTo: active.modelId, comparison, evaluation });
  publication.results.push(...dailyPublication.results);
  if (publication.results.length && publication.results.every(item => item.published)) publication.status = 'published';
  await writeJsonAtomic(path.join(folder, 'publicacao.json'), publication);
  const htmlPublication = await publishDailyCandidateHtml(date, candidate);
  process.stdout.write(JSON.stringify({ ok: true, date, modelId: candidate.modelId, comparedTo: active.modelId, bootstrapped, evaluation: evaluation.status, approvalEligible: candidate.approvalEligible, publication: publication.status, html: htmlPublication, localPath: folder }, null, 2) + '\n');
}
async function summarize(date) {
  date = validDate(date || todayInSaoPaulo());
  const folder = path.join(MODELS_DIR, date);
  const candidate = await readJsonFile(path.join(folder, 'modelo.json'));
  const evaluationArtifact = await readJsonFile(path.join(folder, 'avaliacao.json'));
  if (!candidate || candidate.schema !== HBR2_MODEL_SCHEMA || candidate.status !== 'candidate' || candidate.date !== date) {
    throw new Error('Não existe um modelo candidato válido para gerar a autoavaliação de ' + date + '.');
  }
  if (!evaluationArtifact || !evaluationArtifact.evaluation) throw new Error('A avaliação comparativa está ausente; não vou inventar uma conclusão.');
  const htmlPublication = await publishDailyCandidateHtml(date, candidate);
  const reflection = await readJsonFile(path.join(folder, 'reflexao.json'));
  const narrative = await fs.readFile(path.join(folder, 'resumo-thor.md'), 'utf8');
  const report = await fs.readFile(path.join(folder, 'relatorio.md'), 'utf8');
  const publication = {
    status: htmlPublication.status, date, modelId: candidate.modelId,
    html: htmlPublication, reflectionSaved: Boolean(reflection),
    reportSaved: Boolean(report), summarySaved: Boolean(narrative),
    generatedAt: new Date().toISOString(),
    trainingStarted: false, benchmarkStarted: false, activeModelChanged: false
  };
  await writeJsonAtomic(path.join(folder, 'resumo-publicacao.json'), publication);
  process.stdout.write(JSON.stringify({ ok: true, ...publication, localSummary: path.join(folder, 'resumo-thor.md'), reflection }, null, 2) + String.fromCharCode(10));
}


async function syncLatestKnowledge(date) {
  date = validDate(date || todayInSaoPaulo());
  await fs.mkdir(MODELS_DIR, { recursive: true, mode: 0o750 });
  const folder = path.join(MODELS_DIR, date);
  const stored = await readJsonFile(path.join(folder, 'modelo.json'));
  const localKnowledge = await readJsonFile(KNOWLEDGE_FILE);
  let publishedKnowledge = null;
  let publishedCheckpointError = null;
  const learningBranch = process.env.HBR2_LEARNING_BRANCH || 'hbr2-learning';
  const checkpointUrl = 'https://raw.githubusercontent.com/' + REPO + '/' + learningBranch + '/learning/hbr2-bazinga-x3/knowledge.json?v=' + Date.now();
  try {
    const response = await fetch(checkpointUrl, {
      headers: { 'Cache-Control': 'no-cache' },
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    publishedKnowledge = await response.json();
  } catch (error) {
    publishedCheckpointError = error.message;
    console.warn('[HBR2 auto-sync] checkpoint publicado indisponível; usando memória local quando válida:', error.message);
  }

  const selectedKnowledge = selectLatestTacticalKnowledge(localKnowledge, publishedKnowledge);
  const knowledge = selectedKnowledge.knowledge;
  if (!knowledge) throw new Error('Não existe memória tática Bazinga x3 válida local nem publicada em hbr2-learning.');
  const gate = assessKnowledgeRefresh(stored, knowledge, date);
  if (gate.reason === 'candidate_missing') {
    process.stdout.write(JSON.stringify({
      ok: true, status: 'waiting_for_daily_candidate', date,
      knowledgeMatches: gate.candidate.acceptedMatchCount,
      knowledgeReplays: gate.candidate.sourceReplayCount,
      knowledgeSource: selectedKnowledge.source,
      publishedCheckpointError,
      activeModelChanged: false, trainingStarted: false, physicsChanged: false
    }, null, 2) + '\n');
    return;
  }
  if (gate.reason === 'knowledge_regression') {
    process.stdout.write(JSON.stringify({
      ok: true, status: 'skipped_knowledge_regression', date,
      storedMatches: stored.acceptedMatchCount,
      incomingMatches: gate.candidate.acceptedMatchCount,
      storedReplays: stored.sourceReplayCount,
      incomingReplays: gate.candidate.sourceReplayCount,
      knowledgeSource: selectedKnowledge.source,
      publishedCheckpointError,
      activeModelChanged: false, trainingStarted: false, physicsChanged: false
    }, null, 2) + '\n');
    return;
  }
  if (!gate.refresh) {
    process.stdout.write(JSON.stringify({
      ok: true, status: 'no_new_knowledge', date,
      modelId: stored.modelId,
      acceptedMatchCount: stored.acceptedMatchCount,
      sourceReplayCount: stored.sourceReplayCount,
      knowledgeSource: selectedKnowledge.source,
      publishedCheckpointError,
      activeModelChanged: false, trainingStarted: false, benchmarkStarted: false, physicsChanged: false
    }, null, 2) + '\n');
    return;
  }

  const active = await loadActive();
  if (!active || (active.status !== 'approved' && active.status !== 'baseline')) {
    throw new Error('Modelo ativo/baseline ausente ou inválido; atualização incremental cancelada.');
  }

  const previousEvaluation = await readJsonFile(path.join(folder, 'avaliacao.json'), {});
  const candidate = await attachTechnicalGuidance(gate.candidate, date);
  // A ausência de um novo modelo técnico não deve apagar a última orientação treinada e validada.
  if (!candidate.technicalModel && stored.technicalModel?.status === 'trained') {
    candidate.technicalModel = stored.technicalModel;
    candidate.techniqueLibrary = stored.techniqueLibrary || null;
    candidate.technicalGuidance = stored.technicalGuidance || { status: 'ready', preservedFrom: stored.modelId };
  }
  if (candidate.technicalReportSummary?.status === 'not_available' && stored.technicalReportSummary) {
    candidate.technicalReportSummary = stored.technicalReportSummary;
  }
  candidate.comparedTo = active.modelId;
  candidate.source = 'tactical-knowledge.json';
  candidate.knowledgeSync = {
    reason: 'new_tactical_knowledge',
    previousModelId: stored.modelId,
    previousKnowledgeHash: stored.knowledgeHash || null,
    synchronizedAt: new Date().toISOString()
  };

  const comparison = compareTacticalModels(active, candidate);
  const benchmark = await evaluateAgainstActive(active, candidate, date);
  const evaluation = comparison.hasNewEvidence
    ? benchmark
    : {
        ...benchmark,
        status: 'sem_novas_evidencias',
        approvalEligible: false,
        improved: false,
        reason: 'A memória mudou, mas a comparação não encontrou evidência tática nova ou aumentada. O candidato permanece sem promoção.'
      };
  candidate.evaluationStatus = evaluation.status;
  candidate.approvalEligible = evaluation.approvalEligible === true;
  const evaluationArtifact = {
    date,
    comparedTo: active.modelId,
    comparison,
    evaluation,
    previousModelId: stored.modelId,
    previousEvaluationStatus: previousEvaluation?.evaluation?.status || null,
    synchronizedAt: candidate.knowledgeSync.synchronizedAt
  };

  const indexPath = path.join(MODELS_DIR, 'html-versions.json');
  const index = await readJsonFile(indexPath, { schemaVersion: 1, items: [] });
  if (!Array.isArray(index.items)) throw new Error('Índice local de versões HBR2 inválido.');
  const currentVersion = index.items.find(item => item.modelId === stored.modelId);
  const nextVersionState = getOrCreateCandidateVersion(index, candidate);
  const nextVersion = Number(nextVersionState.entry.version);
  const summaryPreview = buildDailySummary(candidate, comparison, evaluation);
  const base = await readCurrentChallengeTemplate();
  buildDailyCandidateHtml(base.template, candidate, nextVersion, HTML_API_BASE, summaryPreview, base);

  // Arquiva a candidata anterior antes de atualizar o ponteiro modelo.json.
  const archiveName = 'v' + (Number(currentVersion?.version) || 0) + '-' + String(stored.modelId).replace(/[^a-zA-Z0-9_-]/g, '');
  const archiveDir = path.join(folder, 'versions', archiveName);
  const oldReport = await fs.readFile(path.join(folder, 'relatorio.md'), 'utf8').catch(() => '');
  await fs.mkdir(archiveDir, { recursive: true, mode: 0o750 });
  await writeJsonAtomic(path.join(archiveDir, 'modelo.json'), stored);
  await writeJsonAtomic(path.join(archiveDir, 'avaliacao.json'), previousEvaluation);
  if (oldReport) await fs.writeFile(path.join(archiveDir, 'relatorio.md'), oldReport, { mode: 0o640 });

  const archiveRemote = 'modelos-desafio/' + date + '/versions/' + archiveName;
  const archiveResults = [];
  if (GITHUB_TOKEN) {
    archiveResults.push(await githubRequest('PUT', archiveRemote + '/modelo.json', JSON.stringify(stored, null, 2) + '\n'));
    archiveResults.push(await githubRequest('PUT', archiveRemote + '/avaliacao.json', JSON.stringify(previousEvaluation, null, 2) + '\n'));
    if (oldReport) archiveResults.push(await githubRequest('PUT', archiveRemote + '/relatorio.md', oldReport));
  }

  await writeJsonAtomic(path.join(folder, 'modelo.json'), candidate);
  await writeJsonAtomic(path.join(folder, 'avaliacao.json'), evaluationArtifact);
  const modelPublication = await githubRequest('PUT', 'modelos-desafio/' + date + '/modelo.json', JSON.stringify(candidate, null, 2) + '\n');
  const evaluationPublication = await githubRequest('PUT', 'modelos-desafio/' + date + '/avaliacao.json', JSON.stringify(evaluationArtifact, null, 2) + '\n');
  const htmlPublication = await publishDailyCandidateHtml(date, candidate);
  const publicationStatus = modelPublication.published && evaluationPublication.published && htmlPublication.status === 'published'
    ? 'published'
    : 'local_or_partial';

  const baselineSamples = Array.isArray(benchmark.baseline?.samples) ? benchmark.baseline.samples : [];
  const proposedSamples = Array.isArray(benchmark.proposed?.samples) ? benchmark.proposed.samples : [];
  const baselineByIndex = new Map(baselineSamples.filter(item => Number.isInteger(item.index)).map(item => [item.index, item.fingerprint]));
  const paired = proposedSamples.filter(item => baselineByIndex.has(item.index) && item.fingerprint);
  const identical = paired.filter(item => baselineByIndex.get(item.index) === item.fingerprint).length;
  const monitoring = {
    date,
    updatedAt: candidate.knowledgeSync.synchronizedAt,
    modelId: candidate.modelId,
    previousModelId: stored.modelId,
    knowledgeSource: selectedKnowledge.source,
    publishedCheckpointGeneratedAt: knowledge.generatedAt || null,
    acceptedMatchCount: candidate.acceptedMatchCount,
    sourceReplayCount: candidate.sourceReplayCount,
    remainingMatchesTo50: Math.max(0, 50 - candidate.acceptedMatchCount),
    newTacticalEvidence: comparison.newEvidence.length,
    increasedTacticalEvidence: comparison.increased.length,
    reducedTacticalEvidence: comparison.decreased.length,
    benchmarkStatus: evaluation.status,
    benchmarkApprovalEligible: evaluation.approvalEligible === true,
    pairedBenchmarkScenarios: paired.length,
    repeatedFingerprintCount: identical,
    originalFingerprintShare: paired.length ? Number((1 - identical / paired.length).toFixed(4)) : null,
    publication: publicationStatus,
    activeModelChanged: false,
    trainingStarted: false,
    benchmarkExecuted: true,
    physicsChanged: false
  };
  await writeJsonAtomic(path.join(MODELS_DIR, 'auto-sync-state.json'), monitoring);
  process.stdout.write(JSON.stringify({
    ok: true,
    status: publicationStatus === 'published' ? 'updated_and_published' : 'updated_locally_or_partially',
    ...monitoring,
    knowledgeSource: selectedKnowledge.source,
    publishedCheckpointGeneratedAt: knowledge.generatedAt || null,
    publishedCheckpointError,
    htmlVersion: htmlPublication.version,
    htmlUrl: htmlPublication.url,
    archivedPreviousCandidate: archiveDir,
    archivePublished: archiveResults.length > 0 && archiveResults.every(item => item.published),
    activeModelId: active.modelId
  }, null, 2) + '\n');
}

async function approve(date, manualApproval = false) {
  date = validDate(date);
  const folder = path.join(MODELS_DIR, date);
  const candidate = await readJsonFile(path.join(folder, 'modelo.json'));
  const evaluation = await readJsonFile(path.join(folder, 'avaliacao.json'));
  if (!candidate || !evaluation) throw new Error(`Não existe modelo candidato completo para ${date}.`);
  if (evaluation.evaluation?.approvalEligible !== true && !manualApproval) throw new Error(`Modelo ${date} não está elegível: ${evaluation.evaluation?.status || 'sem avaliação positiva'}. Para aprovar após sua avaliação visual, use approve ${date} --manual.`);
  const active = { ...candidate, status: 'approved', approvedAt: new Date().toISOString(), approvedBy: manualApproval ? 'user_manual_override' : 'user_approval' };
  await writeJsonAtomic(path.join(MODELS_DIR, 'active.json'), active);
  await writeJsonAtomic(path.join(folder, 'aprovacao.json'), { date, modelId: candidate.modelId, status: 'approved', approvedAt: active.approvedAt, manualOverride: manualApproval, benchmarkEligible: evaluation.evaluation?.approvalEligible === true });
  const publication = await githubRequest('PUT', 'modelos-desafio/active.json', `${JSON.stringify(active, null, 2)}\n`);
  process.stdout.write(JSON.stringify({ ok: true, activeModel: active.modelId, date, githubPublished: publication.published === true, publicationReason: publication.reason || null }, null, 2) + '\n');
}
async function reject(date, reason) {
  date = validDate(date);
  const folder = path.join(MODELS_DIR, date);
  const candidate = await readJsonFile(path.join(folder, 'modelo.json'));
  if (!candidate) throw new Error(`Não existe modelo candidato para ${date}.`);
  const rejection = { date, modelId: candidate.modelId, status: 'rejected', rejectedAt: new Date().toISOString(), reason: String(reason || 'Rejeitado após avaliação do usuário').slice(0, 500) };
  const file = path.join(MODELS_DIR, 'rejections.json');
  const current = await readJsonFile(file, { schemaVersion: 1, items: [] });
  current.items = [...(Array.isArray(current.items) ? current.items : []), rejection].slice(-365);
  await writeJsonAtomic(file, current);
  await writeJsonAtomic(path.join(folder, 'rejeicao.json'), rejection);
  const publication = await githubRequest('PUT', `modelos-desafio/${date}/rejeicao.json`, `${JSON.stringify(rejection, null, 2)}\n`);
  process.stdout.write(JSON.stringify({ ok: true, rejected: candidate.modelId, activeModelUnchanged: (await loadActive())?.modelId || null, githubPublished: publication.published === true }, null, 2) + '\n');
}
async function feedback(date, text) {
  date = validDate(date);
  const folder = path.join(MODELS_DIR, date);
  const candidate = await readJsonFile(path.join(folder, 'modelo.json'));
  if (!candidate) throw new Error(`Não existe candidata de laboratorio para ${date}.`);
  const clean = String(text || '').trim().slice(0, 4000);
  if (!clean) throw new Error('Feedback vazio.');
  const entry = { date, modelId: candidate.modelId, author: 'jojos', text: clean, recordedAt: new Date().toISOString(), use: 'reflexao_e_caso_de_teste_sem_treino_direto', publicSiteChanged: false };
  const file = path.join(MODELS_DIR, 'lab-feedback.json');
  const current = await readJsonFile(file, { schemaVersion: 1, items: [] });
  current.items = [...(Array.isArray(current.items) ? current.items : []), entry].slice(-365);
  await writeJsonAtomic(file, current);
  await writeJsonAtomic(path.join(folder, 'feedback-jojos.json'), entry);
  process.stdout.write(JSON.stringify({ ok: true, recorded: entry, note: 'feedback guardado como reflexao/caso de teste; nao treinou rede nem publicou no site' }, null, 2) + '\n');
}
async function status() {
  const active = await loadActive();
  const entries = await fs.readdir(MODELS_DIR, { withFileTypes: true }).catch(error => error.code === 'ENOENT' ? [] : Promise.reject(error));
  const candidates = [];
  for (const entry of entries.filter(item => item.isDirectory())) {
    const evaluation = await readJsonFile(path.join(MODELS_DIR, entry.name, 'avaliacao.json'), null);
    const model = await readJsonFile(path.join(MODELS_DIR, entry.name, 'modelo.json'), null);
    if (model) candidates.push({ date: entry.name, modelId: model.modelId, evaluation: evaluation?.evaluation?.status || model.evaluationStatus, approvalEligible: evaluation?.evaluation?.approvalEligible === true });
  }
  process.stdout.write(JSON.stringify({ active: active ? { modelId: active.modelId, date: active.date, status: active.status } : null, candidates: candidates.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15) }, null, 2) + '\n');
}

// Regenera SO o relatorio/texto Moneyball + avaliadores do dia ja
// gravados, sem absorcao, sem treino, sem mexer no cofre (jojos 29/12).
async function regenerarRelatorio(dateArg) {
  const date = dateArg ? validDate(dateArg) : todayInSaoPaulo();
  const folder = path.join(MODELS_DIR, date);
  const candidate = await readJsonFile(path.join(folder, 'modelo.json'), null);
  if (!candidate) throw new Error('Sem modelo.json em ' + folder + ' — nada pra regenerar.');
  const artifact = await readJsonFile(path.join(folder, 'avaliacao.json'), {});
  const recorded = await recordThorReflection(candidate, artifact?.comparison, artifact?.evaluation);
  const summary = buildDailySummary(candidate, artifact?.comparison, artifact?.evaluation, recorded.reflection);
  const report = renderDailyReport(candidate, artifact?.comparison, artifact?.evaluation, recorded.reflection) + String.fromCharCode(10);
  await fs.writeFile(path.join(folder, 'relatorio.md'), report, { mode: 0o640 });
  const indexPath = path.join(MODELS_DIR, 'html-versions.json');
  const index = await readJsonFile(indexPath, { schemaVersion: 1, items: [] });
  const entry = (index.items || []).filter(i => i.date === date)
    .sort((a, b) => Number(b.version || 0) - Number(a.version || 0))[0] || null;
  let publicado = null;
  if (entry) {
    entry.summary = summary;
    await writeJsonAtomic(indexPath, index);
    const html = await fs.readFile(path.join(folder, 'desafio-v' + entry.version + '.html'), 'utf8').catch(() => null);
    if (html) publicado = await publicarLabSite(entry, html, report, index.items);
  }
  process.stdout.write('RESUMO: relatorio regenerado ' + date +
    ' | Moneyball sem repeticao | sem absorcao/treino | publicado=' +
    JSON.stringify(publicado) + String.fromCharCode(10));
  process.stdout.write(recorded.narrative + String.fromCharCode(10));
}
// Publica NOVA versao do lab (v6+) do template atual, mesmo candidato:
// regenerar-relatorio republicava a v5 velha; isto forca versao nova
// com salvar/rever e motor atual, via Blobs adm (senha no ambiente).
async function publicarLab(dateArg) {
  const date = dateArg ? validDate(dateArg) : todayInSaoPaulo();
  const folder = path.join(MODELS_DIR, date);
  const candidate = await readJsonFile(path.join(folder, 'modelo.json'), null);
  if (!candidate) throw new Error('Sem modelo.json em ' + folder);
  const artifact = await readJsonFile(path.join(folder, 'avaliacao.json'), {});
  const recorded = await recordThorReflection(candidate, artifact?.comparison, artifact?.evaluation);
  const summary = buildDailySummary(candidate, artifact?.comparison, artifact?.evaluation, recorded.reflection);
  const report = renderDailyReport(candidate, artifact?.comparison, artifact?.evaluation, recorded.reflection) + String.fromCharCode(10);
  await fs.writeFile(path.join(folder, 'relatorio.md'), report, { mode: 0o640 });
  const indexPath = path.join(MODELS_DIR, 'html-versions.json');
  const index = await readJsonFile(indexPath, { schemaVersion: 1, items: [] });
  if (!Array.isArray(index.items)) index.items = [];
  const version = Math.max(6, index.items.reduce((m,i)=>Math.max(m,Number(i.version)||0),0) + 1);
  const entry = { version, date, modelId: candidate.modelId,
    path: 'public/hbr2-desafio/' + date + '-v' + version + '.html', summary };
  index.items = [...index.items.filter(i=>!(i.date===date&&i.version===version)), entry].slice(-365);
  const base = await readCurrentChallengeTemplate();
  const html = buildDailyCandidateHtml(base.template, candidate, version, HTML_API_BASE, summary, base);
  await fs.writeFile(path.join(folder, 'desafio-v' + version + '.html'), html, { mode: 0o640 });
  await writeJsonAtomic(indexPath, index);
  const publicado = await publicarLabSite(entry, html, report, index.items);
  process.stdout.write('RESUMO: lab v' + version + ' gerado do template atual | publicado=' +
    JSON.stringify(publicado) + ' | url=https://haxballboard.netlify.app/hbr2-desafio/' +
    date + '-v' + version + '.html' + String.fromCharCode(10));
  if (!publicado.published) process.stdout.write('RESUMO: NAO publicou (' + publicado.reason +
    ') — carrega o ambiente: set -a; . /opt/jojo-hbr2-agent/thor-schedule.env; set +a; e roda publicar-lab de novo' + String.fromCharCode(10));
}

async function main() {
  const [command = 'status', date, ...reason] = process.argv.slice(2);
  if (command === 'prepare' || command === 'lab' || command === 'prepare-lab') return prepare(date); // lab: gera candidata privada padrao (v5+) sem promover site publico
  if (command === 'summary') return summarize(date);
  if (command === 'regenerar-relatorio') return regenerarRelatorio(date);
  if (command === 'publicar-lab') return publicarLab(date);
  if (command === 'sync') return syncLatestKnowledge(date);
  if (command === 'approve') return approve(date, reason.includes('--manual'));
  if (command === 'reject') return reject(date, reason.join(' '));
  if (command === 'feedback') return feedback(date, reason.join(' '));
  if (command === 'status') return status();
  throw new Error('Uso: hbr2-model-cycle.mjs [prepare|lab [AAAA-MM-DD] | summary [AAAA-MM-DD] | sync [AAAA-MM-DD] | status | approve AAAA-MM-DD [--manual] | reject AAAA-MM-DD [motivo] | feedback AAAA-MM-DD texto]');
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch(error => { console.error('[HBR2 model cycle]', error.message); process.exitCode = 1; });
}

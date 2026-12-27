#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildThorUnderstandingAudit } from '../worker/hbr2-decision-evaluator.mjs';
import { evaluateTechnicalModelOnHoldout } from '../worker/hbr2-technical-learning.mjs';

const ROOT = path.resolve(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent');
const MODELS_DIR = path.resolve(process.env.HBR2_MODELS_DIR || path.join(ROOT, 'models'));
const inputPath = path.resolve(process.env.HBR2_REPLAY_FEATURES_FILE || path.join(ROOT, 'replay-features.jsonl'));
const annotationsPath = process.env.HBR2_DECISION_ANNOTATIONS_FILE
  ? path.resolve(process.env.HBR2_DECISION_ANNOTATIONS_FILE) : null;
const predictionsPath = process.env.HBR2_DECISION_PREDICTIONS_FILE
  ? path.resolve(process.env.HBR2_DECISION_PREDICTIONS_FILE) : null;
const token = process.env.HBR2_GITHUB_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const repository = process.env.HBR2_GITHUB_REPO || 'JOJOMDS11/tacticalboardhaxball';
const branch = process.env.HBR2_GITHUB_BRANCH || 'main';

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
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new Error('Data inválida.');
  return value;
}
async function readOptionalArray(file, label) {
  if (!file) return [];
  try {
    const parsed = JSON.parse(await fs.readFile(file, 'utf8'));
    if (!Array.isArray(parsed)) throw new Error(label + ' precisa ser um array JSON.');
    return parsed;
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}
async function writeAtomic(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o750 });
  const temporary = file + '.' + process.pid + '.tmp';
  await fs.writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { mode: 0o640 });
  await fs.rename(temporary, file);
}
async function publishSummary(filePath, content) {
  if (!token) return { status: 'local_only', reason: 'Credencial GitHub não disponível no ambiente.' };
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  const endpoint = 'https://api.github.com/repos/' + repository + '/contents/' + encodedPath;
  const headers = {
    Authorization: 'Bearer ' + token,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  const existing = await fetch(endpoint + '?ref=' + encodeURIComponent(branch), {
    headers, signal: AbortSignal.timeout(15000)
  });
  let sha = null;
  if (existing.ok) sha = (await existing.json()).sha || null;
  else if (existing.status !== 404) throw new Error('GitHub GET falhou com HTTP ' + existing.status + '.');
  const payload = {
    message: 'hbr2: publicar auditoria de entendimento ' + filePath.split('/')[1],
    content: Buffer.from(content, 'utf8').toString('base64'),
    branch
  };
  if (sha) payload.sha = sha;
  const response = await fetch(endpoint, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error('GitHub PUT falhou com HTTP ' + response.status + '.');
  const result = await response.json();
  return { status: 'published', path: filePath, commit: result.commit?.sha || null };
}

async function loadLatestTechnicalModel(maxDate) {
  let entries;
  try { entries = await fs.readdir(MODELS_DIR, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  const dates = entries.filter(entry => entry.isDirectory() && /^\\d{4}-\\d{2}-\\d{2}$/.test(entry.name) && entry.name <= maxDate)
    .map(entry => entry.name).sort().reverse();
  for (const modelDate of dates) {
    const file = path.join(MODELS_DIR, modelDate, 'technical', 'technical-model.json');
    try {
      const model = JSON.parse(await fs.readFile(file, 'utf8'));
      if (model && model.status !== 'insufficient_data' && Array.isArray(model.w) && Array.isArray(model.classes)) {
        return { date: modelDate, model };
      }
    } catch (error) {
      if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
    }
  }
  return null;
}

async function main() {
  const date = validDate(process.argv[2] || todayInSaoPaulo());
  const raw = await fs.readFile(inputPath, 'utf8');
  const rows = raw.split(/\r?\n/).filter(Boolean).map((line, index) => {
    try { return JSON.parse(line); }
    catch { throw new Error('Replay features JSONL inválido na linha ' + (index + 1)); }
  });
  const [annotations, predictions] = await Promise.all([
    readOptionalArray(annotationsPath, 'Anotações humanas'),
    readOptionalArray(predictionsPath, 'Previsões do THOR')
  ]);
  const [technicalModelEntry] = await Promise.all([loadLatestTechnicalModel(date)]);
  const classification = technicalModelEntry
    ? evaluateTechnicalModelOnHoldout(rows, technicalModelEntry.model)
    : {
        status: 'not_available',
        source: 'Nenhum technical-model.json treinado foi encontrado no diretório local de modelos.',
        playJudgment: { accuracy: null, balancedAccuracy: null, examples: 0, matches: 0 },
        playerPerformance: { status: 'not_yet_measurable', accuracy: null, balancedAccuracy: null, players: 0, matches: 0, minimumActionsPerPlayer: 3 }
      };
  classification.modelDate = technicalModelEntry?.date || null;
  const report = { ...buildThorUnderstandingAudit(rows, { annotations, predictions }), classification, date };
  const content = JSON.stringify(report, null, 2) + '\n';
  const localPath = path.join(ROOT, 'decision-audit', date, 'summary.json');
  const modelPath = path.join(MODELS_DIR, date, 'understanding', 'summary.json');
  await writeAtomic(localPath, report);
  await writeAtomic(modelPath, report);

  let publication;
  try {
    publication = await publishSummary('modelos-desafio/' + date + '/understanding/summary.json', content);
    if (publication.status === 'published') {
      const latestIndex = JSON.stringify({
        schemaVersion: 1,
        date,
        path: date + '/understanding/summary.json',
        generatedAt: report.generatedAt
      }, null, 2) + '\n';
      publication.latestIndex = await publishSummary('modelos-desafio/understanding/latest.json', latestIndex);
    }
  } catch (error) {
    publication = { status: 'local_only', reason: error.message };
  }
  process.stdout.write(JSON.stringify({
    ok: true,
    date,
    auditStatus: report.status,
    matches: report.matches,
    observedDomainCoveragePercent: report.observedDomainCoveragePercent,
    verifiedUnderstandingPercent: report.verifiedUnderstandingPercent,
    verifiedUnderstandingStatus: report.verifiedUnderstandingStatus,
    reviewedDecisions: report.validation.evaluatedDecisions,
    distinctReviewedMatches: report.validation.distinctMatches,
    classificationModelDate: report.classification.modelDate || null,
    playJudgment: report.classification.playJudgment,
    playerPerformance: report.classification.playerPerformance,
    localPath,
    modelPath,
    publication,
    activeModelChanged: false,
    trainingStarted: false,
    benchmarkStarted: false,
    challengeGeneratorChanged: false,
    physicsChanged: false
  }, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => {
    process.stderr.write(JSON.stringify({ ok: false, error: error.message }) + '\n');
    process.exitCode = 1;
  });
}

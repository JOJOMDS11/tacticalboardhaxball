#!/usr/bin/env node
// Treina o THOR neural em STREAMING na VPS de 1 GB: lê votos JSONL linha
// a linha a cada época, sem carregar o arquivo nem o conjunto de features
// na memória. Sorteada (measuredOnly) nunca treina; só mede no fim.
//
// Uso (comando curto):
//   node --max-old-space-size=160 scripts/train-thor-neural.mjs votos.jsonl candidato.json
// votos.jsonl: 1 voto de bifurcação por linha (export da API:
//   jq -c '.votes[]' export.json > votos.jsonl)
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { initNeural, pairFeatures, trainNeuralExample, neuralLogit,
  sigmoid, NEURAL_INFLUENCE_CAP,
  NEURAL_VERSION } from '../thor-human-review/bifurcation/neural.mjs';

const [input, output] = process.argv.slice(2);
if (!input) {
  console.error('Uso: node scripts/train-thor-neural.mjs votos.jsonl [candidato.json]');
  process.exit(1);
}
const exampleOf = vote => {
  const snap = vote.snapshot || vote;
  const pair = pairFeatures({ initialState: snap.initialState,
    options: snap.options, category: vote.category,
    focalPlayerId: snap.focalPlayerId });
  return pair ? { pair, label: vote.choice === 'A' ? 1 : 0,
    weight: vote.feedbackWeight ?? 1 } : null;
};
async function* streamExamples(measuredOnly) {
  const rl = createInterface({ input: createReadStream(input), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim()) continue;
    let vote;
    try { vote = JSON.parse(line); } catch { continue; }
    if (vote.testOnly) continue;
    if (measuredOnly ? !vote.measuredOnly
      : (vote.measuredOnly || !vote.trainingEligible)) continue;
    const ex = exampleOf(vote);
    if (ex) yield ex;
  }
}
const collectCount = async measuredOnly => {
  let n = 0;
  for await (const _ of streamExamples(measuredOnly)) n++;
  return n;
};

const trainingCount = await collectCount(false);
if (trainingCount < 2) {
  console.log(JSON.stringify({ version: NEURAL_VERSION, weights: null,
    training: { votesUsed: trainingCount },
    reason: 'Menos de 2 votos de treino no arquivo; rede não treinou.' }, null, 2));
  process.exit(0);
}
const net = initNeural();
const epochs = Math.max(20, Math.min(300, Math.round(600 / trainingCount)));
for (let epoch = 0; epoch < epochs; epoch++) {
  // Época em streaming de verdade: relê o arquivo e treina exemplo a
  // exemplo, sem reter conjunto nenhum (VPS 1 GB).
  for await (const ex of streamExamples(false))
    trainNeuralExample(net, ex, { lr: 0.08 * Math.pow(0.99, epoch) });
}
async function evaluateStreaming(measuredOnly) {
  let n = 0, heuristic = 0, combined = 0, loss = 0;
  for await (const { pair, label } of streamExamples(measuredOnly)) {
    n++;
    const logit = neuralLogit(net, pair), p = sigmoid(logit);
    loss += -(label ? Math.log(Math.max(p, 1e-9)) : Math.log(Math.max(1 - p, 1e-9)));
    const diff = pair.heuristicA - pair.heuristicB;
    if ((diff >= 0) === (label === 1)) heuristic++;
    if ((diff + 2 * NEURAL_INFLUENCE_CAP * Math.tanh(logit) >= 0) === (label === 1))
      combined++;
  }
  const acc = m => n ? Math.round(m / n * 1000) / 1000 : null;
  return { votes: n, heuristicAccuracy: acc(heuristic),
    combinedAccuracy: acc(combined),
    logLoss: n ? Math.round(loss / n * 1000) / 1000 : null };
}
const trainEval = await evaluateStreaming(false);
const sorteadaEval = await evaluateStreaming(true);
const r6 = v => Math.round(v * 1e6) / 1e6;
const candidate = {
  version: NEURAL_VERSION,
  weights: { W1: net.W1.map(row => row.map(r6)), b1: net.b1.map(r6),
    W2: net.W2.map(r6), b2: r6(net.b2) },
  influenceCap: NEURAL_INFLUENCE_CAP,
  training: { votesUsed: trainingCount, epochs,
    heuristicAccuracy: trainEval.heuristicAccuracy,
    combinedAccuracyAfter: trainEval.combinedAccuracy,
    logLossAfter: trainEval.logLoss },
  sorteada: { votes: sorteadaEval.votes,
    baseHeuristicAccuracy: sorteadaEval.heuristicAccuracy,
    candidateCombinedAccuracy: sorteadaEval.combinedAccuracy,
    note: 'Sorteada só mede, nunca treinou.' },
  note: 'Candidato neural (streaming). Transcende sozinho às 04:00 na absorção.'
};
if (output) writeFileSync(output, JSON.stringify(candidate, null, 2));
console.log(JSON.stringify({ ...candidate, weights: '(gravados no arquivo)' }, null, 2));

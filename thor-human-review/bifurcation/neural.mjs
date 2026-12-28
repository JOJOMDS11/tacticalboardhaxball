// THOR neural pequeno (MLP) que absorve o feedback humano da bifurcação.
//
// Arquitetura: a MESMA rede avalia a opção A e a opção B (pesos
// compartilhados); P(humano escolhe A) = sigmoid(rede(A) - rede(B)).
// Entrada: geometria do lance (progresso, linha livre, espaço, pressão,
// distâncias), tipo da opção, categoria e contexto — os mesmos números
// que a explicação já mostra. Saída: 1 número por opção. ~500 parâmetros,
// sem dependência, roda folgado na VPS de 1 GB.
//
// Treino: SGD online, exemplo a exemplo (streaming): nenhum conjunto de
// features fica retido; quem chama pode reler um arquivo JSONL a cada
// época em vez de carregar tudo na memória. Só voto de treino entra —
// sorteada (measuredOnly) NUNCA treina, ela só mede o candidato pronto.
// Comentário/retrucada não vira verdade: vira PESO (ênfase) no exemplo
// rotulado pelo voto, calculado por quem chama (feedbackWeights).
//
// A rede não substitui a heurística de uma vez: às 04:00 ela transcende
// SOZINHA (sem aprovação) e entra como influência com teto
// (±NEURAL_INFLUENCE_CAP no score), então pode virar a decisão em lance
// apertado e ainda discordar de vocês quando a heurística vê o lance
// muito diferente. Rollback manual do João continua existindo pra
// intervir se o diário fizer muita bosta, sem apagar histórico.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r3 = v => Math.round(v * 1000) / 1000;
const r6 = v => Math.round(v * 1e6) / 1e6;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const NEURAL_VERSION = 'thor-neural-mlp-v1';
export const NEURAL_HIDDEN = 16;
export const NEURAL_INFLUENCE_CAP = 0.75;
const KINDS = ['pass', 'shoot', 'dribble', 'run', 'press', 'cover', 'hold'];
const CATEGORIES = ['com_bola', 'sem_bola', 'defensiva'];
const ROLES = ['GK', 'VL', 'PV'];

export const NEURAL_FEATURES = [
  'scoreHeuristico', 'progresso', 'deslocamentoLateral', 'distanciaAteAlvo',
  'linhaLivre', 'espacoNoAlvo', 'pressaoNoAlvo', 'alvoAteBola',
  'alvoAteGolProprio', 'alvoAteGolAtaque', 'fechaLinhaDoGol',
  'distanciaRecebedor', 'temRecebedor',
  ...KINDS.map(k => 'tipo:' + k),
  ...CATEGORIES.map(c => 'categoria:' + c),
  'pressaoNoFocal', 'bolaX', 'bolaY',
  ...ROLES.map(r => 'papel:' + r)
];
export const NEURAL_INPUT = NEURAL_FEATURES.length;

function laneOpenness(state, from, to, team) {
  let best = Infinity;
  for (const p of state.players.filter(q => q.team !== team)) {
    const dx = to.x - from.x, dy = to.y - from.y, len2 = dx * dx + dy * dy || 1;
    const t = clamp(((p.x - from.x) * dx + (p.y - from.y) * dy) / len2, 0, 1);
    best = Math.min(best, Math.hypot(p.x - (from.x + dx * t), p.y - (from.y + dy * t)));
  }
  return Number.isFinite(best) ? best : 200;
}
function spaceAround(state, point, team) {
  const ds = state.players.filter(q => q.team !== team).map(q => dist(q, point));
  return ds.length ? Math.min(...ds) : 200;
}
function segmentDistance(point, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy || 1;
  const t = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / len2, 0, 1);
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
}

// Features normalizadas de UMA opção no estado inicial do lance.
export function optionFeatures(state, focal, option, category) {
  const dir = focal.team === 'red' ? 1 : -1;
  const target = option.target || focal;
  const ownGoal = { x: -dir * 550, y: 0 }, attackGoal = { x: dir * 550, y: 0 };
  const receiver = option.targetPlayerId
    ? state.players.find(p => String(p.id) === String(option.targetPlayerId)) : null;
  const laneFrom = ['pass', 'shoot'].includes(option.kind) ? state.ball : focal;
  const cap = (v, s) => clamp(v / s, -2, 2);
  return [
    cap(Number.isFinite(option.score) ? option.score : 0, 3),
    cap(dir * (target.x - focal.x), 300),
    cap(Math.abs(target.y - focal.y), 200),
    cap(dist(focal, target), 300),
    cap(Math.min(laneOpenness(state, laneFrom, target, focal.team), 200), 150),
    cap(Math.min(spaceAround(state, target, focal.team), 200), 150),
    cap(Math.min(spaceAround(state, receiver || target, focal.team), 250), 200),
    cap(dist(target, state.ball), 400),
    cap(dist(target, ownGoal), 700),
    cap(dist(target, attackGoal), 700),
    cap(Math.min(segmentDistance(target, state.ball, ownGoal), 200), 150),
    receiver ? cap(dist(focal, receiver), 300) : 0,
    receiver ? 1 : 0,
    ...KINDS.map(k => option.kind === k ? 1 : 0),
    ...CATEGORIES.map(c => category === c ? 1 : 0),
    cap(Math.min(spaceAround(state, focal, focal.team), 250), 200),
    cap(dir * state.ball.x, 550),
    cap(state.ball.y, 240),
    ...ROLES.map(r => focal.role === r ? 1 : 0)
  ];
}

// Par A/B a partir de item gerado ou snapshot de voto (mesmos campos).
export function pairFeatures({ initialState, options, category, focalPlayerId } = {}) {
  const state = initialState;
  const focal = state?.players?.find(p => String(p.id) === String(focalPlayerId));
  if (!state?.ball || !focal || !Array.isArray(options) || options.length !== 2)
    return null;
  return {
    a: optionFeatures(state, focal, options[0], category),
    b: optionFeatures(state, focal, options[1], category),
    heuristicA: Number.isFinite(options[0].score) ? options[0].score : 0,
    heuristicB: Number.isFinite(options[1].score) ? options[1].score : 0
  };
}

function seededRng(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  let state = h >>> 0 || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Rede nova determinística (mesma semente = mesma rede, reproduzível).
export function initNeural(seed = NEURAL_VERSION) {
  const rng = seededRng(seed);
  const scale1 = Math.sqrt(2 / (NEURAL_INPUT + NEURAL_HIDDEN));
  const W1 = Array.from({ length: NEURAL_HIDDEN }, () =>
    Array.from({ length: NEURAL_INPUT }, () => (rng() * 2 - 1) * scale1));
  const scale2 = Math.sqrt(2 / (NEURAL_HIDDEN + 1));
  const W2 = Array.from({ length: NEURAL_HIDDEN }, () => (rng() * 2 - 1) * scale2);
  return { W1, b1: new Array(NEURAL_HIDDEN).fill(0), W2, b2: 0 };
}
export const neuralParamCount = (net = initNeural()) =>
  net.W1.length * net.W1[0].length + net.b1.length + net.W2.length + 1;

function forward(net, x) {
  const hidden = net.W1.map((row, j) => {
    let s = net.b1[j];
    for (let i = 0; i < x.length; i++) s += row[i] * x[i];
    return Math.tanh(s);
  });
  let out = net.b2;
  for (let j = 0; j < hidden.length; j++) out += net.W2[j] * hidden[j];
  return { hidden, out };
}
export const sigmoid = v => 1 / (1 + Math.exp(-clamp(v, -30, 30)));
export function neuralLogit(net, pair) {
  if (!net?.W1 || !pair) return 0;
  return forward(net, pair.a).out - forward(net, pair.b).out;
}
export const neuralProbabilityA = (net, pair) => sigmoid(neuralLogit(net, pair));
// Influência no score da decisão, com teto: rede vira lance apertado,
// não atropela heurística convicta (pode discordar de vocês).
export function neuralInfluence(neural, pair) {
  const net = neural?.weights || neural;
  if (!net?.W1 || !pair) return { logit: 0, influence: 0, probabilityA: 0.5 };
  const logit = neuralLogit(net, pair);
  const cap = neural?.influenceCap || NEURAL_INFLUENCE_CAP;
  return { logit: r3(logit), influence: r3(cap * Math.tanh(logit)),
    probabilityA: r3(sigmoid(logit)) };
}

// Um passo SGD num exemplo {pair, label (1=A, 0=B), weight}.
// Backprop pelos dois ramos (pesos compartilhados somam os gradientes).
export function trainNeuralExample(net, example, { lr = 0.08, l2 = 0.001 } = {}) {
  const { pair, label } = example;
  const weight = clamp(example.weight ?? 1, 0.1, 4);
  const fa = forward(net, pair.a), fb = forward(net, pair.b);
  const p = sigmoid(fa.out - fb.out);
  const dLogit = clamp((p - label) * weight, -2, 2);
  for (const [f, x, sign] of [[fa, pair.a, 1], [fb, pair.b, -1]]) {
    const dOut = dLogit * sign;
    for (let j = 0; j < net.W2.length; j++) {
      const dHidden = dOut * net.W2[j] * (1 - f.hidden[j] * f.hidden[j]);
      net.W2[j] -= lr * (dOut * f.hidden[j] + l2 * net.W2[j]);
      net.b1[j] -= lr * dHidden;
      const row = net.W1[j];
      for (let i = 0; i < x.length; i++)
        row[i] -= lr * (dHidden * x[i] + l2 * row[i]);
    }
    net.b2 -= lr * dOut;
  }
  return { probabilityA: p,
    loss: -(label ? Math.log(Math.max(p, 1e-9)) : Math.log(Math.max(1 - p, 1e-9))) };
}

// Época em streaming: consome qualquer iterável (array, gerador, linhas de
// arquivo) exemplo a exemplo, sem reter o conjunto.
export function trainNeuralEpoch(net, examples, opts = {}) {
  let n = 0, loss = 0;
  for (const example of examples) {
    if (!example?.pair) continue;
    loss += trainNeuralExample(net, example, opts).loss;
    n++;
  }
  return { examples: n, meanLoss: n ? r3(loss / n) : null };
}

export function evaluateExamples(net, examples) {
  let n = 0, neuralMatch = 0, heuristicMatch = 0, combinedMatch = 0, loss = 0;
  for (const { pair, label } of examples) {
    if (!pair) continue;
    n++;
    const logit = neuralLogit(net, pair);
    const p = sigmoid(logit);
    loss += -(label ? Math.log(Math.max(p, 1e-9)) : Math.log(Math.max(1 - p, 1e-9)));
    if ((logit >= 0) === (label === 1)) neuralMatch++;
    const heuristicDiff = pair.heuristicA - pair.heuristicB;
    if ((heuristicDiff >= 0) === (label === 1)) heuristicMatch++;
    const combined = heuristicDiff +
      2 * NEURAL_INFLUENCE_CAP * Math.tanh(logit);
    if ((combined >= 0) === (label === 1)) combinedMatch++;
  }
  const acc = m => n ? r3(m / n) : null;
  return { votes: n, neuralAccuracy: acc(neuralMatch),
    heuristicAccuracy: acc(heuristicMatch),
    combinedAccuracy: acc(combinedMatch),
    logLoss: n ? r3(loss / n) : null };
}

const exampleOfVote = (vote, weight = 1) => {
  const snap = vote.snapshot || vote;
  const pair = pairFeatures({ initialState: snap.initialState,
    options: snap.options, category: vote.category,
    focalPlayerId: snap.focalPlayerId });
  return pair ? { pair, label: vote.choice === 'A' ? 1 : 0, weight,
    voteId: vote.voteId } : null;
};

// Treina o candidato da absorção com TODOS os votos de treino (sorteada
// fora) e mede nas sorteadas sem treinar nelas. feedbackWeights: Map ou
// objeto voteId -> peso (comentário/retrucada/veredito viram ênfase).
// cofreExamples: opinião DELE dos lances que vão sair do cofre (certo
// ou errado, rótulo dele) — entra na neural ANTES de apagar do cofre,
// pra visão dele ficar na cabeça e não sumir com a entrada. Sem nenhum
// voto, a opinião dele sozinha já treina (ele aprende estudando).
const cloneWeights = w => (w?.W1?.length === NEURAL_HIDDEN &&
  w.W1.every(r => Array.isArray(r) && r.length === NEURAL_INPUT) &&
  w.b1?.length === NEURAL_HIDDEN && w.W2?.length === NEURAL_HIDDEN &&
  Number.isFinite(w.b2))
  ? { W1: w.W1.map(r => [...r]), b1: [...w.b1], W2: [...w.W2], b2: w.b2 }
  : null;

export function buildNeuralCandidate(votes, { feedbackWeights = null,
  cofreExamples = [], seed = NEURAL_VERSION, initialWeights = null,
  trainVoteIds = null } = {}) {
  // trainVoteIds (warm start): só feedback NOVO treina; reler backlog/
  // rerun não retreina o mesmo voto (senão a cabeça deriva sozinha).
  // Sorteada continua só medindo, de qualquer dia.
  const weightOf = vote => {
    const w = feedbackWeights instanceof Map
      ? feedbackWeights.get(vote.voteId) : feedbackWeights?.[vote.voteId];
    return Number.isFinite(w) ? w : 1;
  };
  const training = [], sorteadas = [];
  for (const vote of votes || []) {
    if (vote.testOnly) continue;
    if (vote.measuredOnly) {
      const ex = exampleOfVote(vote);
      if (ex) sorteadas.push(ex);
    } else if (vote.trainingEligible &&
        (!trainVoteIds || trainVoteIds.has(vote.voteId))) {
      const ex = exampleOfVote(vote, weightOf(vote));
      if (ex) training.push(ex);
    }
  }
  const opinioesDele = (cofreExamples || [])
    .filter(e => e?.pair?.a && e?.pair?.b && (e.label === 0 || e.label === 1))
    .map(e => ({ pair: e.pair, label: e.label,
      weight: Number.isFinite(e.weight) ? e.weight : 1,
      source: 'opiniao-dele-cofre', entryId: e.entryId || null }));
  training.push(...opinioesDele);
  const warm = cloneWeights(initialWeights);
  if (training.length < 2) return { version: NEURAL_VERSION, weights: null,
    training: { warmStart: !!warm, votesUsed: training.length - opinioesDele.length,
      cofreOpinionsUsed: opinioesDele.length },
    sorteada: { votes: sorteadas.length },
    reason: 'Menos de 2 exemplos de treino (voto ou opinião dele do ' +
      'cofre); rede ainda não treina e a opinião fica na fila.' };
  // Transcendência cumulativa: parte da cabeça ativa de ontem (warm
  // start), não reseta — opinião do cofre já absorvida fica nos pesos
  // mesmo depois da fila limpar. Sem rede ativa, nasce da semente.
  const net = warm || initNeural(seed);
  const before = evaluateExamples(net, training);
  const sorteadaBefore = evaluateExamples(net, sorteadas);
  // Total de passos limitado: do zero ~600; transcendendo da cabeça de
  // ontem ~300 (passo pequeno do dia: pode ser 0%, 1%, 2%...).
  const epochs = clamp(Math.round((warm ? 300 : 600) / training.length),
    10, warm ? 150 : 300);
  const order = training.map((_, i) => i);
  const rng = seededRng(seed + ':shuffle');
  for (let epoch = 0; epoch < epochs; epoch++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    trainNeuralEpoch(net, order.map(i => training[i]),
      { lr: (warm ? 0.04 : 0.08) * Math.pow(0.99, epoch), l2: 0.001 });
  }
  const after = evaluateExamples(net, training);
  const sorteadaEval = evaluateExamples(net, sorteadas);
  const rounded = { W1: net.W1.map(row => row.map(r6)), b1: net.b1.map(r6),
    W2: net.W2.map(r6), b2: r6(net.b2) };
  return {
    version: NEURAL_VERSION,
    architecture: { kind: 'mlp-pesos-compartilhados-A-B',
      input: NEURAL_INPUT, hidden: NEURAL_HIDDEN,
      params: neuralParamCount(net), features: NEURAL_FEATURES },
    weights: rounded,
    influenceCap: NEURAL_INFLUENCE_CAP,
    training: { warmStart: !!warm, votesUsed: training.length - opinioesDele.length,
      cofreOpinionsUsed: opinioesDele.length,
      examplesUsed: training.length, epochs,
      weightedVotes: r3(training.reduce((s, e) => s + e.weight, 0)),
      heuristicAccuracy: before.heuristicAccuracy,
      neuralAccuracyBefore: before.neuralAccuracy,
      neuralAccuracyAfter: after.neuralAccuracy,
      combinedAccuracyAfter: after.combinedAccuracy,
      logLossBefore: before.logLoss, logLossAfter: after.logLoss,
      note: 'Acerto no próprio treino não prova melhora; quem mede é a sorteada.' },
    sorteada: { votes: sorteadaEval.votes,
      baseHeuristicAccuracy: sorteadaEval.heuristicAccuracy,
      previousCombinedAccuracy: sorteadaBefore.combinedAccuracy,
      transcendenceDeltaPp: (sorteadaEval.combinedAccuracy === null ||
        sorteadaBefore.combinedAccuracy === null) ? null
        : Math.round((sorteadaEval.combinedAccuracy -
            sorteadaBefore.combinedAccuracy) * 1000) / 10,
      candidateCombinedAccuracy: sorteadaEval.combinedAccuracy,
      candidateNeuralAccuracy: sorteadaEval.neuralAccuracy,
      note: 'Sorteada só mede, nunca treinou. Amostra pequena não prova melhora.' },
    note: 'Rede neural treinada nos votos de treino (comentário/retrucada ' +
      'como peso) e na opinião dele dos lances que saíram do cofre ' +
      '(certo ou errado, antes de apagar). Às 04:00 transcende sozinha ' +
      'pra versão ativa, sem aprovação, com teto de ±' +
      NEURAL_INFLUENCE_CAP + ' no score; rollback manual continua.'
  };
}

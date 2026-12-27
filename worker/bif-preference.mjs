/**
 * Isolated preference learner for HBR2 Bifurcacao.
 * It never writes to models/active.json or tactical-knowledge.json.
 */

const LABELS = new Set(["A", "B", "both_good", "both_bad", "equivalent"]);
const MAX_FEATURES = 128;
const MIN_PAIRWISE_VOTES = 10;

function finiteRecord(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value)
    .filter(([key, number]) => /^[a-zA-Z0-9_.-]{1,80}$/.test(key) && Number.isFinite(Number(number)))
    .slice(0, MAX_FEATURES)
    .sort(([a], [b]) => a.localeCompare(b));
  return Object.fromEntries(entries.map(([key, number]) => [key, Math.max(-1e6, Math.min(1e6, Number(number)))]));
}

function sigmoid(value) {
  if (value >= 0) {
    const z = Math.exp(-Math.min(value, 40));
    return 1 / (1 + z);
  }
  const z = Math.exp(Math.max(value, -40));
  return z / (1 + z);
}

function trainingRows(votes) {
  if (!Array.isArray(votes)) throw new TypeError("votes must be an array");
  const rows = [];
  let confirmedTrainingVotes = 0;
  for (const vote of votes) {
    if (!vote || vote.status !== "confirmed" || vote.purpose !== "train") continue;
    if (!LABELS.has(vote.choice)) continue;
    confirmedTrainingVotes++;
    if (vote.choice !== "A" && vote.choice !== "B") continue;
    const delta = finiteRecord(vote.featureDelta);
    if (!delta || !Object.keys(delta).length) continue;
    rows.push({ delta, label: vote.choice === "A" ? 1 : 0 });
  }
  return { rows, confirmedTrainingVotes };
}

/**
 * Creates an unapproved candidate only after 50 confirmed training votes.
 * Non-pairwise labels count toward the 50-vote cadence but are not coerced
 * into A/B labels. The returned object is data only; caller must persist it
 * in the isolated bifurcacao store and require explicit approval separately.
 */
export function buildBifPreferenceCandidate(votes, { date = new Date().toISOString().slice(0, 10), modelId } = {}) {
  const { rows, confirmedTrainingVotes } = trainingRows(votes);
  if (confirmedTrainingVotes < 50) {
    return { ok: false, reason: "training_vote_threshold_not_reached", confirmedTrainingVotes, required: 50 };
  }
  if (rows.length < MIN_PAIRWISE_VOTES) {
    return { ok: false, reason: "insufficient_pairwise_votes", confirmedTrainingVotes, pairwiseVotes: rows.length, requiredPairwiseVotes: MIN_PAIRWISE_VOTES };
  }

  const featureNames = [...new Set(rows.flatMap(row => Object.keys(row.delta)))].sort().slice(0, MAX_FEATURES);
  const means = Object.fromEntries(featureNames.map(name => [name, rows.reduce((sum, row) => sum + (row.delta[name] || 0), 0) / rows.length]));
  const scales = Object.fromEntries(featureNames.map(name => {
    const variance = rows.reduce((sum, row) => sum + ((row.delta[name] || 0) - means[name]) ** 2, 0) / rows.length;
    return [name, Math.max(Math.sqrt(variance), 1e-6)];
  }));
  const weights = Object.fromEntries(featureNames.map(name => [name, 0]));
  let bias = 0;
  const learningRate = 0.08;
  const regularization = 0.01;
  const epochs = 600;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradients = Object.fromEntries(featureNames.map(name => [name, 0]));
    let biasGradient = 0;
    for (const row of rows) {
      let score = bias;
      for (const name of featureNames) score += weights[name] * (((row.delta[name] || 0) - means[name]) / scales[name]);
      const error = sigmoid(score) - row.label;
      biasGradient += error;
      for (const name of featureNames) {
        gradients[name] += error * (((row.delta[name] || 0) - means[name]) / scales[name]);
      }
    }
    const rate = learningRate / rows.length;
    bias -= rate * biasGradient;
    for (const name of featureNames) {
      weights[name] -= rate * (gradients[name] + regularization * weights[name]);
    }
  }

  const id = modelId || "bif-pref-" + date + "-" + confirmedTrainingVotes;
  return {
    ok: true,
    candidate: {
      schemaVersion: 1,
      modelId: id,
      status: "candidate",
      approved: false,
      createdAt: new Date().toISOString(),
      date,
      source: "hbr2-bifurcacao-confirmed-training-votes",
      confirmedTrainingVotes,
      pairwiseVotes: rows.length,
      labels: { A: rows.filter(row => row.label === 1).length, B: rows.filter(row => row.label === 0).length },
      algorithm: "standardized-logistic-regression-batch-gradient-descent",
      parameters: { featureNames, means, scales, weights, bias },
      activation: "requires-explicit-owner-approval"
    }
  };
}

export function predictBifPreference(candidate, featureDelta) {
  const params = candidate?.parameters;
  if (!params || !Array.isArray(params.featureNames) || !params.weights) {
    throw new TypeError("invalid bifurcacao preference candidate");
  }
  const delta = finiteRecord(featureDelta);
  if (!delta) throw new TypeError("featureDelta must be a numeric object");
  let score = Number(params.bias) || 0;
  for (const name of params.featureNames) {
    const scale = Math.max(Number(params.scales[name]) || 0, 1e-6);
    score += (Number(params.weights[name]) || 0) * (((delta[name] || 0) - (Number(params.means[name]) || 0)) / scale);
  }
  return { probabilityA: sigmoid(score), probabilityB: 1 - sigmoid(score), candidateOnly: true };
}

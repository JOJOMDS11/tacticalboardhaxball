// Modelo de preferência do THOR: candidato da absorção vira versão nova
// às 04:00 transcende sozinho e influencia a decisão (preferred) dos próximos
// conjuntos, e rollback volta pra versão anterior sem apagar histórico.
// Pesos pequenos e declarados: viés por tipo de opção (e categoria+tipo)
// aprendido dos votos de treino — sorteada nunca entra aqui.
import { pairFeatures, neuralInfluence } from './neural.mjs';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r3 = v => Math.round(v * 1000) / 1000;

export const NOTA_VALOR = { gol_do_time_com_a_bola: 1, gol_contra: -1,
  posse_controlada_adversario: -0.6, tempo_esgotado: 0 };
export function nota2000(outcomeCounts, repetitions = 100) {
  if (!outcomeCounts) return null;
  let v = 0;
  for (const k in NOTA_VALOR) v += (outcomeCounts[k] || 0) / repetitions * NOTA_VALOR[k];
  return Math.max(0, Math.min(2000, Math.round(1000 + 1000 * v)));
}
// Duas opções abaixo de 1000 = as duas ruins; THOR escolhe a menos ruim.
export function bothBad(item) {
  const sim = item?.simulation;
  if (!sim?.branches?.A?.outcomeCounts || !sim?.branches?.B?.outcomeCounts) return false;
  const reps = sim.repetitions || 100;
  return nota2000(sim.branches.A.outcomeCounts, reps) < 1000 &&
    nota2000(sim.branches.B.outcomeCounts, reps) < 1000;
}
// Horizonte truncado: repetição que bateu no corte (tempo_esgotado) pode
// virar gol contra DEPOIS do corte — isso não foi contado, declarar.
export function truncatedShare(item) {
  const sim = item?.simulation;
  if (!sim?.branches?.A?.outcomeCounts) return null;
  const reps = sim.repetitions || 100;
  const share = b => (sim.branches[b].outcomeCounts.tempo_esgotado || 0) / reps;
  return { A: r3(share('A')), B: r3(share('B')),
    horizonSeconds: sim.horizonSeconds || 8 };
}

// Viés por tipo: + quando humanos escolhem esse tipo contra o outro,
// encolhido por amostra (pouco voto = viés pequeno, teto ±0,35 no score).
export function derivePreferenceWeights(votes) {
  const tally = {};
  const bump = (key, delta) => {
    tally[key] = tally[key] || { chosen: 0, rejected: 0 };
    if (delta > 0) tally[key].chosen++; else tally[key].rejected++;
  };
  let used = 0;
  for (const v of votes || []) {
    if (!v.trainingEligible || v.measuredOnly || v.testOnly) continue;
    const options = v.snapshot?.options || v.options;
    if (!Array.isArray(options) || options.length !== 2) continue;
    const chosen = options.find(o => o.id === v.choice);
    const rejected = options.find(o => o.id !== v.choice);
    if (!chosen?.kind || !rejected?.kind) continue;
    used++;
    bump(chosen.kind, 1); bump(rejected.kind, -1);
    if (v.category) { bump(v.category + ':' + chosen.kind, 1);
      bump(v.category + ':' + rejected.kind, -1); }
  }
  const weights = {};
  for (const [key, t] of Object.entries(tally)) {
    const n = t.chosen + t.rejected;
    weights[key] = r3(clamp((t.chosen - t.rejected) / (n + 4), -1, 1) * 0.35);
  }
  return { weights, votesUsed: used,
    note: 'Viés por tipo de opção dos votos de treino (sorteada fora); teto ±0,35 no score.' };
}

export function preferenceBias(model, category, kind) {
  if (!model?.weights || !kind) return 0;
  return r3((model.weights[kind] || 0) +
    (category ? (model.weights[category + ':' + kind] || 0) : 0));
}

// Aplica a versão ativa na decisão de um item já gerado: score base da
// explicação + viés. Devolve thorPreference novo (ou o mesmo, sem modelo).
export function applyPreferenceModel(item, model) {
  if (!model || !item?.thorPreference) return item;
  const explanation = item.thorPreference.explanation || {};
  const scoreA = explanation.scoreA, scoreB = explanation.scoreB;
  if (!Number.isFinite(scoreA) || !Number.isFinite(scoreB)) return item;
  const biasA = preferenceBias(model, item.category, item.options[0]?.kind);
  const biasB = preferenceBias(model, item.category, item.options[1]?.kind);
  // Rede neural aprovada: influência com teto somada em A e tirada de B.
  const neural = model.neural?.weights
    ? neuralInfluence(model.neural, pairFeatures(item))
    : { logit: 0, influence: 0, probabilityA: 0.5 };
  const adjustedA = r3(scoreA + biasA + neural.influence);
  const adjustedB = r3(scoreB + biasB - neural.influence);
  const preferred = adjustedA >= adjustedB ? 'A' : 'B';
  const flipped = preferred !== item.thorPreference.preferred;
  const version = model.versionLabel || ('v' + model.version);
  const neuralText = neural.influence !== 0
    ? ' A rede neural ' + (model.neural.version || '') + ' da versão ' +
      version + ' leu o lance e empurrou pra ' +
      (neural.influence > 0 ? 'A' : 'B') + ' (influência ' +
      (neural.influence > 0 ? '+' : '') + neural.influence +
      ', teto ±' + (model.neural.influenceCap ?? 0.75) + ').'
    : '';
  const influence = ((biasA !== biasB)
    ? ' A versão ' + version + ' (aprovada pelo João) pesou na decisão: ' +
      'viés A ' + (biasA >= 0 ? '+' : '') + biasA + ' × B ' +
      (biasB >= 0 ? '+' : '') + biasB + '.'
    : '') + neuralText + (flipped
      ? ' Sem a versão aprovada eu escolheria ' +
        item.thorPreference.preferred + '.'
      : '');
  const summary = (explanation.summary || '')
    .replace(/Por isso [AB] foi a melhor opção\./,
      'Por isso ' + preferred + ' foi a melhor opção.') + influence;
  return { ...item, thorPreference: { ...item.thorPreference, preferred,
    modelVersion: version, basePreferred: item.thorPreference.preferred,
    preferenceBias: { A: biasA, B: biasB, flipped },
    neural: model.neural?.weights ? { version: model.neural.version,
      logit: neural.logit, influence: neural.influence,
      probabilityA: neural.probabilityA } : null,
    explanation: { ...explanation, bestOption: preferred, summary,
      adjustedScoreA: adjustedA, adjustedScoreB: adjustedB } } };
}

// Antes × depois nas SORTEADAS (só medem, nunca treinaram): acerto do
// THOR contra voto humano por versão do modelo carimbada no voto.
export function sorteadaBeforeAfter(votes, versions) {
  const measured = (votes || []).filter(v => v.measuredOnly && !v.testOnly);
  const group = list => ({ votes: list.length,
    thorMatch: list.filter(v => v.choice === v.thorPreferred).length,
    accuracy: list.length
      ? r3(list.filter(v => v.choice === v.thorPreferred).length / list.length)
      : null });
  const byVersion = {};
  for (const v of measured) {
    const key = v.modelVersion || 'base';
    byVersion[key] = byVersion[key] || [];
    byVersion[key].push(v);
  }
  const firstApproved = (versions || []).find(v => v.status === 'active' || v.approvedAt);
  const before = measured.filter(v => !v.modelVersion || v.modelVersion === 'base');
  const after = measured.filter(v => v.modelVersion && v.modelVersion !== 'base');
  return { byVersion: Object.fromEntries(
      Object.entries(byVersion).map(([k, list]) => [k, group(list)])),
    before: group(before), after: group(after),
    note: 'Só bifurcação sorteada (nunca treina). Antes = versão base; ' +
      'depois = versão aprovada pelo João. Amostra pequena não prova melhora.' +
      (firstApproved ? '' : ' Nenhuma versão aprovada ainda.') };
}

// Revisão na absorção 04:00: THOR confere comentário/retrucada no lance e devolve
// veredito honesto — tinha razão / não tinha / não confere (não dá pra
// provar no replay, ex. fake shot/OS). Lição guardada é citada depois,
// pós-voto, em lance parecido (mesma categoria/tema).
export const COMMENT_THEMES = [
  [/fake|finta|engano/, 'fake shot/finta', false],
  [/extra|extrapolat|\bos\b|cliente/, 'extrapolation/OS', false],
  [/contra[- ]?ataque/, 'contra-ataque', true],
  [/cobertura|cobrir|linha do gol/, 'cobertura', true],
  [/press[aã]o|pressiona/, 'pressão', true],
  [/parede|tabela/, 'parede/tabela', true],
  [/trave/, 'bola na trave', true],
  [/espaço|livre|marcad/, 'espaço/marcação', true],
  [/passe|passar/, 'passe', true],
  [/chute|chutar|finaliz/, 'chute', true]
];
export function commentThemes(text) {
  const lower = String(text || '').toLowerCase();
  return COMMENT_THEMES.filter(([re]) => re.test(lower))
    .map(([, label, verifiable]) => ({ label, verifiable }));
}
export function reviewComment({ text, choice, thorPreferred, item }) {
  const themes = commentThemes(text);
  const sim = item?.simulation, reps = sim?.repetitions || 100;
  const notaChoice = sim?.branches?.[choice]?.outcomeCounts
    ? nota2000(sim.branches[choice].outcomeCounts, reps) : null;
  const notaThor = sim?.branches?.[thorPreferred]?.outcomeCounts
    ? nota2000(sim.branches[thorPreferred].outcomeCounts, reps) : null;
  const unverifiable = themes.length && themes.every(t => !t.verifiable);
  let verdict, reason;
  if (unverifiable) {
    verdict = 'nao_confere';
    reason = 'Isso (' + themes.map(t => t.label).join(', ') +
      ') o replay não prova; guardo como ensino, não como fato.';
  } else if (notaChoice === null || notaThor === null) {
    verdict = 'nao_confere';
    reason = 'Sem desfechos guardados neste lance pra conferir o comentário.';
  } else if (choice === thorPreferred) {
    verdict = 'tinha_razao';
    reason = 'Concordamos na opção ' + choice + ' (nota ' + notaChoice + '/2000).';
  } else if (notaChoice > notaThor) {
    verdict = 'tinha_razao';
    reason = 'Tua opção ' + choice + ' rendeu nota ' + notaChoice +
      ' contra ' + notaThor + ' da minha nas repetições. Eu errei.';
  } else if (notaThor - notaChoice >= 50) {
    verdict = 'nao_tinha_razao';
    reason = 'Nas repetições minha opção ' + thorPreferred + ' rendeu ' +
      notaThor + ' contra ' + notaChoice + ' da tua. Nesse lance, não confere.';
  } else {
    verdict = 'nao_confere';
    reason = 'Notas perto demais (' + notaChoice + ' × ' + notaThor +
      ') pra dizer quem tinha razão; fica como dúvida ensinada.';
  }
  return { verdict, reason, themes: themes.map(t => t.label),
    notaChoice, notaThor,
    lesson: themes.length
      ? 'Em lance de ' + (item?.category || 'bifurcação').replace('_', ' ') +
        ' falando de ' + themes.map(t => t.label).join(', ') + ': ' + reason
      : reason };
}

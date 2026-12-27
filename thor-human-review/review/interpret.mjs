// Offline, deterministic interpretation of Portuguese comments.
// Evidence must be supplied by the caller from a replay extractor.
const rules = [
  { kind: 'pass_completed', topic: 'passe', mention: /\b(passe|passes|tocou|tocada)\b/,
    positive: /\bpasse\s+(?:foi\s+|saiu\s+)?(?:completo|certo|chegou|encaixou)\b/,
    negative: /\bpasse\s+(?:nao\s+(?:foi\s+)?(?:completo|certo|chegou|encaixou)|incompleto|errado|falhou)\b/ },
  { kind: 'shot_on_target', topic: 'finalização', mention: /\b(chute|chutou|finalizacao|finalizou)\b/,
    positive: /\b(?:chute|finalizacao)\s+(?:foi\s+)?(?:no alvo|na direcao do gol)\b/,
    negative: /\b(?:chute|finalizacao)\s+(?:nao\s+(?:foi\s+)?(?:no alvo|na direcao do gol)|fora do alvo|para fora)\b/ },
  { kind: 'cover_present', topic: 'cobertura', mention: /\b(cobertura|cobriu|cobrir)\b/,
    positive: /\b(?:havia|teve|existia)\s+cobertura\b/,
    negative: /\b(?:nao\s+(?:havia|teve|existia)|sem)\s+cobertura\b/ },
  { kind: 'off_ball_run', topic: 'movimentação sem bola', mention: /\b(?:corrida sem bola|movimento sem bola|movimentacao sem bola)\b/,
    positive: /\b(?:houve|teve|fez)\s+(?:uma?\s+)?(?:corrida|movimento|movimentacao) sem bola\b/,
    negative: /\b(?:nao\s+(?:houve|teve|fez)|sem)\s+(?:uma?\s+)?(?:corrida|movimento|movimentacao) sem bola\b/ },
  { kind: 'goal_scored', topic: 'gol', mention: /\b(gol|marcou)\b/,
    positive: /\b(?:saiu|houve|marcou|fez)\s+(?:um\s+)?gol\b/,
    negative: /\b(?:nao\s+(?:saiu|houve|marcou|fez)|sem)\s+(?:um\s+)?gol\b/ },
  { kind: 'possession_red', topic: 'posse vermelha', mention: /\bposse\b.*\bvermelh[oa]\b/,
    positive: /\bposse\s+(?:era\s+)?(?:do\s+)?(?:time\s+)?vermelh[oa]\b/,
    negative: /\bposse\s+nao\s+(?:era\s+)?(?:do\s+)?(?:time\s+)?vermelh[oa]\b/ },
  { kind: 'possession_blue', topic: 'posse azul', mention: /\bposse\b.*\bazul\b/,
    positive: /\bposse\s+(?:era\s+)?(?:do\s+)?(?:time\s+)?azul\b/,
    negative: /\bposse\s+nao\s+(?:era\s+)?(?:do\s+)?(?:time\s+)?azul\b/ }
];
const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const labels = new Set(['boa', 'mais_ou_menos', 'ruim']);
function requireText(value, field) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Campo obrigatório: ' + field);
  return value;
}
export function interpretReview(review) {
  requireText(review.reviewerId, 'reviewerId');
  if (!labels.has(review.rating)) throw new Error('Nota inválida');
  const text = typeof review.comment === 'string' ? review.comment.trim() : '';
  const clauses = text ? text.split(/[.!?;\n]+|\s+(?:mas|porque|pois|porém)\s+/iu).map(s => s.trim()).filter(Boolean) : [];
  const observations = [];
  for (const quote of clauses) {
    const clause = normalize(quote);
    for (const rule of rules) {
      if (!rule.mention.test(clause)) continue;
      const negative = rule.negative.test(clause);
      const positive = rule.positive.test(negative ? clause.replace(rule.negative, '') : clause);
      // Ambiguous clauses remain unclassified.
      const value = negative === positive ? null : positive;
      const hypothesis = /\b(?:talvez|acho|parece|parecia|poderia|poderiam|se tivesse|se houvesse)\b/.test(clause);
      const negatedPraise = /\bnao\s+(?:(?:foi|era|pareceu)\s+)?(?:bom|boa|otimo|otima|correto|correta|eficiente)\b/;
      const unfavorable = /\b(?:ruim|ruins|pessimo|falhou|errado|lento|tarde)\b/.test(clause) || negatedPraise.test(clause);
      const favorable = /\b(?:bom|boa|otimo|otima|correto|correta|eficiente)\b/.test(clause) && !negatedPraise.test(clause);
      const opinion = unfavorable === favorable ? 'unspecified' : unfavorable ? 'negative' : 'positive';
      observations.push({ topic: rule.topic, kind: rule.kind, quote,
        claimType: hypothesis ? 'hipótese' : value !== null ? 'afirmação factual' : 'opinião ou indeterminado',
        factualClaim: hypothesis ? null : value, opinion });
    }
  }
  const statedReasons = [...text.matchAll(/\b(?:porque|pois|já que)\s+([^.!?;]+)/giu)].map(m => m[1].trim());
  return { reviewerId: review.reviewerId, revision: review.revision ?? null, statedReasons,
    rating: review.rating, comment: text, clauses, observations,
    references: review.references || {},
    needsClarification: Boolean(text && !observations.length),
    limitation: 'Extração por padrões locais; argumentos implícitos ou ambíguos podem exigir esclarecimento.' };
}
export function analyzePlay({ missionId, playId, decision, evidence = [], reviews = [] }) {
  requireText(missionId, 'missionId'); requireText(playId, 'playId');
  if (new Set(reviews.map(r => r.reviewerId)).size !== reviews.length)
    throw new Error('Use apenas a revisão mais recente de cada avaliador.');
  const validKinds = new Set(rules.map(r => r.kind));
  const facts = evidence.filter(e => e && validKinds.has(e.kind) && typeof e.value === 'boolean' &&
    typeof e.id === 'string' && e.id && e.source === 'replay' && e.missionId === missionId &&
    e.playId === playId && ((Number.isFinite(e.frame) && e.frame >= 0) ||
      (Number.isInteger(e.sampleIndex) && e.sampleIndex >= 0)));
  const interpreted = reviews.map(interpretReview);
  const analyses = interpreted.map(review => ({
    ...review,
    assessment: review.observations.map(observation => {
      const reference = review.references[observation.kind];
      const matching = facts.filter(f => f.kind === observation.kind && (!reference || f.id === reference));
      const values = new Set(matching.map(f => f.value));
      const conclusion = observation.factualClaim === null ? 'opinião ou afirmação não verificável' :
        !matching.length ? 'dados insuficientes' : values.size > 1 ? 'evidências divergentes' :
        matching[0].value === observation.factualClaim ? 'concorda com a evidência' : 'discorda da evidência';
      return { ...observation, conclusion, evidenceIds: matching.map(f => f.id),
        association: reference ? 'referência fornecida' : 'associação por tema, sujeita a confirmação' };
    })
  }));
  const comparisons = [];
  for (let i = 0; i < interpreted.length; i++) for (let j = i + 1; j < interpreted.length; j++) {
    for (const a of interpreted[i].observations) for (const b of interpreted[j].observations) {
      if (a.kind !== b.kind) continue;
      const factual = a.factualClaim !== null && b.factualClaim !== null;
      const sameReference = interpreted[i].references[a.kind] &&
        interpreted[i].references[a.kind] === interpreted[j].references[b.kind];
      comparisons.push({ reviewers: [interpreted[i].reviewerId, interpreted[j].reviewerId], topic: a.topic,
        result: factual ? (a.factualClaim === b.factualClaim ? 'afirmações semelhantes' :
          sameReference ? 'contradição factual' : 'possível contradição; conferir o evento') :
          a.opinion !== 'unspecified' && b.opinion !== 'unspecified' ?
            (a.opinion === b.opinion ? 'opiniões semelhantes' : 'opiniões divergentes') : 'comparação inconclusiva' });
    }
  }
  const pairs = [];
  for (let i = 0; i < interpreted.length; i++) for (let j = i + 1; j < interpreted.length; j++)
    pairs.push(interpreted[i].rating === interpreted[j].rating);
  const expectation = decision?.expectedEvidence;
  const expectedFacts = expectation && typeof expectation.kind === 'string' &&
    typeof expectation.value === 'boolean' ? facts.filter(f => f.kind === expectation.kind &&
      (!expectation.eventId || f.id === expectation.eventId)) : [];
  const distinct = new Set(expectedFacts.map(f => f.value));
  const decisionAssessment = !expectedFacts.length || distinct.size !== 1 ? 'dados insuficientes' :
    expectedFacts[0].value === expectation.value ? 'resultado compatível com a expectativa registrada' :
      'resultado divergente da expectativa registrada';
  return { missionId, playId, decision: decision ?? null, observedEvidence: facts,
    ratingAgreement: { pairs: pairs.length, agreeing: pairs.filter(Boolean).length,
      percent: pairs.length ? 100 * pairs.filter(Boolean).length / pairs.length : null },
    otherEvidenceExcluded: evidence.length - facts.length, reviewers: analyses, comparisons,
    thorAnalysis: {
      method: 'regras determinísticas sobre evidências fornecidas; sem inferência neural',
      observations: facts.map(f => ({ kind: f.kind, value: f.value, evidenceId: f.id,
        frame: f.frame ?? null, sampleIndex: f.sampleIndex ?? null })),
      decisionAssessment, decisionEvidenceIds: expectedFacts.map(f => f.id),
      conclusion: facts.length ? 'Há observações de replay para confronto. A qualidade tática exige contexto adicional.' :
        'Dados insuficientes para concluir sobre a decisão.',
      futureStudy: analyses.flatMap(r => r.assessment.filter(a => a.conclusion === 'discorda da evidência' ||
        a.conclusion === 'dados insuficientes').map(a => ({ reviewerId: r.reviewerId, topic: a.topic, reason: a.conclusion })))
    }, trainingAuthorized: false };
}

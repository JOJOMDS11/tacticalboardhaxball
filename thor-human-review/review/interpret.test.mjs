import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { analyzePlay, interpretReview } from './interpret.mjs';
import { appendReview, readHistory } from './review-journal.mjs';
import { renderPlayReport } from './report.mjs';
import { saveAnalysis } from './analysis-journal.mjs';

const base = { missionId: 'm1', playId: 'p1' };
const fact = (kind, value, id = 'e1') => ({ ...base, kind, value, id, frame: 30, source: 'replay' });
const review = (reviewerId, comment, rating = 'boa', references = {}) => ({ reviewerId, comment, rating, references });

test('interpreta afirmação e justificativa em português', () => {
  const result = interpretReview(review('a', 'Passe foi completo porque havia cobertura.'));
  assert.equal(result.observations[0].factualClaim, true);
  assert.equal(result.observations[1].kind, 'cover_present');
  assert.equal(result.comment, 'Passe foi completo porque havia cobertura.');
});
test('negação explícita não vira afirmação positiva', () => {
  const r = interpretReview(review('a', 'Não havia cobertura. Chute não foi no alvo. Passe não foi completo.'));
  assert.deepEqual(r.observations.map(o => o.factualClaim), [false, false, false]);
});
test('hipótese não é tratada como fato observado', () => {
  const r = interpretReview(review('a', 'Talvez o passe foi completo.'));
  assert.equal(r.observations[0].claimType, 'hipótese');
  assert.equal(r.observations[0].factualClaim, null);
});
test('confronta opiniões com o evento referenciado', () => {
  const a = analyzePlay({ ...base, evidence: [fact('pass_completed', true)], reviews: [
    review('a', 'Passe foi completo', 'boa', { pass_completed: 'e1' }),
    review('b', 'Passe não foi completo', 'ruim', { pass_completed: 'e1' })
  ] });
  assert.equal(a.reviewers[0].assessment[0].conclusion, 'concorda com a evidência');
  assert.equal(a.reviewers[1].assessment[0].conclusion, 'discorda da evidência');
  assert.equal(a.comparisons[0].result, 'contradição factual');
  assert.equal(a.ratingAgreement.percent, 0);
  assert.equal(a.trainingAuthorized, false);
});
test('simulação e outra jogada não comprovam fatos', () => {
  const a = analyzePlay({ ...base, evidence: [
    { ...fact('pass_completed', true), source: 'simulation' },
    { ...fact('pass_completed', true), playId: 'p2' }
  ], reviews: [review('a', 'Passe foi completo')] });
  assert.equal(a.observedEvidence.length, 0);
  assert.equal(a.reviewers[0].assessment[0].conclusion, 'dados insuficientes');
});
test('evidências contraditórias e comentários vagos ficam inconclusivos', () => {
  const a = analyzePlay({ ...base, evidence: [fact('pass_completed', true), fact('pass_completed', false, 'e2')],
    reviews: [review('a', 'Passe foi completo'), review('b', 'Não entendi', 'neutral'.replace('neutral', 'mais_ou_menos'))] });
  assert.equal(a.reviewers[0].assessment[0].conclusion, 'evidências divergentes');
  assert.equal(a.reviewers[1].needsClarification, true);
});
test('expectativa registrada é comparada sem inventar intenção', () => {
  const a = analyzePlay({ ...base, evidence: [fact('shot_on_target', false)],
    decision: { action: 'chute', expectedEvidence: { kind: 'shot_on_target', value: true, eventId: 'e1' } } });
  assert.match(a.thorAnalysis.decisionAssessment, /divergente/);
  assert.equal(analyzePlay({ ...base }).thorAnalysis.decisionAssessment, 'dados insuficientes');
});
test('relatório distingue comentário, evidência e estudo futuro', () => {
  const { markdown } = renderPlayReport({ ...base, evidence: [fact('goal_scored', false)],
    reviews: [review('a', 'Saiu gol', 'boa')] });
  assert.match(markdown, /discorda da evidência/);
  assert.match(markdown, /Estudos futuros/);
  assert.match(markdown, /Nenhum treinamento/);
});
test('histórico mantém revisões e separa avaliadores', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'thor-review-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await appendReview(root, { ...base, ...review('a', 'Passe foi completo') });
  await appendReview(root, { ...base, ...review('b', 'Sem cobertura', 'ruim') });
  await assert.rejects(appendReview(root, { ...base, ...review('a', 'duplicado') }), /desatualizada/);
  await appendReview(root, { ...base, ...review('a', 'Passe não foi completo', 'ruim'), expectedRevision: 1 });
  assert.equal((await readHistory(root, 'm1', 'p1', 'a')).length, 2);
  assert.equal((await readHistory(root, 'm1', 'p1', 'b')).length, 1);
});
test('não compara duas revisões da mesma pessoa como avaliadores distintos', () => {
  assert.throws(() => analyzePlay({ ...base, reviews: [review('a', ''), review('a', '')] }), /revisão/);
});
test('interpretações são salvas como versões independentes', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'thor-analysis-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const input = { ...base, evidence: [fact('pass_completed', true)],
    reviews: [{ ...review('a', 'Passe foi completo'), revision: 1 }] };
  const first = await saveAnalysis(root, input);
  const second = await saveAnalysis(root, { ...input,
    reviews: [{ ...review('a', 'Passe não foi completo', 'ruim'), revision: 2 }] });
  assert.notEqual(first.id, second.id);
  const groups = await fs.readdir(path.join(root, 'analyses'));
  assert.equal((await fs.readdir(path.join(root, 'analyses', groups[0]))).length, 2);
  assert.equal(first.analysis.reviewers[0].revision, 1);
});

test('resolve fulano por função GK/VL/PV + time; sem função pede esclarecimento', () => {
  const players = [
    { playerKey: 'k-gk-r', team: 'red', role: 'GK', label: 'GK vermelho' },
    { playerKey: 'k-vl-r', team: 'red', role: 'VL', label: 'VL vermelho' },
    { playerKey: 'k-pv-r', team: 'red', role: 'PV', label: 'PV vermelho' },
    { playerKey: 'k-gk-b', team: 'blue', role: 'GK', label: 'GK azul' },
    { playerKey: 'k-vl-b', team: 'blue', role: 'VL', label: 'VL azul' },
    { playerKey: 'k-pv-b', team: 'blue', role: 'PV', label: 'PV azul' }
  ];
  const r = interpretReview({ reviewerId: 'a', rating: 'ruim', players,
    comment: 'A movimentação do VL azul tá estranha e o GK vermelho saiu mal.' });
  const vl = r.mentions.find(m => m.role === 'VL');
  assert.equal(vl.status, 'resolved');
  assert.equal(vl.playerKey, 'k-vl-b');
  assert.equal(vl.label, 'VL azul');
  assert.equal(r.mentions.find(m => m.role === 'GK').playerKey, 'k-gk-r');
  assert.ok(r.observations.some(o => o.topic === 'movimentação' && o.opinion === 'negative'));
  const vague = interpretReview({ reviewerId: 'a', rating: 'ruim', players,
    comment: 'A movimentação do fulano tá estranha.' });
  assert.equal(vague.mentions[0].status, 'unknown');
  assert.equal(vague.needsClarification, true);
  const ambiguous = interpretReview({ reviewerId: 'a', rating: 'ruim', players,
    comment: 'O goleiro saiu mal.' });
  assert.equal(ambiguous.mentions[0].status, 'unknown'); // dois GKs, sem time
});

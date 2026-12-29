import fs from 'node:fs';
import assert from 'node:assert';
import { buildDailyCandidateHtml, HBR2_MODEL_SCHEMA } from '../worker/hbr2-model-cycle.mjs';

const cand = {
  schema: HBR2_MODEL_SCHEMA, status: 'candidate', date: '2026-12-29',
  modelId: 'test-1715', comparedTo: null, approvalEligible: false,
  generatorKnowledge: { motifs: {} }
};
for (const p of ['templates/desafio-base.html', 'public/desafio-v13.html']) {
  const tpl = fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
  const html = buildDailyCandidateHtml(tpl, cand, 16);
  assert.ok(html.includes("kickOrder.t==='passe'"), p + ': passe espera movimento, chute executa');
  assert.ok(html.includes('HBR2_DAILY_CANDIDATE'), p + ': meta candidata');
}
console.log('RESUMO: test-1715 OK template ordem movimento antes chute aceita linha atual passe/chute + lab gera');

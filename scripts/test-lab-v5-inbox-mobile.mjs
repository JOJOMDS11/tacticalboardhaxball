import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const worker = await fs.readFile(new URL('../worker/hbr2-model-cycle.mjs', import.meta.url), 'utf8');
assert.ok(worker.includes("incompleto-' + stamp"), 'arquiva pasta incompleta');
assert.ok(!worker.includes('não vou sobrescrever o histórico'), 'sem desistir na pasta incompleta');
assert.ok(worker.includes("candidate.date >= '2026-12-29' ? 5"), 'v5 padrao');
for (const page of ['hbr2-avaliacao','hbr2-bifurcacao','hbr2-cofre','hbr2-thor-desafios','hbr2-modelos']) {
  const html = await fs.readFile(new URL('../public/' + page + '.html', import.meta.url), 'utf8');
  assert.ok(html.includes('#thorInboxModal{z-index:1200'), page + ' modal acima header950');
  assert.ok(html.includes('max-width:calc(100vw - 20px)'), page + ' sem overflow lateral');
  assert.ok(html.includes('.thor-msg-nav{flex-wrap:nowrap;overflow-x:auto'), page + ' chips linha horizontal');
  assert.ok(html.includes('100dvh'), page + ' altura segura celular');
}
console.log('RESUMO: lab v5 pasta incompleta arquiva e gera + inbox acima header sem overflow mobile OK');

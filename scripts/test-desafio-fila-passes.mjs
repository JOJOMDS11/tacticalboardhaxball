// Prova da fila de ações do Desafio JOJO: passe -> tabela -> passe -> chute
// no MESMO lance (orçamento de 3 passes), sem o chute apagar o 2º passe.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { simulateBazingaOrder, validateThorStageBudgets, chainOfOrder } from '../worker/hbr2-challenge-engine.mjs';

const A = [[-260, 0], [-60, -110], [80, -120]];
const D = [[505, 0], [380, -160], [380, 170]];
function run(jitter, rnd) {
  const a = A.map(([x, y]) => ({ x: x + (rnd() - .5) * jitter, y: y + (rnd() - .5) * jitter, vx: 0, vy: 0 }));
  const d = D.map(([x, y], i) => ({ x: x + (i ? (rnd() - .5) * jitter * 1.5 : 0), y: y + (i ? (rnd() - .5) * jitter * 1.5 : 0), vx: 0, vy: 0 }));
  const s = { a, d, b: { x: a[0].x + 21, y: a[0].y, vx: 0, vy: 0 }, own: 0, ang: 0 };
  const o = { mv: [null, null, null], c: null, to: 1,
    k: { i: 0, t: 'passe', x: a[1].x, y: a[1].y, h: 0 },
    seq: [{ i: 1, t: 'passe', to: 0, x: a[0].x, y: a[0].y },
          { i: 0, t: 'passe', to: 2, x: a[2].x, y: a[2].y },
          { i: 2, t: 'chute', x: 550, y: 40 }] };
  o.f = o.seq[0];
  return { result: simulateBazingaOrder(s, o), order: o };
}

// Cenário base determinístico: os 3 passes completam e o chute sai no mesmo lance.
const base = run(0, () => .5);
assert.equal(base.result.ev.pass, 3, '3 passes completos no mesmo lance');
assert.deepEqual(base.result.ev.kicks.map(k => k.kind), ['passe', 'passe', 'passe', 'chute']);
assert.deepEqual(base.result.ev.kicks.map(k => k.player), [0, 1, 0, 2]);
assert.equal(chainOfOrder(base.order).filter(a => a.t === 'passe').length, 3);
assert.equal(validateThorStageBudgets([base.order],
  [{ stage: 1, movementLimit: 5, passLimit: 3, decidedBy: 'THOR' }]), true,
  'orçamento de 3 passes aceita a fila passe+tabela+passe+chute');

// 100 simulações com variação de posição (jitter ±20 nos vermelhos, ±30 nos azuis de linha).
let rng = 987654321;
const rnd = () => { rng = (rng * 1103515245 + 12345) % 2147483648; return rng / 2147483648; };
let seqOk = 0, passes3 = 0, chute = 0, gol = 0;
for (let n = 0; n < 100; n++) {
  const { result } = run(40, rnd);
  if (result.ev.pass >= 3) passes3++;
  if (result.ev.kicks.some(k => k.kind === 'chute')) chute++;
  if (result.ev.pass >= 3 && result.ev.kicks.at(-1)?.kind === 'chute') seqOk++;
  if (result.ev.end === 'gol') gol++;
}
console.log(`100 simulações passe->tabela->passe->chute: sequência completa ${seqOk}% · 3 passes ${passes3}% · chute executado ${chute}% · gol ${gol}%`);
assert.ok(seqOk >= 50, 'sequência completa em pelo menos metade das 100 simulações');

// UI: fila ligada nos botões e cópias sincronizadas byte a byte.
const html = readFileSync(new URL('../desafio-v24.html', import.meta.url), 'utf8');
for (const needle of ['chainOf(o)', 'appendAction(o,{i,t:\'chute\'', 'plannedPasses(o)>=passMax()',
  'simulatePassChain', 'PASSE de novo ou CHUTE', 'completedPasses<plannedPasses(order)'])
  assert.ok(html.includes(needle), 'UI sem: ' + needle);
assert.ok(!html.includes("o.f={i,t:'chute'"), 'chute não pode sobrescrever o 2º passe');
for (const copy of ['../public/desafio-v13.html', '../robo-replays/desafio-v13.html'])
  assert.equal(readFileSync(new URL(copy, import.meta.url), 'utf8'), html, copy + ' dessincronizado');
console.log('test-desafio-fila-passes OK');

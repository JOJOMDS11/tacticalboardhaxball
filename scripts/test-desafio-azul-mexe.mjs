// Prova: time azul do Desafio JOJO se move e reage durante o lance inteiro,
// inclusive ANTES do primeiro passe/chute sair (carregada, espera, corridas).
// Extrai o motor inline do desafio-v24.html e roda 100 simulações variadas.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../desafio-v24.html', import.meta.url), 'utf8');
const start = html.indexOf('<script>\nconst S=');
const end = html.indexOf('\n//UI');
assert.ok(start >= 0 && end > start, 'motor inline não encontrado');
const code = html.slice(start + '<script>\n'.length, end) + '\n;globalThis.__sim=sim;';
const ctx = vm.createContext({ window: {}, console, Math, JSON, Date });
vm.runInContext(code, ctx);
const sim = ctx.__sim;
assert.equal(typeof sim, 'function');

let rng = 20261228;
const rnd = () => { rng = (rng * 1103515245 + 12345) % 2147483648; return rng / 2147483648; };
const jit = (v, amt) => v + (rnd() - .5) * amt;
const P = (x, y) => ({ x, y, vx: 0, vy: 0 });
const order = () => ({ c: null, mv: [null, null, null], k: null, f: null, seq: [], to: null });

const disp = (frames, i) => {
  if (!frames.length) return 0;
  const [x0, y0] = frames[0].d[i];
  return Math.max(...frames.map(f => Math.hypot(f.d[i][0] - x0, f.d[i][1] - y0)));
};

let antesDoChute = [0, 0, 0], total = [0, 0, 0], reagiu = 0, comTempo = 0, passes = 0, chutes = 0;
for (let n = 0; n < 100; n++) {
  const carrier = { x: jit(-40, 160), y: jit(0, 160) };
  const mate = { x: jit(120, 120), y: jit(carrier.y > 0 ? -110 : 110, 80) };
  const third = { x: jit(-160, 120), y: jit(-carrier.y, 120) };
  const s = {
    a: [P(carrier.x, carrier.y), P(mate.x, mate.y), P(third.x, third.y)],
    d: [P(505, jit(0, 40)), P(jit(230, 120), jit(carrier.y, 120)), P(jit(300, 120), jit(-carrier.y, 120))],
    b: P(carrier.x + 21, carrier.y), own: 0, ang: 0
  };
  const o = order();
  const tipo = n % 4;
  if (tipo === 0) { // só carregada/corrida, sem chute: azul tem que acompanhar
    o.mv[0] = { x: carrier.x + 220, y: jit(0, 120) };
    o.mv[1] = { x: mate.x + 120, y: mate.y };
  } else if (tipo === 1) { // passe com espera: azul mexe durante a espera
    o.mv[1] = { x: mate.x + 90, y: mate.y };
    o.k = { i: 0, t: 'passe', x: mate.x + 90, y: mate.y, h: 72, manualTarget: true };
    o.to = 1;
  } else if (tipo === 2) { // passe direto
    o.k = { i: 0, t: 'passe', x: mate.x, y: mate.y, h: 0 };
    o.to = 1;
    o.seq = [{ i: 1, t: 'chute', x: 550, y: jit(0, 80) }];
    o.f = o.seq[0];
  } else { // carregada + chute
    o.mv[0] = { x: carrier.x + 180, y: jit(0, 100) };
    o.k = { i: 0, t: 'chute', x: 550, y: jit(0, 80) };
    o.junto = true;
  }
  const r = sim(JSON.parse(JSON.stringify(s)), o, true);
  const preKick = r.F.filter(f => f.kn === 0);
  let algum = false;
  for (let i = 0; i < 3; i++) {
    const pre = disp(preKick, i), tot = disp(r.F, i);
    antesDoChute[i] += pre; total[i] += tot;
    if (pre > 15) algum = true;
  }
  if (preKick.length >= 20) { comTempo++; if (algum) reagiu++; }
  passes += r.ev.pass;
  chutes += r.ev.kicks.filter(k => k.kind === 'chute').length;
}
const media = a => a.map(v => Math.round(v / 100));
console.log(`100 simulações variadas (carregada/espera/passe/chute): azul reagiu antes do 1º chute em ${reagiu}/${comTempo} lances com tempo de reação (passe direto sai em poucos frames)`);
console.log(`deslocamento médio antes do 1º chute: GK ${media(antesDoChute)[0]} · BLUE2 ${media(antesDoChute)[1]} · BLUE3 ${media(antesDoChute)[2]} (unidades do campo)`);
console.log(`deslocamento médio total: GK ${media(total)[0]} · BLUE2 ${media(total)[1]} · BLUE3 ${media(total)[2]} · passes completos ${passes} · chutes ${chutes}`);
assert.ok(comTempo >= 60 && reagiu / comTempo >= .95, `azul só reagiu antes do chute em ${reagiu}/${comTempo} simulações`);
assert.ok(media(antesDoChute)[1] > 25 && media(antesDoChute)[2] > 15, 'azuis de linha quase não andam antes do chute');
assert.ok(media(total)[0] > 10, 'goleiro azul quase não anda');

// Jogadas de teste criadas pro jojos conferir o azul antes de valer.
{
  const tpStart = html.indexOf('const TEST_PLAYS=');
  const tpEnd = html.indexOf('function loadTestPlay');
  assert.ok(tpStart >= 0 && tpEnd > tpStart, 'TEST_PLAYS não encontrado');
  const tpCtx = vm.createContext({ console, Math, JSON,
    empty: () => ({ c: null, mv: [null, null, null], k: null, f: null, seq: [], to: null }) });
  vm.runInContext(html.slice(tpStart, tpEnd) + ';globalThis.__plays=TEST_PLAYS;', tpCtx);
  assert.equal(tpCtx.__plays.length, 3);
  for (const [idx, play] of tpCtx.__plays.entries()) {
    const r = sim(JSON.parse(JSON.stringify(play.s)), play.order(), true);
    const d = [0, 1, 2].map(i => disp(r.F, i));
    console.log(`jogada de teste ${idx + 1} (${play.name}): azul desloca GK ${Math.round(d[0])} · BLUE2 ${Math.round(d[1])} · BLUE3 ${Math.round(d[2])} · fim ${r.ev.end}`);
    assert.ok((d[1] > 30 && d[2] > 15) || r.ev.end === 'perdeu', 'azul de linha parado na jogada de teste ' + (idx + 1));
  }
  assert.ok(html.includes("jogadaTeste") && html.includes('simulateBlueMovement'),
    'hook/link das jogadas de teste ausente');
}

// Cópias sincronizadas byte a byte.
for (const copy of ['../public/desafio-v13.html', '../robo-replays/desafio-v13.html'])
  assert.equal(readFileSync(new URL(copy, import.meta.url), 'utf8'), html, copy + ' dessincronizado');
console.log('test-desafio-azul-mexe OK');

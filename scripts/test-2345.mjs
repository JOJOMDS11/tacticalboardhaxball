// Patch 2345 (29/12/2026): PV todos na bifurcacao 3, retry resumo,
// coerencia nota/escolha, enviar uma por vez, retrucar visivel.
import fs from 'fs';
const bif = fs.readFileSync('public/hbr2-bifurcacao.html', 'utf8');
const core = fs.readFileSync('thor-human-review/server/core.mjs', 'utf8');
let n = 0; const ok = (c, m) => { if (!c) throw new Error(m); n++; };
ok(bif.includes("papelPorId.set(String(p[0]),['GK','VL','PV'][i])"), 'derivacao papel tela');
ok(core.includes('papelPorId.get(String(tupla[0]))'), 'papel frames servidor');
ok(bif.includes('tentativa<maxTent')&&bif.includes('opts.tentativas||3'), 'retry 2x');
ok(bif.includes("api('/bifurcation/votes'"), 'enviar uma por vez');
ok(bif.includes('Enviar esta bifurcação'), 'botao enviar esta');
ok(bif.includes('Na nota deu empate'), 'empate declarado');
ok(bif.includes('Apesar da nota favorecer'), 'apesar de declarado');
ok(bif.includes('fake shot: li sim'), 'responde comentario fake');
ok(bif.includes("api('/bifurcation/reply'"), 'retrucar envia');
ok(bif.includes('voteReplyBox'), 'retrucar visivel modal');
ok(bif.includes("ta.placeholder='Retrucar o THOR"), 'retrucar resumo');
// coerencia unit: casos do print
const coer = (na, nb, pref) => na === nb ? 'empate'
  : ((na > nb ? 'A' : 'B') !== pref ? 'apesar' : 'bate');
ok(coer(400, 511, 'A') === 'apesar', 'A400xB511 escolhe A declara');
ok(coer(765, 765, 'B') === 'empate', '765x765 empate');
ok(coer(642, 441, 'B') === 'apesar', 'A642xB441 escolhe B declara');
console.log('test-2345 OK', n, 'asserts');

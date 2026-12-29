import fs from 'node:fs';
import assert from 'node:assert';
import { novoAcumulador, processarPartida, finalizar } from './coletar-fundamentos.mjs';
const modelos = fs.readFileSync(new URL('../public/hbr2-modelos.html', import.meta.url), 'utf8');
for (const t of ['dominioTexto','base atual','decisionAccuracySub','executionAccuracySub',
  'minha percepção: ','passes:"Minha percepção','finishing:"Minha percepção',
  'goalkeeper:"Minha percepção','movement:"Minha percepção','Sem dados ainda: precisa de voto'])
  assert(modelos.includes(t), 'faltou ' + t);
const core = fs.readFileSync(new URL('../thor-human-review/server/core.mjs', import.meta.url), 'utf8');
for (const t of ['dominiosReais: b.dominiosReais','percentuais: b.percentuais','explicacoes: b.explicacoes','qualidadeDecisaoConcordou'])
  assert(core.includes(t), 'core faltou ' + t);
// fixture: 60 amostras, GK/VL/PV dos dois times, bola andando
const samples = Array.from({length:60},(_,i)=>({ ball:{x:-200+i*5,y:Math.sin(i/6)*60,vx:5,vy:1},
  players:[{x:-500,y:0,team:1,id:'a'},{x:-200,y:40,team:1,id:'b'},{x:100,y:-30,team:1,id:'c'},
           {x:500,y:10,team:2,id:'d'},{x:200,y:-40,team:2,id:'e'},{x:-100,y:30,team:2,id:'f'}] }));
const acc = novoAcumulador(); processarPartida(acc, { sourceReplayId:'fix1', stateSamples:samples });
const out = finalizar(acc);
assert.equal(Object.keys(out.dominiosReais).length, 9);
for (const [k,d] of Object.entries(out.dominiosReais)) {
  assert(d.count <= d.total, k + ' numerador>denominador');
  assert(d.pct === null || (d.pct >= 0 && d.pct <= 100), k + ' pct fora');
}
for (const [k,n] of Object.entries(out.counts)) assert(n <= (out.denominators[k] || n), k);
console.log('RESUMO: modelos textos dominios9 metricas percepcao7abas + dominios episodio numerador<=denominador OK');
// Nav única: sem link estático secundário, 1 script nav-unica por página
for (const nome of ['hbr2-avaliacao.html','hbr2-bifurcacao.html','hbr2-cofre.html','hbr2-modelos.html','hbr2-thor-desafios.html']) {
  const html = fs.readFileSync(new URL('../public/' + nome, import.meta.url), 'utf8');
  assert.equal((html.match(/<a\b[^>]*href="\/hbr2-(?:avaliacao|bifurcacao|cofre)\.html"/g) || []).length, 0, nome + ' link secundario');
  assert.equal((html.match(/nav-unica-20261229/g) || []).length, 1, nome + ' nav-unica != 1');
  assert.equal((html.match(/__thorBigNavInit/g) || []).length, 0, nome + ' nav velha');
  for (const destino of ['/hbr2-avaliacao.html','/hbr2-bifurcacao.html','/hbr2-cofre.html'])
    assert(html.includes("['" + destino + "'"), nome + ' sem destino ' + destino);
}
console.log('RESUMO: nav unica 5 paginas sem secundaria duplicada OK');

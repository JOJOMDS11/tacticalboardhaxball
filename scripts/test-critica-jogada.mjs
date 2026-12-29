import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { criticaThorLance } from
  '../thor-human-review/server/critica-jogada.mjs';
const F = (a, d, b) => ({ a, d, b, own: 1 });
const jogada = alt => ({ alternativaThor: alt
  ? { lances: [{ passo: 1, resumo: alt }] } : null });

// 1) Passe pro GK sem pressão, recuando: refuta com motivo da cena.
let c = criticaThorLance(jogada('VL passa → PV'),
  { passo: 1, resumo: 'VL passa → GK', fim: null, frames: [
    F([[-500,0],[-100,0],[100,80]], [[500,0],[200,-60],[250,90]], [-100,0]),
    F([[-500,0],[-90,10],[120,90]], [[500,0],[210,-50],[260,95]], [-480,0])] });
assert.equal(c.postura, 'refuta', c.texto);
assert.match(c.texto, /passe pro GK não faz sentido/);
assert.match(c.texto, /minha alternativa/);
console.log('1) ' + c.texto);

// 2) Movimentação parada: não entendi a movimentação.
c = criticaThorLance(jogada(null),
  { passo: 1, resumo: 'VL passa → PV', fim: null, frames: [
    F([[-500,0],[0,0],[150,0]], [[500,0],[300,-100],[320,100]], [0,0]),
    F([[-500,0],[5,0],[155,0]], [[500,0],[295,-95],[315,95]], [150,0])] });
assert.match(c.texto, /não entendi a movimentação/);
console.log('2) ' + c.texto);

// 3) Azul irreal (salto entre amostras).
c = criticaThorLance(jogada(null),
  { passo: 1, resumo: 'PV chuta', fim: 'gol', frames: [
    F([[-500,0],[0,0],[300,0]], [[500,0],[350,0],[380,80]], [300,0]),
    F([[-500,0],[10,0],[310,0]], [[500,0],[200,0],[380,80]], [540,0])] });
assert.match(c.texto, /movimentação do azul não faz sentido/);
console.log('3) ' + c.texto);

// 4) Lance bom: passe com espaço + corrida: compra, sem refutar à toa.
c = criticaThorLance(jogada(null),
  { passo: 1, resumo: 'PV corre · VL passa → PV', fim: null, frames: [
    F([[-500,0],[0,0],[100,60]], [[500,0],[260,-120],[300,140]], [0,0]),
    F([[-500,0],[20,0],[230,40]], [[500,0],[270,-110],[310,130]], [230,40])] });
assert.equal(c.postura, 'compra', c.texto);
console.log('4) ' + c.texto);

// Core liga a crítica antes das caixinhas e responde sem quadradinho.
const core = readFileSync('thor-human-review/server/core.mjs', 'utf8');
for (const t of ['criticaThorLance', 'refuta o LANCE desenhado',
  'Sem caixinha também responde', 'não apaga minha crítica acima'])
  assert(core.includes(t), 'core sem ' + t);
const modelos = readFileSync('public/hbr2-modelos.html', 'utf8');
assert(modelos.includes('THOR, critica esse lance'), 'modelos sem botão');
console.log('RESUMO: critica-jogada OK refuta passe-GK/movimentacao/azul-irreal, compra lance bom, realtime sem caixinha');

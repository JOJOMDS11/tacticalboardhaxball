// Fixture: partida sintética com passe, tabela, chute, parede e GK.
import assert from 'node:assert/strict';
import { novoAcumulador, processarPartida, finalizar } from './coletar-fundamentos.mjs';
const samples = [];
for (let i = 0; i < 160; i++) {
  let ball;
  if (i < 20) ball = [-200, 0, 0, 0];
  else if (i < 30) ball = [-200 + (i-19)*14, 0, 7, 0];       // passe VL->PV
  else if (i < 50) ball = [-60, 0, 0, 0];
  else if (i < 60) ball = [-60 - (i-49)*14, 0, -7, 0];       // devolução (tabela)
  else if (i < 80) ball = [-200, 0, 0, 0];
  else if (i < 95) ball = [-200 + (i-79)*30, (i-79)*4, 11, 2]; // chute forte
  else if (i < 110) ball = [250, 238, 2, 3];
  else if (i < 120) ball = [270, 230 - (i-109)*4, 2, -3];    // rebote parede
  else ball = [300, 100, 0, 0];
  const carrierX = -200;
  samples.push({ tick: i*10, ball, carrierTeam: 1, players: [
    [-480, ball[1]*.6, 1, 'rgk'], [carrierX, 0, 1, 'rvl'], [-60, 10, 1, 'rpv'],
    [480, 0, 2, 'bgk'], [120, -40, 2, 'bvl'], [40, 60, 2, 'bpv']] });
}
const acc = novoAcumulador();
processarPartida(acc, { sourceReplayId: 'fixture-1', stateSamples: samples });
processarPartida(acc, { sourceReplayId: 'fixture-2', stateSamples: samples });
const out = finalizar(acc);
assert.equal(out.records, 2);
assert.ok(out.counts['Tabela'] >= 1, 'tabela medida: '+JSON.stringify(out.counts));
assert.ok(out.counts['Parede'] >= 1, 'parede medida');
assert.ok(out.counts['GK'] > 0, 'GK medido');
assert.ok(out.categoriasReais.goalkeeper.features.every(f => f.total > 0 || f.count === 0));
assert.ok(out.categoriasReais.finishing.features.some(f => f.count > 0), 'finalização medida');
assert.ok(out.coberturaFundamentos.pct <= 100 && out.coberturaFundamentos.medidos >= 5);
assert.ok(out.denominators['Tabela'] >= out.counts['Tabela']);
console.log('RESUMO: fundamentos fixture OK counts=' + JSON.stringify(out.counts) +
  ' cobertura=' + out.coberturaFundamentos.medidos + '/' + out.coberturaFundamentos.total);

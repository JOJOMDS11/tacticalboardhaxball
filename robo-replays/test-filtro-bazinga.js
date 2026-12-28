// Teste do filtro Bazinga do coletor TheHax, sem rede e sem node-haxball:
// node robo-replays/test-filtro-bazinga.js
'use strict';
const assert = require('node:assert');
const { avaliarCabecalho, ehX3 } = require('./filtro-bazinga');

const BAZINGA = {
  name: 'Futsal x3  by Bazinga from HaxMaps', width: 620, height: 270,
  bg: { width: 550, height: 240 },
  ballPhysics: { radius: 6.25, bCoef: 0.4, damping: 0.99, invMass: 1.5 },
  playerPhysics: { radius: 15, bCoef: 0, acceleration: 0.11, kickingAcceleration: 0.083, kickStrength: 5 },
};
const OUTRO = { ...BAZINGA, name: 'Futsal x3 by Bazinga from HaxMaps', width: 800, height: 400 };
const RENOMEADO = { ...BAZINGA, name: 'Mapa Qualquer Renomeado' };
const FISICA_ERRADA = { ...BAZINGA, ballPhysics: { radius: 10, bCoef: 0.9, damping: 0.99, invMass: 1.5 } };

// Mock mínimo da API usada do node-haxball: Replay.read(bytes, callbacks),
// r.state.stadium, r.onEnd, r.destroy(), r.setSpeed().
function mockReplay(estadios) {
  return {
    read(bytes, callbacks) {
      const r = {
        state: { stadium: null, players: [] },
        gameState: null,
        destroy() { r.destruido = true; },
        setSpeed() {},
      };
      setImmediate(() => {
        for (const st of estadios) {
          if (r.destruido) return;
          r.state.stadium = st;
          callbacks.onGameStart();
        }
        if (!r.destruido) r.onEnd?.();
      });
      return r;
    },
  };
}

const HBR2 = Buffer.concat([Buffer.from('HBR2'), Buffer.alloc(64)]);

(async () => {
  assert.equal(ehX3(BAZINGA), true);
  assert.equal(ehX3(RENOMEADO), true, 'nome não decide: renomeado com física certa entra');
  assert.equal(ehX3(OUTRO), false, 'nome certo com dimensão errada não entra');
  assert.equal(ehX3(FISICA_ERRADA), false, 'física errada não entra');

  let v = await avaliarCabecalho(HBR2, { Replay: mockReplay([BAZINGA]) });
  assert.equal(v.bazinga, true);

  v = await avaliarCabecalho(HBR2, { Replay: mockReplay([OUTRO]) });
  assert.equal(v.bazinga, false);
  assert.equal(v.motivo, 'mapa_fora_do_bazinga_x3');
  assert.deepEqual(v.estadios, [OUTRO.name]);

  // Padrão decide no 1º estádio; varreTudo acha Bazinga depois da troca.
  v = await avaliarCabecalho(HBR2, { Replay: mockReplay([OUTRO, BAZINGA]) });
  assert.equal(v.bazinga, false);
  v = await avaliarCabecalho(HBR2, { Replay: mockReplay([OUTRO, BAZINGA]), varreTudo: true });
  assert.equal(v.bazinga, true);

  v = await avaliarCabecalho(Buffer.from('XXXX123456789012'), { Replay: mockReplay([BAZINGA]) });
  assert.equal(v.bazinga, false);
  assert.equal(v.motivo, 'nao_e_hbr2');

  v = await avaliarCabecalho(HBR2, { Replay: null });
  assert.equal(v.bazinga, null, 'sem node-haxball é inconclusivo (fail-open)');
  assert.equal(v.motivo, 'node_haxball_ausente');

  v = await avaliarCabecalho(HBR2, { Replay: mockReplay([]) });
  assert.equal(v.bazinga, null);
  assert.equal(v.motivo, 'sem_inicio_de_partida');

  console.log('RESUMO: test-filtro-bazinga OK (9 checagens)');
})().catch(error => { console.error(error); process.exit(1); });

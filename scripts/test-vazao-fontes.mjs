#!/usr/bin/env node
// Vazao + fontes: triagem metadata (nunca decide), lista HBRA Latest
// 3v3 Futsal LatAm/futsal/All, candidatos sem rating, partes .hbr2.
import assert from 'node:assert';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const robo = require('../robo-replays/robo.js');
const hbra = require('../robo-replays/hbra.js');

// Triagem TheHax: Bazinga x3 primeiro, x5/big por ultimo, nada descartado.
const ord = robo.ordenarTriagem([
  { id: 'a', nome: 'Futsal x5 by nOVATO' },
  { id: 'b', nome: 'Futsal x3 by Bazinga' },
  { id: 'c', nome: 'sala qualquer' },
]);
assert.deepEqual(ord.map(x => x.id), ['b', 'c', 'a']);
assert.equal(ord.length, 3, 'triagem nao descarta');

// Mensagem lista HBRA = filtro da tela (Latest, futsal, LatAm, All).
const msg = hbra.mensagemLista('top10 filtered');
assert.equal(msg.replaysType, 'latest');
assert.deepEqual(msg.modes, ['futsal']);
assert.equal(msg.ratingProfile, '3v3_futsal_latam');
assert.equal(msg.source, null);
assert.equal(hbra.mensagemLista('next10 filtered', 20).alreadyLoaded, 20);

// Candidatos: fonte hbra/thehax, estadio triagem, ZERO rating vazando.
const resp = { replays: {
  replays: [
    { PublicId: 'uuid-1', Source: 'hbra', ReplayName: 'jogo', Rating: 9.9, ratings: [{ rating: 8 }] },
    { ExternalId: 'ABC-2', Source: 'thehax', ReplayName: 'outro', Rating: 1.1 },
    { PublicId: 'uuid-3', Source: 'hbra', ReplayName: 'x5' },
  ],
  matches: [[{ StadiumName: 'Futsal x3 by Bazinga' }], [{ StadiumName: 'Futsal x3' }], [{ StadiumName: 'Futsal x5' }]],
} };
const cand = hbra.candidatosDaLista(resp);
assert.equal(cand[0].id, 'uuid-1');
assert.equal(cand[1].source, 'thehax');
assert.equal(cand[1].id, 'abc-2');
assert.ok(!JSON.stringify(cand).toLowerCase().includes('rating'), 'rating nunca entra');

// Partes do download HBRA juntam o .hbr2.
const buf = hbra.juntarPartes([[72, 66], [82, 50, 1, 2]]);
assert.equal(buf.subarray(0, 4).toString(), 'HBR2');

// Coleta-ingest: duas fontes, lotes repetidos, partidas/hora no RESUMO.
const coleta = fs.readFileSync(new URL('./thor-coleta-ingest-automatico.mjs', import.meta.url), 'utf8');
for (const marca of ['fonte_usada=', 'modo=', 'limite_hbra_hora=',
  'backoff=', 'partidas_hora=', 'meta_partidas_hora=',
  'while (staged < MAX_TOTAL_RODADA', 'hbra_enfileirado=',
  "ACEITOS_POR_RODADA || '15'", 'decidirModoColeta', 'registrarFonte'])
  assert.ok(coleta.includes(marca), 'coleta sem ' + marca);
const timer = fs.readFileSync(new URL('../deploy/systemd/thor-replay-coleta-ingest.timer', import.meta.url), 'utf8');
assert.ok(timer.includes('OnUnitActiveSec=30min'), 'timer 30min');
// Governador: ambas dentro do teto, alterna apertado, backlog critico.
const gov = await import('./thor-coleta-ingest-automatico.mjs');
assert.equal(gov.decidirModoColeta({ livreMB: 500, livreGB: 2, load1: 0.5 }), 'ambas');
assert.equal(gov.decidirModoColeta({ livreMB: 250, livreGB: 2, load1: 0.5 }), 'alterna');
assert.equal(gov.decidirModoColeta({ livreMB: 500, livreGB: 1.2, load1: 0.5 }), 'alterna');
assert.equal(gov.decidirModoColeta({ livreMB: 100, livreGB: 2, load1: 0.5 }), 'backlog');
assert.equal(gov.decidirModoColeta({ livreMB: 500, livreGB: 0.5, load1: 0.5 }), 'backlog');
assert.notEqual(gov.fonteDaJanela(0), gov.fonteDaJanela(1800000),
  'janela alterna fonte');
const svc = fs.readFileSync(new URL(
  '../deploy/systemd/thor-replay-coleta-ingest.service', import.meta.url), 'utf8');
for (const marca of ['CPUQuota=40%', 'MemoryMax=512M', 'TimeoutStartSec=18min',
  'HBRA_LIMITE_HORA=40', 'HBRA_MAX_DOWNLOADS_RODADA=20'])
  assert.ok(svc.includes(marca), 'service sem teto ' + marca);
console.log('RESUMO: vazao ambas governada teto VPS + alterna/backoff automatico + hbra limite hora + sem rating OK');

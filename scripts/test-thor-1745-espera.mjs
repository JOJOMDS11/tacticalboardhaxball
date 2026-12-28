#!/usr/bin/env node
// Teste da espera 17:45 -> 18:00 (America/Sao_Paulo = UTC-3, sem DST).
import assert from 'node:assert';
import { msAte18h, segundosSaoPaulo } from './thor-1745-gerar-18h-postar.mjs';

// 17:45 SP = 20:45 UTC -> espera 15 min.
assert.equal(msAte18h(new Date('2026-12-29T20:45:00Z')), 15 * 60 * 1000);
// 17:59:30 SP -> espera 30 s.
assert.equal(msAte18h(new Date('2026-12-29T20:59:30Z')), 30 * 1000);
// 18:00 SP em ponto -> posta ja.
assert.equal(msAte18h(new Date('2026-12-29T21:00:00Z')), 0);
// 18:07 SP (geracao atrasou) -> posta na hora, sem esperar amanha.
assert.equal(msAte18h(new Date('2026-12-29T21:07:00Z')), 0);
// 10:00 SP (manual de manha) -> nao segura nada.
assert.equal(msAte18h(new Date('2026-12-29T13:00:00Z')), 0);
// 17:29 SP (antes da janela) -> nao segura.
assert.equal(msAte18h(new Date('2026-12-29T20:29:00Z')), 0);
assert.equal(segundosSaoPaulo(new Date('2026-12-29T20:45:00Z')), 17 * 3600 + 45 * 60);
console.log('RESUMO: teste espera 17:45->18:00 ok (7 checagens)');

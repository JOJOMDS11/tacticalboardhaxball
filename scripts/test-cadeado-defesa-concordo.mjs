// Fixture: cadeado nas paginas, defesa da jogada sem repeticao,
// veredito Concordo/... com chips gravado e recibo relido do servidor.
import fs from 'node:fs';
import assert from 'node:assert';
import { createHandler } from '../thor-human-review/server/core.mjs';

const paginas = ['hbr2-avaliacao.html','hbr2-bifurcacao.html','hbr2-cofre.html',
  'hbr2-thor-desafios.html','hbr2-modelos.html'];
for (const nome of paginas) {
  const html = fs.readFileSync(new URL('../public/' + nome, import.meta.url), 'utf8');
  assert(html.includes('thor-cadeado-textos-v1'), nome + ' sem cadeado');
  assert(html.includes('beforeunload'), nome + ' sem trava de saida');
}
const desafios = fs.readFileSync(new URL('../public/hbr2-thor-desafios.html', import.meta.url), 'utf8');
assert(!desafios.includes('Achei que o passe'), 'molde repetido ainda existe');
assert(desafios.includes('Defesa da jogada inteira'), 'sem defesa da jogada');
assert(desafios.includes('com a minha própria escolha'), 'sem % concordancia');
assert(desafios.includes('Number.isFinite(Number(sol.nota))'), 'Nota dele pode virar null');
for (const v of ['concordo','concordo_parte','discordo','nao_entendi'])
  assert(desafios.includes('data-opiniao-veredito="' + v + '"'), 'sem botao ' + v);
assert(desafios.includes('chipsCena'), 'sem chips da cena');

const dados = new Map();
const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
dados.set('desafios-do-dia/' + hoje + '.json', { desafios: [{ n: 1 }] });
const store = {
  get: async k => dados.get(k) ?? null,
  list: async p => [...dados.keys()].filter(k => k.startsWith(p)).sort(),
  setNew: async (k, v) => { if (dados.has(k)) return false; dados.set(k, v); return true; },
  delete: async k => { dados.delete(k); },
};
const handler = createHandler({ store, env: {
  THOR_REVIEW_PASSWORD_1: 'fixture-owner-123456',
  THOR_REVIEW_PASSWORD_2: 'fixture-guest-123456',
  THOR_REVIEW_SESSION_SECRET: 'fixture-secret-0123456789abcdef0123456789',
}});
const req = (path, body, cookie) => new Request('http://local/api/thor-review' + path, {
  method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body) });
const login = await handler(req('/login', { slot: 1, password: 'fixture-owner-123456' }));
assert.equal(login.status, 200, 'login fixture');
const cookie = login.headers.get('set-cookie').split(';')[0];
const base = { date: hoje, desafio: 1, ratingValue: 4, stars: 4, retrucada: '',
  acoes: [{ acao: 1, stars: 4, comment: '' }],
  solucao: { gol: false, lances: 3, passes: 2, movimentos: 1, thorNota: 900, ordens: [] } };
const r1 = await handler(req('/thor-desafios/feedback',
  { ...base, opiniaoResposta: { veredito: 'concordo_parte', motivos: ['faltou_x','timing'] } }, cookie));
const d1 = await r1.json();
assert.equal(r1.status, 201, JSON.stringify(d1));
assert.equal(d1.receipt.confirmed, true, 'recibo nao confirmado');
assert.equal(d1.feedback.opiniaoResposta.veredito, 'concordo_parte');
assert.deepEqual(d1.feedback.opiniaoResposta.motivos, ['faltou_x','timing']);
const r2 = await handler(req('/thor-desafios/feedback',
  { ...base, opiniaoResposta: { veredito: 'discordo', motivos: ['inventado'] } }, cookie));
assert.equal(r2.status, 400, 'motivo invalido tinha que barrar');

// Absorcao com lock preso velho + feedback do cofre pendente.
dados.set('thor-locks/absorption.json',
  { at: new Date(Date.now() - 3600000).toISOString(), by: 'avaliador-1' });
dados.set('thor-cofre-duvida-feedback/fixture1.json',
  { feedbackId: 'fixture-cofre-1', reviewerId: 'avaliador-1', date: hoje,
    veredito: 'ruim', categoria: 'sem_bola', texto: 'era aquecimento, nao valia',
    opiniaoThor: { texto: 'Entendi: aquecimento nao e jogo valendo.' } });
const ra = await handler(req('/absorption/run', {}, cookie));
const da = await ra.json();
assert([200,201].includes(ra.status), 'absorcao lock preso: ' + JSON.stringify(da).slice(0,400));
assert(!dados.has('thor-locks/absorption.json'), 'lock nao liberou no finally');
const inbox1 = [...dados.keys()].filter(k => k.startsWith('inbox/')).length;
assert(inbox1 >= 1, 'DM inbox nao criada');
const absKeys = [...dados.keys()].filter(k => k.startsWith('absorption/'));
assert(absKeys.length >= 1, 'registro absorcao/diario nao gravado');
const ra2 = await handler(req('/absorption/run', {}, cookie));
const da2 = await ra2.json();
assert([200,201].includes(ra2.status), 'rerun absorcao: ' + JSON.stringify(da2).slice(0,400));
const inbox2 = [...dados.keys()].filter(k => k.startsWith('inbox/')).length;
assert.equal(inbox2, inbox1, 'rerun duplicou DM');
console.log('absorcao lock preso recuperado, diario+DM, rerun sem duplicar OK');

console.log('RESUMO: cadeado 5 paginas, defesa sem repeticao, concordo+chips recibo relido OK');

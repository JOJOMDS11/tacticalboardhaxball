import fs from 'node:fs'; import assert from 'node:assert';
import { createHandler, limparTagsInternas, respostaThorInbox }
  from '../thor-human-review/server/core.mjs';
const dados = new Map();
const store = { get: async k => dados.get(k) ?? null,
  list: async p => [...dados.keys()].filter(k => k.startsWith(p)).sort(),
  setNew: async (k, v) => { if (dados.has(k)) return false; dados.set(k, v); return true; },
  delete: async k => { dados.delete(k); } };
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo',
  year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const ontem = new Date(hoje + 'T12:00:00Z'); ontem.setUTCDate(ontem.getUTCDate() - 1);
const ontemStr = ontem.toISOString().slice(0, 10);
const item = (n, cat) => ({ itemId: 'fx-item-' + n, slot: n,
  candidateId: 'fx-cand-' + n, category: cat, selectionMode: 'treino',
  measuredOnly: false, trainingEligible: true, testOnly: false,
  focalPlayerId: 'p1', focalLabel: 'VL vermelho', provenance: {},
  initialState: {}, options: [{ id: 'A' }, { id: 'B' }],
  thorPreference: { preferred: 'A', probabilityA: 0.6, modelVersion: 'base',
    explanation: { summary: 'fixture' } },
  simulation: { seeds: [], controllerVersion: 'fx', branches: {
    A: { outcomeCounts: {}, representative: { durationSeconds: 1, frames: [] } },
    B: { outcomeCounts: {}, representative: { durationSeconds: 1, frames: [] } } } } });
dados.set('bifurcations/' + hoje + '.json', { date: hoje,
  bifurcationVersion: 'thor-bifurcation-v2',
  items: [item(1, 'com_bola'), item(2, 'sem_bola'), item(3, 'defensiva')] });
// voto antigo sem DM (backfill na leitura)
dados.set('bifurcation-votes/' + ontemStr + '/fx-item-1/avaliador-1.json',
  { voteId: 'fx-voto-antigo', date: ontemStr, itemId: 'fx-item-1',
    category: 'com_bola', reviewerId: 'avaliador-1', choice: 'B',
    thorPreferred: 'A', comment: '', recordedAt: ontemStr + 'T15:00:00Z' });
// avaliacao + desafio de hoje (backfill dia)
dados.set('reviews/fx-play/avaliador-2/1.json',
  { playKey: 'fx-play', playId: 'fx-p1', reviewerId: 'avaliador-2',
    revision: 1, stars: 4, rating: 'boa', comment: 'passe certo sob pressao',
    recordedAt: new Date().toISOString() });
dados.set('thor-desafio-feedback/fx1.json',
  { date: hoje, desafio: 1, revision: 1, stars: 3,
    retrucada: 'GK azul saiu bem, VL correu reto',
    recordedAt: new Date().toISOString() });
// cofre duplicado antigo no inbox: tags + molde 5.4 + mesma resposta
const cofreVelho = n => ({ receiptId: 'recibo-cofre-velho-' + n,
  reviewerId: 'avaliador-1', name: 'jojos', sourceType: 'cofre-duvida',
  sourceKey: 'cofre-duvida:feedback-velho-' + n, date: hoje,
  minha: { comment: 'era aquecimento, VL vermelho parado, ninguem se mexia, PV jogava na parede double [duvida sobre VL vermelho, anel amarelo] [respostas as perguntas dele: era jogo? -> nao]',
    veredito: 'ruim' },
  lance: { kind: 'cofre-duvida', date: hoje, playId: 'fx-cofre-1',
    label: '🤔 Dúvida do cofre · sem_bola', href: '/hbr2-cofre.html' },
  interpretacao: 'Continuo na dúvida nessa (nota 5.4/10): tua explicação entra na reflexão das 04:00.',
  comentarioOriginal: 'era aquecimento, VL vermelho parado, ninguem se mexia, PV jogava na parede double [duvida sobre VL vermelho, anel amarelo]',
  interpretacaoConfianca: 'alta', createdAt: hoje + 'T0' + n + ':00:00Z' });
dados.set('inbox/recibo-cofre-velho-1.json', cofreVelho(1));
dados.set('inbox/recibo-cofre-velho-2.json', cofreVelho(2));

const handler = createHandler({ store, env: {
  THOR_REVIEW_PASSWORD_1: 'fixture-owner-123456',
  THOR_REVIEW_PASSWORD_2: 'fixture-guest-123456',
  THOR_REVIEW_SESSION_SECRET: 'fixture-secret-0123456789abcdef0123456789' } });
const req = (path, method = 'GET', body, cookie) =>
  new Request('http://local/api/thor-review' + path, { method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined });
async function login(slot, pw) {
  const r = await handler(req('/login', 'POST', { slot, password: pw }));
  assert.equal(r.status, 200, 'login ' + slot);
  return r.headers.get('set-cookie').split(';')[0];
}
const jojos = await login(1, 'fixture-owner-123456');
const kun = await login(2, 'fixture-guest-123456');
// voto de hoje (resumo) gera DM na hora, inclusive sem comentario
const choices = [{ itemId: 'fx-item-1', choice: 'B', comment: 'cobertura longe, so contra-ataque salva' },
  { itemId: 'fx-item-2', choice: 'A', comment: '' },
  { itemId: 'fx-item-3', choice: 'nenhuma', comment: '' }];
let r = await handler(req('/bifurcation/summary-confirm', 'POST',
  { date: hoje, choices }, jojos));
assert.equal(r.status, 201, 'summary-confirm');
let d = await r.json();
assert.equal(d.inbox.created, 3, 'DM bifurcacao na hora: ' + JSON.stringify(d.inbox));
r = await handler(req('/bifurcation/summary-confirm', 'POST',
  { date: hoje, choices }, jojos));
d = await r.json();
assert.equal(d.inbox.created, 0, 'rerun resumo duplicou DM');
// inbox jojos: 3 bifurcacao hoje + 1 antiga backfill + cofre dedup 1
r = await handler(req('/inbox', 'GET', null, jojos)); d = await r.json();
const bif = d.receipts.filter(x => x.sourceType === 'bifurcacao');
assert.equal(bif.length, 4, 'bifurcacao inbox jojos=' + bif.length);
assert.ok(bif.every(x => x.thorResponde && x.lance?.label), 'DM sem resposta/lance');
assert.ok(bif.some(x => x.date === hoje && x.minhaResposta?.choice === 'B'), 'escolha humano');
assert.ok(bif.some(x => x.thorEscolheu?.choice === 'A'), 'escolha THOR');
const cofre = d.receipts.filter(x => x.sourceType === 'cofre-duvida');
assert.equal(cofre.length, 1, 'cofre duplicado exibido=' + cofre.length);
assert.ok(!JSON.stringify(cofre[0]).includes('[duvida sobre'), 'tag interna vazou');
assert.ok(!JSON.stringify(cofre[0]).includes('5.4/10'), 'molde 5.4 vazou');
assert.ok(/aquecimento/i.test(cofre[0].thorResponde), 'tema aquecimento: ' + cofre[0].thorResponde);
assert.equal(cofre[0].minhaResposta.veredito, 'ruim', 'veredito cofre');
assert.equal(d.pending, d.receipts.length, 'badge pending');
assert.ok(d.porTipo.bifurcacao.total === 4, 'porTipo bifurcacao');
// rerun leitura nao duplica
r = await handler(req('/inbox', 'GET', null, jojos)); d = await r.json();
assert.equal(d.receipts.filter(x => x.sourceType === 'bifurcacao').length, 4, 'rerun inbox duplicou');
// kun isolamento: nao ve jojos; voto dele gera DM so dele
r = await handler(req('/inbox', 'GET', null, kun)); d = await r.json();
assert.ok(!JSON.stringify(d.receipts).includes('cobertura longe'), 'kun viu comentario jojos');
assert.equal(d.receipts.filter(x => x.sourceType === 'bifurcacao').length, 0, 'kun viu bifurcacao jojos');
r = await handler(req('/bifurcation/votes', 'POST',
  { date: hoje, itemId: 'fx-item-1', choice: 'A', comment: 'linha do passe fechada' }, kun));
assert.equal(r.status, 201, 'voto kun'); d = await r.json();
assert.equal(d.inbox.created, 1, 'DM kun na hora');
r = await handler(req('/inbox', 'GET', null, kun)); d = await r.json();
assert.equal(d.receipts.filter(x => x.sourceType === 'bifurcacao').length, 1, 'inbox kun');
// cofre feedback identico nao duplica
const fb = { entryId: 'fx-entry-1', playId: 'fx-cofre-9', veredito: 'ruim',
  texto: 'era aquecimento antes do gamestart, GK posicionado e time pronto',
  perguntasRespostas: [{ pergunta: 'era jogo?', marcados: ['nao'] }] };
r = await handler(req('/cofre/duvidas/feedback', 'POST', fb, jojos));
assert.equal(r.status, 200, 'cofre fb'); d = await r.json();
assert.ok(/aquecimento/i.test(d.opiniaoThor.texto), 'opiniao tema: ' + d.opiniaoThor.texto);
assert.ok(!/5\.4/.test(d.opiniaoThor.texto), 'opiniao molde');
r = await handler(req('/cofre/duvidas/feedback', 'POST', fb, jojos));
d = await r.json(); assert.equal(d.duplicado, true, 'cofre duplicado nao detectado');
// backfill dia todos tipos, rerun zero
r = await handler(req('/inbox/backfill', 'POST', { date: hoje }, jojos));
assert.equal(r.status, 200, 'backfill rota'); d = await r.json();
assert.ok(d.contagem.avaliacao?.['avaliador-2'], 'backfill avaliacao kun');
assert.ok(d.contagem['thor-desafios']?.['avaliador-1'], 'backfill desafio');
assert.ok(!JSON.stringify(d).includes('aquecimento'), 'backfill vazou conteudo');
r = await handler(req('/inbox/backfill', 'POST', { date: hoje }, jojos));
d = await r.json(); assert.equal(d.created, 0, 'backfill rerun duplicou: ' + JSON.stringify(d));
r = await handler(req('/inbox/backfill', 'POST', { date: hoje }, kun));
assert.equal(r.status, 403, 'backfill kun devia 403');
// unidades tema/tags
assert.equal(limparTagsInternas('oi [duvida sobre VL] tchau'), 'oi tchau');
assert.ok(/movimenta/i.test(respostaThorInbox({ sourceType: 'cofre-duvida',
  minha: { comment: 'atualizaram a movimentacao, VL sai da bola e da o corpo' },
  comentarioOriginal: 'atualizaram a movimentacao, VL sai da bola e da o corpo' })));
for (const nome of ['hbr2-avaliacao.html','hbr2-bifurcacao.html','hbr2-cofre.html','hbr2-modelos.html','hbr2-thor-desafios.html']) {
  const html = fs.readFileSync(new URL('../public/' + nome, import.meta.url), 'utf8');
  assert.ok(html.includes('thorInboxTipos'), nome + ' sem filtro tipos');
  assert.ok(html.includes('TEU VEREDITO'), nome + ' sem veredito');
  assert.ok(html.includes('inbox-fonte-20261229'), nome + ' fonte pequena');
  assert.ok(html.includes('font-size:18px;line-height:1.65'), nome + ' resposta pequena');
  assert.ok(html.includes('nav-unica-20261229'), nome + ' nav duplicada');
}
console.log('RESUMO: DM bifurcacao hoje na hora + backfill sem duplicar + kun isolado + cofre dedup/tema/tags/veredito + fonte maior OK');

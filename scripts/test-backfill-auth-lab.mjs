import fs from 'node:fs'; import assert from 'node:assert';
import { createHandler } from '../thor-human-review/server/core.mjs';
import { normalizeBase, baseDoAmbiente, senhasDoAmbiente, loginAdm }
  from './publicar-lab.mjs';

// --- auth publicar-lab: base com /api/thor-review nao duplica rota ---
assert.equal(normalizeBase('https://haxballboard.netlify.app/api/thor-review'),
  'https://haxballboard.netlify.app');
assert.equal(normalizeBase('https://haxballboard.netlify.app/api/thor-review/'),
  'https://haxballboard.netlify.app');
assert.equal(baseDoAmbiente({ THOR_API_BASE: 'https://x.test/api/thor-review' }),
  'https://x.test');
const candidatas = senhasDoAmbiente({ THOR_OWNER_PASSWORD: 'errada-123456',
  THOR_REVIEW_PASSWORD_1: 'certa-123456' });
assert.deepEqual(candidatas.map(c => c.nome),
  ['THOR_OWNER_PASSWORD', 'THOR_REVIEW_PASSWORD_1']);
const urls = [];
const fakeFetch = async (url, opts) => {
  urls.push(url);
  const pw = JSON.parse(opts.body).password;
  return pw === 'certa-123456'
    ? new Response('{}', { status: 200,
        headers: { 'set-cookie': 'thor_review_session=fx; Path=/' } })
    : Response.json({ error: 'Acesso ou senha incorretos.' }, { status: 401 });
};
let login = await loginAdm('https://x.test', candidatas, fakeFetch);
assert.equal(login.ok, true, 'login fallback 401->certa');
assert.equal(login.variavel, 'THOR_REVIEW_PASSWORD_1');
assert.ok(urls.every(u => u === 'https://x.test/api/thor-review/login'),
  'rota login duplicada: ' + urls.join(','));
login = await loginAdm('https://x.test',
  [{ nome: 'THOR_OWNER_PASSWORD', valor: 'errada-123456' }], fakeFetch);
assert.equal(login.ok, false);
assert.equal(login.tentativas[0].http, 401);
assert.ok(!JSON.stringify(login.tentativas).includes('errada'),
  'diagnostico vazou senha');
// versions.json fallback sem 502 (estatico do codigo da rota)
const labFn = fs.readFileSync(new URL('../netlify/functions/thor-lab.mjs',
  import.meta.url), 'utf8');
assert.ok(labFn.includes("'fallback-vazio'"), 'versions sem fallback');
assert.ok(labFn.includes("jsonVersions(idx, 'blobs')"), 'versions sem blobs');
assert.ok(!/versions\.json'\) \{\n\s+const idx[\s\S]{0,200}return context\.next/.test(labFn),
  'versions ainda cai no next cru');

// --- backfill hoje: todos tipos replay, data do registro SP ---
const dados = new Map();
const store = { get: async k => dados.get(k) ?? null,
  set: async (k, v) => { dados.set(k, v); return true; },
  list: async p => [...dados.keys()].filter(k => k.startsWith(p)).sort(),
  setNew: async (k, v) => { if (dados.has(k)) return false; dados.set(k, v); return true; },
  delete: async k => { dados.delete(k); } };
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo',
  year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const ontemD = new Date(hoje + 'T12:00:00Z');
ontemD.setUTCDate(ontemD.getUTCDate() - 1);
const ontem = ontemD.toISOString().slice(0, 10);
const hojeMeioDiaUtc = hoje + 'T15:00:00Z'; // 12h SP, hoje com certeza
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
dados.set('bifurcations/' + ontem + '.json', { date: ontem,
  bifurcationVersion: 'thor-bifurcation-v2',
  items: [item(1, 'com_bola'), item(2, 'sem_bola'), item(3, 'defensiva')] });
// conjunto de ONTEM votado HOJE (caso jojos): v.date != hoje
dados.set('bifurcation-votes/' + ontem + '/fx-item-1/avaliador-1.json',
  { voteId: 'fx-voto-hoje-ontem', date: ontem, itemId: 'fx-item-1',
    category: 'com_bola', reviewerId: 'avaliador-1', choice: 'B',
    thorPreferred: 'A', comment: 'cobertura longe do VL',
    recordedAt: ontem + 'T15:00:00Z' });
// legado sem voteId, voteDate hoje
dados.set('bifurcation-votes/' + ontem + '/fx-item-2/avaliador-1.json',
  { date: ontem, itemId: 'fx-item-2', category: 'sem_bola',
    reviewerId: 'avaliador-1', choice: 'A', thorPreferred: 'A',
    comment: '', votedAt: Math.floor(Date.parse(hojeMeioDiaUtc) / 1000) });
// resumo do kun sem registro de voto, confirmado hoje
dados.set('bifurcation-summaries/' + ontem + '/avaliador-2.json',
  { date: ontem, reviewerId: 'avaliador-2', summaryHash: 'fx',
    confirmedAt: hojeMeioDiaUtc,
    choices: [{ itemId: 'fx-item-3', category: 'defensiva', choice: 'B',
      comment: 'GK nao saiu pra abafar' }] });
// resumo do jojos confirmado HOJE com votos prior (recordedAt velho):
// confirmedAt do resumo tem que tornar elegivel hoje (bug 0512)
dados.set('bifurcation-summaries/' + ontem + '/avaliador-1.json',
  { date: ontem, reviewerId: 'avaliador-1', summaryHash: 'fx-jojos',
    confirmedAt: hojeMeioDiaUtc,
    choices: [{ itemId: 'fx-item-1', category: 'com_bola', choice: 'B',
      comment: 'cobertura longe do VL' },
      { itemId: 'fx-item-2', category: 'sem_bola', choice: 'A',
        comment: '' }] });
// avaliacao + cofre + desafio de hoje
dados.set('reviews/fx-play/avaliador-2/1.json',
  { playKey: 'fx-play', playId: 'fx-p1', reviewerId: 'avaliador-2',
    revision: 1, stars: 4, rating: 'boa', comment: 'passe certo sob pressao',
    recordedAt: hojeMeioDiaUtc });
dados.set('thor-cofre-duvida-feedback/fx1.json',
  { date: hoje, reviewerId: 'avaliador-1', entryId: 'fx-e1', playId: 'fx-c1',
    categoria: 'sem_bola', veredito: 'ruim',
    texto: 'era aquecimento antes do gamestart, ninguem se mexia',
    recordedAt: hojeMeioDiaUtc });
dados.set('inbox/recibo-cofre-velho.json',
  { receiptId: 'recibo-cofre-velho', reviewerId: 'avaliador-1', name: 'jojos',
    sourceType: 'cofre-duvida', sourceKey: 'cofre-duvida:velho', date: hoje,
    minha: { comment: 'era aquecimento antes do gamestart, ninguem se mexia [duvida sobre VL]' },
    lance: { kind: 'cofre-duvida', date: hoje, playId: 'fx-c1', entryId: 'fx-e1',
      label: 'Duvida do cofre' },
    thorResponde: 'linha do passe generica errada',
    comentarioOriginal: 'era aquecimento [duvida sobre VL]',
    createdAt: hojeMeioDiaUtc, readAt: hojeMeioDiaUtc });
dados.set('thor-desafio-feedback/fx1.json',
  { date: hoje, desafio: 1, revision: 1, stars: 3,
    retrucada: 'GK azul saiu bem, mas o passe final demorou',
    acoes: [{ acao: 1, stars: 5, comment: 'tabela boa' },
      { acao: 2, stars: 2, comment: 'passe cortado pelo VL azul' },
      { acao: 3, stars: null, semNota: true, comment: 'nao entendi o chute' }],
    solucao: { gol: false, lances: 3, passes: 2, movimentos: 4,
      ordens: ['GK vermelho passa pro VL', 'VL devolve de primeira',
        'PV chuta'] },
    blueRealism: { gk: 'realista', vl: 'nao_faria_assim', pv: 'nao_sei' },
    blueTotal: { stars: 4, naoSei: false, comment: 'azul fechou bem' },
    recordedAt: hojeMeioDiaUtc });

const handler = createHandler({ store, env: {
  THOR_REVIEW_PASSWORD_1: 'fixture-owner-123456',
  THOR_REVIEW_PASSWORD_2: 'fixture-guest-123456',
  THOR_REVIEW_SESSION_SECRET: 'fixture-secret-0123456789abcdef0123456789' } });
const req = (path, method = 'GET', body, cookie) =>
  new Request('http://local/api/thor-review' + path, { method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined });
let r = await handler(req('/login', 'POST',
  { slot: 1, password: 'fixture-owner-123456' }));
assert.equal(r.status, 200, 'login jojos');
const jojos = r.headers.get('set-cookie').split(';')[0];
r = await handler(req('/inbox/backfill', 'POST',
  { date: hoje, regenerar: true }, jojos));
assert.equal(r.status, 200, 'backfill');
let d = await r.json();
assert.equal(d.escaneados.bifurcacao, 3,
  'escaneados bifurcacao=' + JSON.stringify(d.escaneados));
assert.equal(d.escaneados.bifurcacaoRegistros, 2, 'registros voto');
assert.equal(d.escaneados.bifurcacaoResumos, 2, 'resumos');
assert.equal(d.contagem.bifurcacao['avaliador-1'].escaneados, 2, 'bif jojos');
assert.equal(d.contagem.bifurcacao['avaliador-1'].criadas, 2, 'DM bif jojos');
assert.equal(d.contagem.bifurcacao['avaliador-2'].criadas, 1, 'DM bif kun resumo');
assert.equal(d.contagem.avaliacao['avaliador-2'].criadas, 1, 'DM avaliacao');
assert.equal(d.contagem['cofre-duvida']['avaliador-1'].regeneradas, 1,
  'cofre regenerado: ' + JSON.stringify(d.contagem));
assert.equal(d.contagem['thor-desafios']['avaliador-1'].criadas, 1, 'DM desafio');
assert.ok(d.escaneados.bifurcacaoDatas?.some(x =>
  x.conjunto === ontem && x.resumo === hoje && x.estado === 'elegivel'),
  'datas escaneadas sem resumo hoje: ' +
  JSON.stringify(d.escaneados.bifurcacaoDatas));
assert.ok(!JSON.stringify(d).includes('aquecimento'), 'backfill vazou conteudo');
// inbox jojos: bifurcacao de hoje presente, cofre tema certo sem duplicar
r = await handler(req('/inbox', 'GET', null, jojos)); d = await r.json();
const bif = d.receipts.filter(x => x.sourceType === 'bifurcacao');
assert.equal(bif.length, 2, 'inbox bif jojos=' + bif.length);
assert.ok(bif.every(x => x.date === hoje), 'DM bif data hoje');
assert.ok(bif.every(x => x.lance?.date === ontem), 'lance data conjunto');
const cofre = d.receipts.filter(x => x.sourceType === 'cofre-duvida');
assert.equal(cofre.length, 1, 'cofre duplicou=' + cofre.length);
assert.ok(/aquecimento/i.test(cofre[0].thorResponde),
  'cofre tema: ' + cofre[0].thorResponde);
assert.ok(!JSON.stringify(cofre[0]).includes('[duvida'), 'tag vazou');
const totalAntes = d.receipts.length;
// rerun: zero criadas, total estavel (regenerar nao duplica)
r = await handler(req('/inbox/backfill', 'POST',
  { date: hoje, regenerar: true }, jojos));
d = await r.json();
assert.equal(d.created, 0, 'rerun criou: ' + JSON.stringify(d.contagem));
r = await handler(req('/inbox', 'GET', null, jojos)); d = await r.json();
assert.equal(d.receipts.length, totalAntes, 'rerun duplicou inbox');
console.log('RESUMO: auth lab base normalizada 401-fallback + backfill hoje ' +
  'bifurcacao ontem-votada-hoje/resumo/legado + todos tipos replay + ' +
  'regenerar sem duplicar + escaneados OK');

// --- desafio: defesa completa, nao generico 3/5 ---
r = await handler(req('/inbox', 'GET', null, jojos)); d = await r.json();
const desafio = d.receipts.find(x => x.sourceType === 'thor-desafios');
assert.ok(desafio, 'DM desafio sumiu');
for (const trecho of ['defendendo minha jogada', 'ação #1', 'Onde quebrou',
  'ação #2', 'GK azul realista', 'VL azul não faria assim',
  'concordo 55%', 'absorção das 04:00', 'passe final demorou'])
  assert.ok(desafio.thorResponde.includes(trecho),
    'defesa desafio sem "' + trecho + '": ' + desafio.thorResponde);
// --- filtro inbox por dia + salto (5 paginas) ---
for (const nome of ['hbr2-avaliacao.html','hbr2-bifurcacao.html',
  'hbr2-cofre.html','hbr2-modelos.html','hbr2-thor-desafios.html']) {
  const html = fs.readFileSync(new URL('../public/' + nome, import.meta.url), 'utf8');
  assert.ok(html.includes('nesse dia'), nome + ' filtro sem contagem do dia');
  assert.ok(html.includes('diasTipo'), nome + ' filtro sem salto de dia');
  assert.ok(html.includes('total)'), nome + ' filtro sem total declarado');
}
// --- edge: sessao adm sem segunda senha, kun guest negado ---
const edge = fs.readFileSync(new URL(
  '../netlify/edge-functions/hbr2-dashboard-auth.js', import.meta.url), 'utf8');
assert.ok(edge.includes('isValidThorOwnerSession'), 'edge sem sessao adm');
assert.ok(edge.includes('payload.role !== "owner"'), 'edge aceita guest');
assert.ok(edge.includes('sem segunda senha'), 'edge sem atalho adm');
// --- thor-lab mock serverless: sem context.next, versions sem 502 ---
const { createLabHandler } = await import('../netlify/functions/thor-lab.mjs');
const labStore = { get: async k => k === 'lab/latest.json'
  ? { html: '<html>v5</html>' } : null };
const labAdm = createLabHandler({ getStoreImpl: async () => labStore,
  admImpl: async () => true });
r = await labAdm(new Request('http://x/hbr2-desafio/latest.html'));
assert.equal(r.status, 200, 'lab latest adm');
assert.ok((await r.text()).includes('v5'), 'lab latest html');
r = await labAdm(new Request('http://x/hbr2-desafio/2026-12-29-v5.html'));
assert.equal(r.status, 404, 'lab v5 sem blob devia 404 honesto');
r = await labAdm(new Request('http://x/hbr2-desafio/versions.json'));
assert.equal(r.status, 200, 'versions fallback');
d = await r.json();
assert.deepEqual(d.items, []); assert.equal(d.fonte, 'fallback-vazio');
const labKun = createLabHandler({ getStoreImpl: async () => labStore,
  admImpl: async () => false });
r = await labKun(new Request('http://x/hbr2-desafio/latest.html'));
assert.equal(r.status, 403, 'kun no lab devia 403');
const labQuebrado = createLabHandler({
  getStoreImpl: async () => { throw new Error('blobs caiu'); },
  admImpl: async () => true });
r = await labQuebrado(new Request('http://x/hbr2-desafio/versions.json'));
assert.equal(r.status, 200, 'versions com blobs quebrado sem 502');
r = await labQuebrado(new Request('http://x/hbr2-desafio/latest.html'));
assert.equal(r.status, 404, 'latest com blobs quebrado sem crash');
const labFn2 = fs.readFileSync(new URL('../netlify/functions/thor-lab.mjs',
  import.meta.url), 'utf8');
assert.ok(!/context\.next\(\)/.test(labFn2.replace(/\/\/[^\n]*/g, '')),
  'thor-lab ainda chama context.next');
// --- fundamentos: episodio nao frame, numerador<=denominador ---
const { novoAcumulador, processarPartida, finalizar } =
  await import('./coletar-fundamentos.mjs');
const parado = Array.from({ length: 500 }, () => ({
  ball: [-200, 0, 0, 0], players: [[-480, 0, 1, 'rgk'], [-200, 0, 1, 'rvl'],
    [-60, 10, 1, 'rpv'], [480, 0, 2, 'bgk'], [120, -40, 2, 'bvl'],
    [40, 60, 2, 'bpv']] }));
const accFx = novoAcumulador();
processarPartida(accFx, { sourceReplayId: 'fx-parado', stateSamples: parado });
const fund = finalizar(accFx);
for (const k of Object.keys(fund.counts)) {
  assert.ok(fund.counts[k] <= fund.denominators[k],
    k + ' numerador>denominador ' + fund.counts[k] + '/' + fund.denominators[k]);
  assert.ok(fund.percentuais[k] === null || fund.percentuais[k] <= 100,
    k + ' pct impossivel');
  assert.ok(fund.explicacoes[k], k + ' sem explicacao simples');
}
assert.ok(fund.counts.VL <= 2, 'VL frame repetido: ' + fund.counts.VL);
const modelos = fs.readFileSync(new URL('../public/hbr2-modelos.html',
  import.meta.url), 'utf8');
assert.ok(modelos.includes('Entender esse número'), 'modelos sem popout');
assert.ok(modelos.includes('de cada 100 oportunidades'), 'popout sem exemplo');
console.log('RESUMO: lab sem context.next mock + sessao adm + filtro dia + ' +
  'defesa desafio + fundamentos episodio/popout OK');

// PATCH-FINAL: parse de todos os scripts + assert por bug da auditoria
// 22:28 + core ponta a ponta (pendencias itens, solucao=prova selada,
// lab publish/latest). Nao prova site ao vivo — prova local.
import fs from 'node:fs';
import assert from 'node:assert';
import { execSync } from 'node:child_process';
import { createHandler, memoryStore } from '../thor-human-review/server/core.mjs';

const htmls = ['public/desafio-v13.html', 'templates/desafio-base.html',
  'public/hbr2-modelos.html', 'public/hbr2-desafio/latest.html',
  'index.html', 'public/hbr2-avaliacao.html', 'public/hbr2-bifurcacao.html'];
for (const f of htmls) {
  const t = fs.readFileSync(f, 'utf8');
  const scripts = [...t.matchAll(/<script(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  scripts.forEach((s, i) => { try { new Function(s); } catch (e) {
    throw new Error(f + ' script ' + i + ': ' + e.message); } });
  console.log('OK parse', f, scripts.length);
}
const read = f => fs.readFileSync(f, 'utf8');
const desafio = read('public/desafio-v13.html');
const template = read('templates/desafio-base.html');
for (const [nome, t] of [['desafio', desafio], ['template', template]]) {
  assert(t.includes("sessionStorage.setItem('infDif1705','final')"), nome + ' modal infinito camada antiga inerte');
  assert(t.includes("box.querySelector('#infDifFinal').onclick"), nome + ' modal dificil escolhe 1x');
  assert(t.includes('plannedPasses(o)!==iniPasses'), nome + ' clique receptor nao gera 2 passes');
  assert(t.includes('Arrastando '+''+'') || t.includes('com o mouse (PASSE continua ativado)'), nome + ' arrastar boneco com PASSE');
  assert(t.includes('Um passe só'), nome + ' clique companheiro = 1 passe');
  assert(t.includes("n.textContent=(i+1)+'º '"), nome + ' reordenar rotulo renumera');
  assert(t.includes('só corrida/carregar também joga') || t.includes('so corrida/carregar tambem joga'), nome + ' jogar lance so corrida');
  assert(t.includes("$('bar')?.classList"), nome + ' classList guard (patch1000)');
  assert((t.match(/let actionEndpointMouseEnabled/g) || []).length === 1, nome + ' sem declaracao duplicada');
}
const modelos = read('public/hbr2-modelos.html');
assert(modelos.includes('d.bifurcacaoItens??d.bifurcacaoDias'), 'badge bifurcacao itens');
assert(modelos.includes('void loadModel()'), 'modelos secoes paralelo');
assert(modelos.includes('watchdog Modelos'), 'modelos watchdog timeout');
assert(modelos.includes('Ver mais') && modelos.includes('av-popout'), 'avaliador resumo + Ver mais popout');
assert(modelos.includes('textoInteiro'), 'avaliador texto inteiro');
const avaliacao = read('public/hbr2-avaliacao.html');
assert(!avaliacao.includes('min-width:680px') && !avaliacao.includes('min-width:560px'), 'avaliacao tabelas sem overflow');
assert(avaliacao.includes("label:'⭐ Lance '"), 'avaliacao seletor Lance N');
assert(avaliacao.includes("$('plays').value=key;await selectPlay(key)"), 'avaliacao selecao = lance exibido');
assert(read('public/community-challenges.js').includes('margin:0 auto;padding-top:8px'), 'comunidade topo nao cortado');
assert(read('netlify/functions/thor-review.mjs').includes('async set(key, value)'), 'blobs wrapper set (lab publica)');
const latest = read('public/hbr2-desafio/latest.html');
assert(!latest.includes('createObjectURL'), 'latest sem Blob');
assert(latest.includes('document.write(html)'), 'latest mesma origem');
const vc = JSON.parse(read('vercel.json'));
assert(vc.redirects.every(r => !r.destination.includes('*') && r.permanent === false),
  'vercel sem asterisco + 307 (permanent false)');
assert(vc.redirects.some(r => r.destination === 'https://haxballboard.netlify.app/desafios'),
  'vercel destino netlify');
assert(!JSON.stringify(vc).includes('haxballboard.vercel.app'), 'sem dominio vercel errado');
console.log('OK asserts estaticos por bug');

// ---- core ponta a ponta ----
const env = { THOR_REVIEW_PASSWORD_1: 'senha-teste-final-1',
  THOR_REVIEW_PASSWORD_2: 'senha-teste-final-2',
  THOR_REVIEW_PASSWORD_3: 'senha-teste-final-3',
  THOR_REVIEW_PASSWORD_4: 'senha-teste-final-4',
  THOR_REVIEW_PASSWORD_5: 'senha-teste-final-5',
  THOR_REVIEW_SESSION_SECRET: 'segredo-teste-final-1234567890abcdef' };
const store = memoryStore();
const handler = createHandler({ store, env });
const login = await handler(new Request('http://x/api/thor-review/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ slot: '1', password: env.THOR_REVIEW_PASSWORD_1 }) }));
assert.equal(login.status, 200, 'login adm');
const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
const req = (path, body) => handler(new Request('http://x/api/thor-review' + path, {
  method: body ? 'POST' : 'GET',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: body ? JSON.stringify(body) : undefined }));

// badge: 1 dia com 3 bifurcacoes = 3 itens
await store.set('bifurcations/2026-12-29.json',
  { date: '2026-12-29', items: [{ itemId: 'a' }, { itemId: 'b' }, { itemId: 'c' }] });
await store.set('plays/2026-12-29.json',
  { date: '2026-12-29', plays: [{ playKey: 'p1' }, { playKey: 'p2' }] });
const pend = await (await req('/pendencias')).json();
assert.equal(pend.bifurcacaoItens, 3, 'badge bifurcacao 3 itens, nao 1 dia');
assert.equal(pend.avaliacaoItens, 2, 'badge avaliacao itens');
console.log('OK pendencias itens', pend.bifurcacaoItens, pend.avaliacaoItens);

// lab publish -> versions -> latest (store.set faltava)
const htmlLab = '<html><head><title>lab</title></head><body>' + 'x'.repeat(1200) + '</body></html>';
const pub = await req('/lab/publish', { date: '2026-12-29', version: 29, html: htmlLab });
assert.equal(pub.status, 200, 'lab publish');
const vers = await (await req('/lab/versions')).json();
assert.equal(vers.latest.version, 29, 'lab versions latest v29');
const lat = await (await req('/lab/latest')).json();
assert(lat.html.includes('lab'), 'lab latest html');
console.log('OK lab publish/versions/latest v29');

// solucao: exibida = prova selada; perdeu encerra; totalLances certo
const cena = { a: [{x:0,y:0},{x:1,y:1},{x:2,y:2}], d: [{x:3,y:3},{x:4,y:4},{x:5,y:5}], b: {x:0,y:0} };
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const desafios = Array.from({ length: 5 }, (_, i) => ({
  name: 'Desafio ' + (i + 1), s: cena,
  solucao: { gol: false, nota: 900, perdeu: true,
    orders: [{ t: 'passe', marca: 'exibida-velha' }, { t: 'chute' }, { t: 'passe' }],
    ordens: ['velha 1', 'velha 2', 'velha 3'] },
  prova: { hash: 'hash' + i,
    orders: [{ t: 'passe', marca: 'prova' }, { t: 'chute', fim: 'perdeu' }, { t: 'passe', marca: 'depois-do-fim' }],
    ordens: ['prova 1', 'prova 2 perdeu'] } }));
const post = await req('/thor-desafios/postar', { date: hoje, desafios });
assert.equal(post.status, 201, 'postar desafios ' + post.status);
const fb = await req('/thor-desafios/feedback',
  { date: hoje, desafio: 1, ratingValue: 3, stars: 3, comment: 'teste' });
assert([200, 201].includes(fb.status), 'feedback solucao ' + fb.status);
const sol = await (await req('/thor-desafios?date=' + hoje)).json();
const d1 = sol.desafios[0];
assert.equal(d1.solucao.fonteOrdens, 'prova-selada', 'solucao fonte prova selada');
assert.equal(d1.solucao.orders[0].marca, 'prova', 'exibida = prova, nao velha');
assert.equal(d1.solucao.orders.length, 2, 'perdeu encerra, nao continua');
assert.equal(d1.solucao.totalLances, 2, 'totalLances certo');
assert.equal(sol.ehFuturo, false, 'hoje nao eh futuro');
console.log('OK solucao prova selada/perdeu/total');

for (const cmd of ['node scripts/test-1000.mjs',
  'node --check main.js', 'node --check public/community-challenges.js',
  'node --check netlify/functions/thor-review.mjs',
  'node --check thor-human-review/server/core.mjs']) {
  execSync(cmd, { stdio: 'pipe' }); console.log('OK', cmd);
}
console.log('test-final PATCH-FINAL OK');

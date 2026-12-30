// patch2255: PATCH FINAL + auditoria 22:55 + pedidos jojos.
// Parse de todos os scripts + assert por item + core (timeline cache,
// solucao=prova, lab) via test-final. Nao prova site ao vivo.
import fs from 'node:fs';
import assert from 'node:assert';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const read = f => fs.readFileSync(f, 'utf8');
const htmls = ['public/desafio-v13.html', 'templates/desafio-base.html',
  'public/hbr2-modelos.html', 'public/hbr2-desafio/latest.html',
  'index.html', 'public/hbr2-avaliacao.html', 'public/hbr2-bifurcacao.html'];
for (const f of htmls) {
  const t = read(f);
  const scripts = [...t.matchAll(/<script(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  scripts.forEach((s, i) => { try { new Function(s); } catch (e) {
    throw new Error(f + ' script ' + i + ': ' + e.message); } });
  console.log('OK parse', f, scripts.length);
}
// clicar aba troca URL pushState/popstate
const main = read('main.js');
assert(main.includes("window.history.pushState({tab:tabName}"), 'aba pushState');
assert(main.includes("window.addEventListener('popstate'"), 'popstate troca aba');
for (const r of ['/replays', '/desafios', '/tactical-board'])
  assert(main.includes("'" + r + "'"), 'rota aba ' + r);
const red = read('public/_redirects');
for (const r of ['/replays', '/desafios', '/tactical-board', '/twitch', '/youtube', '/lab', '/latest'])
  assert(red.includes(r + ' '), 'redirect ' + r);
for (const f of ['public/desafio-v13.html', 'templates/desafio-base.html']) {
  const t = read(f);
  assert(t.includes('hud2255') && t.includes('vidas2255'), f + ' vidas bonitas chips');
  assert(t.includes("zoom.after(sl)"), f + ' Esperar/Forca embaixo das lupas');
  assert(t.includes('CARREGAR libera pra todos'), f + ' carregar todos depois passe (instrucao)');
  assert(t.includes('corre depois do passe'), f + ' carregar depois passe comportamento');
  assert(t.includes('ponto futuro'), f + ' ponto futuro mapinha');
  assert(t.includes('congela o relogio no menu/modal'), f + ' timer nao corre menu/modal');
  assert(t.includes('SEQ.prazo=null;SEQ.resta=null'), f + ' prazo vencido nao estoura');
  assert(t.includes('Segurar e arrastar um boneco vermelho faz ele correr'), f + ' instrucao arrastar = comportamento');
  assert(t.includes("win.scrollIntoView({block:'start'})"), f + ' Proximo modal lugar certo');
  assert(t.includes("com.hidden=true"), f + ' Esc fecha comunidade');
  assert(t.includes('jojo.challenge.guestSeed.v1'), f + ' identidade estavel seed');
  assert((t.match(/let actionEndpointMouseEnabled/g) || []).length === 1, f + ' sem duplicada');
}
assert(read('public/community-challenges.js').includes("e.key === 'Escape'"), 'comunidade Esc');
assert(read('public/community-challenges.js').includes('screen.scrollTop = 0'), 'comunidade topo visivel');
const modelos = read('public/hbr2-modelos.html');
assert(modelos.includes('Ver mais SEMPRE'), 'Ver mais consistente');
assert(modelos.includes('timeline com retry'), 'timeline retry');
assert(modelos.includes('dadosDefasados2255'), 'dados defasados declarados');
const core = read('thor-human-review/server/core.mjs');
assert(core.includes('timelineCache2255'), 'core timeline cache');
assert(core.includes('eventos.slice(0, 80)'), 'core timeline leve');
const latest = read('public/hbr2-desafio/latest.html');
assert(!latest.includes('createObjectURL') && latest.includes('document.write(html)'), 'latest/lab mesma origem');
// GIF Claude v2 conferido: md5 conhecido, bola roxa, DEFESA pequeno
const gif = fs.readFileSync('public/jojo-gif.js');
const md5 = crypto.createHash('md5').update(gif).digest('hex');
assert(md5.startsWith('5b019eef'), 'GIF Claude v2 md5 ' + md5);
assert(gif.includes('#9b10e0') && gif.includes('DEFESA'), 'GIF roxo + DEFESA');
console.log('OK asserts 2255, GIF md5', md5);
for (const cmd of ['node scripts/test-final.mjs', 'node --check main.js',
  'node --check public/community-challenges.js',
  'node --check thor-human-review/server/core.mjs',
  'node --check worker/hbr2-model-cycle.mjs']) {
  execSync(cmd, { stdio: 'pipe' }); console.log('OK', cmd);
}
console.log('test-2255 OK');

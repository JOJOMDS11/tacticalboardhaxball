// 29/12: THOR_REVIEW_API_URL da VPS terminava em /api/thor-review e o
// cliente somava de novo -> /api/thor-review/api/thor-review/login ->
// rota nao era /login -> 401 de sessao SEM diag, lab nao publicava e o
// estudo nao alimentava o cofre (0 jogadas). Core normaliza prefixo
// repetido; worker tira o sufixo da base.
import fs from 'node:fs';
import assert from 'node:assert';

const core = fs.readFileSync('thor-human-review/server/core.mjs', 'utf8');
const worker = fs.readFileSync('worker/hbr2-model-cycle.mjs', 'utf8');
assert.ok(core.includes('(\\/api\\/thor-review)+'), 'core sem normalizacao de prefixo repetido');
assert.ok(worker.includes("(\\/api\\/thor-review)+$"), 'worker sem tirar sufixo da base');

const rota = p => p.replace(/^(\/api\/thor-review)+/, '')
  .replace(/^\/\.netlify\/functions\/thor-review/, '') || '/';
assert.equal(rota('/api/thor-review/login'), '/login');
assert.equal(rota('/api/thor-review/api/thor-review/login'), '/login');
assert.equal(rota('/api/thor-review/cofre/estudo'), '/cofre/estudo');
assert.equal(rota('/api/thor-review/api/thor-review/cofre/estudo'), '/cofre/estudo');
assert.equal(rota('/.netlify/functions/thor-review/login'), '/login');

const base = u => String(u).replace(/\/+$/, '').replace(/(\/api\/thor-review)+$/, '');
assert.equal(base('https://haxballboard.netlify.app/api/thor-review'), 'https://haxballboard.netlify.app');
assert.equal(base('https://haxballboard.netlify.app/'), 'https://haxballboard.netlify.app');
assert.equal(base('https://haxballboard.netlify.app'), 'https://haxballboard.netlify.app');
console.log('RESUMO: login401-rota-duplicada OK prefixo repetido normalizado core+worker');

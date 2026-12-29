// Login adm 401 com senhas "iguais": hash do registro adm sombreava o
// env e espaco colado no painel virava senha diferente. Sem segredo real.
import assert from 'node:assert';
import { createHandler, hashPassword } from '../thor-human-review/server/core.mjs';
const SENHA_ENV = 'senha-env-do-adm-123';
const SENHA_HASH = 'senha-do-registro-adm-456';
const dados = new Map();
dados.set('evaluators/avaliador-1/000001.json', { reviewerId: 'avaliador-1', slot: 1,
  name: 'jojos', active: true, passwordHash: await hashPassword(SENHA_HASH) });
const store = { get: async k => dados.get(k) ?? null,
  list: async p => [...dados.keys()].filter(k => k.startsWith(p)).sort(),
  setNew: async (k, v) => { if (dados.has(k)) return false; dados.set(k, v); return true; },
  set: async (k, v) => { dados.set(k, v); return true; },
  delete: async k => dados.delete(k) };
const handler = createHandler({ store, env: {
  THOR_REVIEW_PASSWORD_1: '  ' + SENHA_ENV + ' \n', // colada com espaco no painel
  THOR_REVIEW_PASSWORD_2: 'senha-do-kun-789012',
  THOR_REVIEW_SESSION_SECRET: 's'.repeat(40) } });
const login = async password => handler(new Request('https://x/api/thor-review/login',
  { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password }) }));
assert.equal((await login(SENHA_ENV)).status, 200, 'env vale mesmo com hash no registro');
assert.equal((await login(SENHA_HASH)).status, 200, 'hash continua valendo');
const errada = await login('senha-errada-000000');
assert.equal(errada.status, 401, 'errada segue 401');
const corpo = await errada.json();
assert.equal(corpo.diag.fonteEsperada, 'hash+env', 'diag sem segredo');
assert.equal(corpo.diag.envConfigurada, true);
console.log('RESUMO: login401-diag OK env+hash aceitos, trim painel, diag sem segredo');

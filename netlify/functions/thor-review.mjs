// API privada da avaliação humana do THOR.
// Persistência: Netlify Blobs (armazenamento privado, fora do site público
// e fora do Git). Registros são append-only; única exceção: adm apagar o
// conjunto legado de teste da bifurcação (votos/histórico nunca apagam).
//
// Token do Blobs expirado (29/12/2026, alerta nativo na tela do avaliador):
// o getStore era criado UMA vez na carga do módulo e o token cacheado
// expirava; o retry do core repetia no mesmo store morto. Agora cada
// tentativa cria um getStore fresco (token renovado) e erro de token
// tenta de novo uma vez aqui dentro. setNew continua onlyIfNew, então
// repetir escrita não duplica registro; quem confirma envio continua
// sendo o recibo do core relendo a gravação.
import { getStore } from '@netlify/blobs';
import { createHandler } from '../../thor-human-review/server/core.mjs';

const TOKEN_RE = /netlify blobs|failed to decode token|token expired/i;
const AMIGAVEL = 'Servidor renovando o acesso — tenta de novo em instantes. Nada foi perdido.';

async function comStore(fn) {
  try {
    return await fn(getStore({ name: 'thor-human-review', consistency: 'strong' }));
  } catch (error) {
    if (!TOKEN_RE.test(String(error?.message || error))) throw error;
    // Token renovado: store novo, uma tentativa só.
    return fn(getStore({ name: 'thor-human-review', consistency: 'strong' }));
  }
}

function blobStore() {
  return {
    async get(key) { return comStore(store => store.get(key, { type: 'json' })); },
    async setNew(key, value) {
      const result = await comStore(store => store.setJSON(key, value, { onlyIfNew: true }));
      return result.modified;
    },
    async set(key, value) { await comStore(store => store.setJSON(key, value)); return true; },
    async list(prefix) {
      const { blobs } = await comStore(store => store.list({ prefix }));
      return blobs.map(b => b.key).sort();
    },
    // Único delete do sistema: conjunto legado de teste da bifurcação,
    // só adm com confirmação da data (ver core.mjs). Histórico/votos ficam.
    async delete(key) { await comStore(store => store.delete(key)); return true; }
  };
}

const handlerCore = createHandler({
  store: blobStore(),
  env: {
    THOR_REVIEW_PASSWORD_1: process.env.THOR_REVIEW_PASSWORD_1,
    THOR_REVIEW_PASSWORD_2: process.env.THOR_REVIEW_PASSWORD_2,
    THOR_REVIEW_PASSWORD_3: process.env.THOR_REVIEW_PASSWORD_3,
    THOR_REVIEW_PASSWORD_4: process.env.THOR_REVIEW_PASSWORD_4,
    THOR_REVIEW_PASSWORD_5: process.env.THOR_REVIEW_PASSWORD_5,
    THOR_REVIEW_SESSION_SECRET: process.env.THOR_REVIEW_SESSION_SECRET
  }
});

// Última barreira: se mesmo com retry o token falhar, a resposta nunca
// leva o texto cru do Blobs pro avaliador. Leitura (GET) repete uma vez
// silenciosa; envio (POST) NUNCA reenvia no escuro — devolve erro
// amigável sem recibo e o rascunho fica intacto na página.
async function handler(request, context) {
  const metodo = String(request.method || 'GET').toUpperCase();
  let response = await handlerCore(request, context);
  if (response.ok) return response;
  let erro = '';
  try { erro = String((await response.clone().json())?.error || ''); } catch {}
  if (!TOKEN_RE.test(erro)) return response;
  if (metodo === 'GET') {
    await new Promise(resolve => setTimeout(resolve, 600));
    response = await handlerCore(request, context);
    if (response.ok) return response;
    try { erro = String((await response.clone().json())?.error || ''); } catch {}
    if (!TOKEN_RE.test(erro)) return response;
  }
  return new Response(JSON.stringify({ error: AMIGAVEL, code: 'token_renovando' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' }
  });
}

export default handler;
export const config = { path: '/api/thor-review/*' };

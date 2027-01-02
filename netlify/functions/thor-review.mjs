import { filtrarRespostaApi } from '../../thor-human-review/server/mente-free.mjs';
// API privada da avaliação humana do THOR.
// Persistência: Netlify Blobs (armazenamento privado, fora do site público
// e fora do Git). Registros são append-only; única exceção: adm apagar o
// conjunto legado de teste da bifurcação (votos/histórico nunca apagam).
import { getStore } from '@netlify/blobs';
import { createHandler } from '../../thor-human-review/server/core.mjs';

function blobStore() {
  // blobs-fix0105: getStore NOVO a cada operacao (contexto/token fresco
  // da invocacao). Cachear no load = token expirado na instancia quente.
  const store = () => getStore({ name: 'thor-human-review', consistency: 'strong' });
  return {
    async get(key) { return store().get(key, { type: 'json' }); },
    // PATCH-FINAL: faltava set — publicar lab/versions/latest quebrava
    // com "store.set is not a function" e o latest dizia nao publicado.
    async set(key, value) { await store().setJSON(key, value); return true; },
    async setNew(key, value) {
      const result = await store().setJSON(key, value, { onlyIfNew: true });
      return result.modified;
    },
    async list(prefix) {
      const { blobs } = await store().list({ prefix });
      return blobs.map(b => b.key).sort();
    },
    // Único delete do sistema: conjunto legado de teste da bifurcação,
    // só adm com confirmação da data (ver core.mjs). Histórico/votos ficam.
    async delete(key) { await store().delete(key); return true; }
  };
}

const handler = createHandler({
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


// THOR sem preset: filtra preset/coordenada/ID de toda resposta da API.
const handlerCru = handler;
async function handlerFree(req, ctx) {
  const res = await handlerCru(req, ctx);
  try {
    const tipo = res.headers.get('content-type') || '';
    if (!tipo.includes('application/json')) return res;
    const dados = await res.clone().json();
    const caminho = new URL(req.url).pathname;
    return new Response(JSON.stringify(filtrarRespostaApi(caminho, dados)),
      { status: res.status, headers: res.headers });
  } catch { return res; }
}
export default handlerFree;

export const config = { path: '/api/thor-review/*' };

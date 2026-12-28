// API privada da avaliação humana do THOR.
// Persistência: Netlify Blobs (armazenamento privado, fora do site público
// e fora do Git). Registros são append-only; nenhuma rota apaga histórico.
import { getStore } from '@netlify/blobs';
import { createHandler } from '../../thor-human-review/server/core.mjs';

function blobStore() {
  const store = getStore({ name: 'thor-human-review', consistency: 'strong' });
  return {
    async get(key) { return store.get(key, { type: 'json' }); },
    async setNew(key, value) {
      const result = await store.setJSON(key, value, { onlyIfNew: true });
      return result.modified;
    },
    async list(prefix) {
      const { blobs } = await store.list({ prefix });
      return blobs.map(b => b.key).sort();
    }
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

export default handler;
export const config = { path: '/api/thor-review/*' };

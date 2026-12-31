// Laboratorio privado do THOR servido dos Blobs, SO adm (jojos).
// Worker/VPS publica via POST /api/thor-review/lab/publish (sem token
// GitHub); aqui /hbr2-desafio/<data>-v<n>.html, latest.html e
// versions.json saem do blob.
//
// Conserto 29/12/2026: funcao serverless NAO tem context.next()
// (crash "context.next is not implemented in serverless functions"
// no latest). Nada aqui chama context.next: sem blob = 404 adm,
// versions.json = JSON vazio/ultima conhecida, nunca 502.
import { readSession } from '../../thor-human-review/server/core.mjs';

function cookie(request, name) {
  for (const item of String(request.headers.get('cookie') || '').split(';')) {
    const i = item.indexOf('=');
    if (i >= 0 && item.slice(0, i).trim() === name) return item.slice(i + 1).trim();
  }
  return '';
}
export async function admSessao(request, env = process.env) {
  const secret = env.THOR_REVIEW_SESSION_SECRET;
  if (secret) {
    const me = await readSession(cookie(request, 'thor_review_session'), secret);
    if (me?.role === 'owner') return true;
  }
  const dashSecret = env.HBR2_DASHBOARD_SESSION_SECRET || secret;
  const token = cookie(request, 'jojo_hbr2_dashboard_session');
  if (!dashSecret || !token || token.length > 2048) return false;
  try {
    const [payload, sig] = token.split('.');
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (data.expiresAt <= now || data.expiresAt - data.issuedAt !== 12 * 60 * 60) return false;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(dashSecret),
      { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('HMAC', key,
      Buffer.from(sig, 'base64url'), new TextEncoder().encode(payload));
  } catch { return false; }
}
const HEADERS = { 'Cache-Control': 'no-store, private',
  'X-Robots-Tag': 'noindex, nofollow' };
const negado = () => new Response(
  '<!doctype html><meta charset="utf-8"><title>Laboratório privado</title>' +
  '<p>Laboratório privado do THOR: entra como jojos (adm) em ' +
  '<a href="/hbr2-modelos.html">Modelos</a> e abre de novo.</p>',
  { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', ...HEADERS } });
const naoAchado = file => new Response(
  '<!doctype html><meta charset="utf-8"><title>Laboratório privado</title>' +
  '<p>Essa versão do laboratório ainda não foi publicada no site (' +
  file + '). Publica pela VPS (publicar-lab) e abre de novo.</p>',
  { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', ...HEADERS } });
const jsonVersions = (idx, fonte) => Response.json(
  { schemaVersion: 1, latest: idx?.latest || null,
    items: Array.isArray(idx?.items) ? idx.items : [],
    fonte: fonte || idx?.fonte || 'blobs' },
  { headers: HEADERS });

export function createLabHandler({ getStoreImpl, admImpl } = {}) {
  return async function handler(request) {
    const url = new URL(request.url);
    let file = url.pathname.replace(/^\/hbr2-desafio\//, '');
    if(file==='latest'||file==='')file='latest.html';else if(/^[0-9-]+-v[0-9]+$/.test(file))file+='.html';const dated = file.match(/^(\d{4}-\d{2}-\d{2})-v(\d+)\.html$/);
    if (!dated && file !== 'latest.html' && file !== 'versions.json')
      return naoAchado(file);
    // versions.json NUNCA 502: indice e so metadado; blob vazio/erro
    // cai em JSON vazio 200 — Modelos nao quebra.
    if (file === 'versions.json') {
      try {
        const store = await getStoreImpl();
        const idx = await store.get('lab/versions.json', { type: 'json' });
        if (idx?.items?.length) return jsonVersions(idx, 'blobs');
        if (idx) return jsonVersions(idx, 'blobs-vazio');
      } catch { /* fallback abaixo */ }
      return jsonVersions(null, 'fallback-vazio');
    }
    try {
      if (!(await admImpl(request))) return negado();
      const store = await getStoreImpl();
      const key = dated ? 'lab/html/' + dated[1] + '-v' + dated[2] + '.json'
        : 'lab/latest.json';
      const rec = await store.get(key, { type: 'json' });
      if (rec?.html) return new Response(rec.html, { headers: {
        'Content-Type': 'text/html; charset=utf-8', ...HEADERS } });
    } catch { /* 404 honesto abaixo, sem crash */ }
    return naoAchado(file);
  };
}

export default async function handler(request) {
  const { getStore } = await import('@netlify/blobs');
  return createLabHandler({
    getStoreImpl: async () =>
      getStore({ name: 'thor-human-review', consistency: 'strong' }),
    admImpl: req => admSessao(req)
  })(request);
}
export const config = { path: '/hbr2-desafio/*' };

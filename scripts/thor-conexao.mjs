// Conexão VPS -> site (respostas da avaliação/bifurcação).
// BRECHA fechada: cookie do adm expira em 12h, então timer das 04:00 com
// THOR_OWNER_COOKIE morria no dia seguinte em silêncio. Agora o script
// LOGA na hora com THOR_OWNER_PASSWORD (só no arquivo de ambiente da VPS,
// chmod 600, nunca no chat/Git) e pega cookie fresco a cada rodada.
// THOR_OWNER_COOKIE continua aceito como reserva. Falha = erro alto.
import fs from 'node:fs';

export function loadThorEnv() {
  for (const file of ['/opt/jojo-hbr2-agent/thor-schedule.env',
    'thor-schedule.env', '/etc/thor-schedule.env']) {
    try {
      for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        const m = line.match(/^\s*(?:export\s+)?([A-Z_]+)=(.*)$/);
        if (m && !process.env[m[1]])
          process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
      }
    } catch { /* arquivo opcional */ }
  }
}
loadThorEnv();

export const thorBase = () => (process.env.THOR_API_BASE ||
  'https://haxballboard.netlify.app/api/thor-review').replace(/\/$/, '');

let cookieCache = null;
export async function thorCookie() {
  if (cookieCache) return cookieCache;
  const password = process.env.THOR_OWNER_PASSWORD;
  if (password) {
    const res = await fetch(thorBase() + '/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slot: '1', password }),
      signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error('Login no site falhou (' + res.status +
      '): confere THOR_OWNER_PASSWORD no thor-schedule.env da VPS.');
    cookieCache = (res.headers.get('set-cookie') || '').split(';')[0];
    if (!cookieCache) throw new Error('Site não devolveu cookie de sessão.');
    return cookieCache;
  }
  if (process.env.THOR_OWNER_COOKIE) {
    cookieCache = process.env.THOR_OWNER_COOKIE;
    return cookieCache;
  }
  throw new Error('Sem conexão configurada: falta THOR_OWNER_PASSWORD ' +
    'em /opt/jojo-hbr2-agent/thor-schedule.env (chmod 600, nunca no chat).');
}

export async function thorApi(path, { method = 'GET', body } = {}) {
  const res = await fetch(thorBase() + path, {
    method,
    headers: { 'Content-Type': 'application/json', Cookie: await thorCookie() },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000) });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* mantém texto */ }
  if (!res.ok) throw new Error('Site respondeu ' + res.status + ' em ' +
    path + ': ' + (data?.error || text.slice(0, 300)));
  return data;
}

// Public GET for posts; admin writes require a server-validated password and
// a short-lived Secure, HttpOnly, SameSite=Strict session cookie.
const crypto = require('crypto');
const fs = require('fs').promises;

const POSTS_FILE = process.env.POSTS_STORE_PATH || '/tmp/posts.json';
const SESSION_COOKIE = '__Host-jojo_posts_admin';
const SESSION_TTL_SECONDS = 30 * 60;
const DEFAULT_ADMIN_ORIGINS = [
  'https://haxballboard.netlify.app',
  'https://tacticalboardhaxball.netlify.app'
];
const ALLOWED_ADMIN_ORIGINS = new Set(
  String(process.env.POSTS_ADMIN_ALLOWED_ORIGINS || DEFAULT_ADMIN_ORIGINS.join(','))
    .split(',')
    .map(value => value.trim())
    .filter(value => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'https:' && parsed.origin === value;
      } catch (_) {
        return false;
      }
    })
);
const loginAttempts = new Map();
const postAttempts = new Map();

const INITIAL_POSTS = [
  {
    tipo: 'video',
    titulo: 'Bem-vindos ao Haxball!',
    conteudo: '',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
  },
  {
    tipo: 'tutorial',
    titulo: 'Como usar o quadro tático',
    conteudo: 'Este quadro permite desenhar táticas, mover jogadores e salvar suas táticas.',
    url: ''
  }
];

function header(event, name) {
  const headers = event.headers || {};
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name.toLowerCase());
  return entry ? String(entry[1] || '') : '';
}

function clientIp(event) {
  // Netlify provides this platform-controlled header. Do not trust
  // client-supplied X-Forwarded-For values for authentication throttling.
  const direct = header(event, 'x-nf-client-connection-ip');
  return /^[0-9a-f:.]{3,64}$/i.test(direct) ? direct : 'unknown';
}

function consumeLimit(map, key, limit, windowMs) {
  const now = Date.now();
  const current = map.get(key);
  if (!current || now - current.startedAt >= windowMs) {
    map.set(key, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  if (map.size > 2000) {
    for (const [entryKey, value] of map) {
      if (now - value.startedAt >= windowMs) map.delete(entryKey);
    }
  }
  return true;
}

function response(statusCode, value, extraHeaders = {}) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      ...extraHeaders
    },
    body: JSON.stringify(value)
  };
}

function parseBody(event) {
  const raw = String(event.body || '');
  const decoded = event.isBase64Encoded ? Buffer.from(raw, 'base64').toString('utf8') : raw;
  try {
    const parsed = JSON.parse(decoded || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (_) {
    return {};
  }
}

function secretMatches(supplied, expected) {
  if (!supplied || !expected) return false;
  const a = Buffer.from(String(supplied), 'utf8');
  const b = Buffer.from(String(expected), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function sessionSignature(expiry, secret) {
  return crypto.createHmac('sha256', secret)
    .update('jojo-posts-admin-session:v1:' + expiry)
    .digest('hex');
}

function makeSessionCookie(secret) {
  const expiry = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const value = expiry + '.' + sessionSignature(expiry, secret);
  return SESSION_COOKIE + '=' + value +
    '; Path=/; Max-Age=' + SESSION_TTL_SECONDS +
    '; HttpOnly; Secure; SameSite=Strict';
}

function clearSessionCookie() {
  return SESSION_COOKIE + '=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict';
}

function hasAdminSession(event, secret) {
  const cookies = header(event, 'cookie').split(';').map(item => item.trim());
  const prefix = SESSION_COOKIE + '=';
  const item = cookies.find(cookie => cookie.startsWith(prefix));
  if (!item) return false;
  const value = item.slice(prefix.length);
  const match = value.match(/^(\d{10})\.([a-f0-9]{64})$/);
  if (!match) return false;
  const expiry = Number(match[1]);
  const now = Math.floor(Date.now() / 1000);
  if (expiry <= now || expiry > now + SESSION_TTL_SECONDS + 60) return false;
  const expected = Buffer.from(sessionSignature(expiry, secret), 'hex');
  const supplied = Buffer.from(match[2], 'hex');
  return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
}

function originAllowed(event) {
  const origin = header(event, 'origin');
  return Boolean(origin && ALLOWED_ADMIN_ORIGINS.has(origin));
}

async function getPosts() {
  try {
    const data = await fs.readFile(POSTS_FILE, 'utf8');
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) ? parsed.slice(-500) : INITIAL_POSTS;
  } catch (_) {
    await savePosts(INITIAL_POSTS);
    return INITIAL_POSTS;
  }
}

async function savePosts(posts) {
  await fs.writeFile(POSTS_FILE, JSON.stringify(posts.slice(-500), null, 2), { mode: 0o600 });
}

function validatePost(body) {
  const tipo = String(body.tipo || '');
  const titulo = String(body.titulo || '').trim();
  const conteudo = String(body.conteudo || '').trim();
  const url = String(body.url || '').trim();
  if (!['video', 'tutorial'].includes(tipo)) return { error: 'Tipo de conteúdo inválido.' };
  if (!titulo || titulo.length > 200 || /[\u0000-\u001f\u007f]/.test(titulo)) return { error: 'Informe um título válido de até 200 caracteres.' };
  if (conteudo.length > 5000) return { error: 'O conteúdo ultrapassa 5.000 caracteres.' };
  if (url.length > 500) return { error: 'A URL ultrapassa 500 caracteres.' };
  if (tipo === 'video' && !url) return { error: 'Informe a URL do vídeo.' };
  if (url) {
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
        return { error: 'Use uma URL HTTP ou HTTPS válida, sem credenciais.' };
      }
    } catch (_) {
      return { error: 'URL inválida.' };
    }
  }
  return { value: { tipo, titulo, conteudo, url, id: Date.now() + '-' + crypto.randomBytes(6).toString('hex') } };
}

exports.handler = async function handler(event) {
  const method = String(event.httpMethod || 'GET').toUpperCase();
  const origin = header(event, 'origin');

  if (method === 'OPTIONS') {
    if (!originAllowed(event)) return response(403, { success: false, error: 'Origem não autorizada.' });
    return {
      statusCode: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Credentials': 'true',
        'Vary': 'Origin',
        'Cache-Control': 'no-store'
      },
      body: ''
    };
  }

  if (method === 'GET') {
    const posts = await getPosts();
    const tipo = event.queryStringParameters?.tipo;
    const filtered = tipo ? posts.filter(post => post.tipo === tipo) : posts;
    const cors = origin && ALLOWED_ADMIN_ORIGINS.has(origin)
      ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' }
      : {};
    return response(200, filtered, cors);
  }

  if (method !== 'POST') {
    return response(405, { success: false, error: 'Método não permitido.' }, { Allow: 'GET, POST, OPTIONS' });
  }

  if (!originAllowed(event)) {
    return response(403, { success: false, error: 'Origem não autorizada.' });
  }

  const body = parseBody(event);
  const action = String(body.action || 'create');
  const secret = String(process.env.POSTS_ADMIN_SECRET || '');
  if (!secret || secret.length < 32) {
    return response(503, { success: false, error: 'A autenticação administrativa não está configurada corretamente no servidor.' });
  }

  if (action === 'login') {
    const ip = clientIp(event);
    if (!consumeLimit(loginAttempts, ip, 6, 15 * 60 * 1000)) {
      return response(429, { success: false, error: 'Muitas tentativas de acesso. Aguarde 15 minutos.' });
    }
    if (!secretMatches(body.password, secret)) {
      return response(401, { success: false, error: 'Senha incorreta.' });
    }
    loginAttempts.delete(ip);
    return response(200, { success: true }, {
      'Set-Cookie': makeSessionCookie(secret),
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Vary': 'Origin'
    });
  }

  if (action === 'logout') {
    return response(200, { success: true }, {
      'Set-Cookie': clearSessionCookie(),
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Vary': 'Origin'
    });
  }

  if (!hasAdminSession(event, secret)) {
    return response(401, { success: false, error: 'Sessão administrativa ausente ou expirada.' });
  }

  if (!consumeLimit(postAttempts, clientIp(event), 20, 60 * 1000)) {
    return response(429, { success: false, error: 'Muitas publicações em sequência. Aguarde um minuto.' });
  }

  const validated = validatePost(body);
  if (validated.error) return response(400, { success: false, error: validated.error });

  const posts = await getPosts();
  if (posts.length >= 500) return response(409, { success: false, error: 'O limite de 500 publicações foi atingido.' });
  posts.push(validated.value);
  await savePosts(posts);

  return response(200, { success: true, id: validated.value.id });
};

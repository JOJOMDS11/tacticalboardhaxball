// Netlify Function: registra visitas no Google Sheets sem expor o segredo ao navegador.
const { createHmac } = require('node:crypto');

const ALLOWED_ORIGINS = new Set([
  'https://haxballboard.netlify.app',
  'https://tacticalboardhaxball.netlify.app'
]);

// Best-effort per-function-instance protection; serverless instances do not share memory.
const VISIT_WINDOW_MS = 60_000;
const MAX_VISITS_PER_IP = 30;
const MAX_RATE_LIMIT_ENTRIES = 5_000;
const visitRateLimits = new Map();

function allowVisit(ip, now = Date.now()) {
  const key = String(ip || 'unknown');
  for (const [entryKey, entry] of visitRateLimits) {
    if (now - entry.startedAt >= VISIT_WINDOW_MS) visitRateLimits.delete(entryKey);
  }
  let entry = visitRateLimits.get(key);
  if (!entry) {
    if (visitRateLimits.size >= MAX_RATE_LIMIT_ENTRIES) return false;
    entry = { startedAt: now, count: 0 };
    visitRateLimits.set(key, entry);
  }
  if (entry.count >= MAX_VISITS_PER_IP) return false;
  entry.count += 1;
  return true;
}

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.has(origin) ? origin : 'https://haxballboard.netlify.app';
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
    'Cache-Control': 'no-store'
  };
}

function readRuntimeConfig() {
  const secret = String(process.env.GOOGLE_SHEETS_SHARED_SECRET || '').trim();
  const scriptUrl = String(process.env.GOOGLE_SHEETS_WEB_APP_URL || '').trim();
  const webAppUrlConfigured = Boolean(scriptUrl);
  const webAppUrlLooksValid = /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec(?:\?.*)?$/.test(scriptUrl);
  const sharedSecretConfigured = Boolean(secret);
  const sharedSecretLengthValid = secret.length >= 32;
  return {
    secret,
    scriptUrl,
    diagnostics: {
      webAppUrlConfigured,
      webAppUrlLooksValid,
      sharedSecretConfigured,
      sharedSecretLengthValid
    },
    ready: webAppUrlLooksValid && sharedSecretLengthValid
  };
}

// Analytics é best-effort: falha do Google Sheets nunca vira erro no
// navegador (nada de 502 no console nem "Erro" no contador). O motivo
// fica só no log da função, sem URL nem segredo.
function degraded(headers, reason) {
  console.warn('[gSheetsAnalytics] degraded:', reason);
  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({ success: false, degraded: true, count: null, error: 'Contador temporariamente indisponível.' })
  };
}

exports.handler = async function(event) {
  const origin = String(event.headers?.origin || event.headers?.Origin || '');
  const headers = corsHeaders(origin);

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  const config = readRuntimeConfig();

  // Diagnóstico seguro: informa apenas se as variáveis estão disponíveis,
  // nunca revela URL, segredo ou tamanho exato do segredo.
  if (event.httpMethod === 'GET' && event.queryStringParameters?.health === '1') {
    return {
      statusCode: config.ready ? 200 : 503,
      headers,
      body: JSON.stringify({
        success: config.ready,
        configuration: config.diagnostics
      })
    };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ success: false, error: 'Método não permitido.' }) };
  }
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return { statusCode: 403, headers, body: JSON.stringify({ success: false, error: 'Origem não permitida.' }) };
  }

  if (!config.ready) {
    // Diagnóstico continua no GET ?health=1 (503); o POST degrada em silêncio.
    return degraded(headers, 'config_incomplete');
  }

  try {
    const visitorIp = String(
      event.headers?.['x-nf-client-connection-ip'] ||
      event.headers?.['X-Nf-Client-Connection-Ip'] || ''
    ).trim();
    if (!allowVisit(visitorIp)) {
      return { statusCode: 429, headers, body: JSON.stringify({ success: false, error: 'Muitas visitas registradas deste endereço. Aguarde um minuto.' }) };
    }
    const visitorHash = visitorIp
      ? createHmac('sha256', config.secret).update(visitorIp).digest('hex')
      : '';

    const body = new URLSearchParams({
      secret: config.secret,
      event: 'visit',
      visitorHash
    });
    const response = await fetch(config.scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      redirect: 'follow',
      // Apps Script em cold start passa fácil de 5s; 8s evita timeout falso.
      signal: AbortSignal.timeout(8000)
    });
    const responseText = await response.text();

    if (!response.ok) return degraded(headers, 'upstream_status_' + response.status);
    if (responseText.trim().startsWith('<')) return degraded(headers, 'upstream_html');

    let data;
    try {
      data = JSON.parse(responseText);
    } catch (_) {
      return degraded(headers, 'upstream_invalid_json');
    }
    // success:false aqui costuma ser segredo divergente entre Netlify e
    // Apps Script (JOJO_ANALYTICS_SECRET) ou erro interno da planilha.
    if (!data.success) return degraded(headers, 'upstream_rejected');
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(data)
    };
  } catch (error) {
    return degraded(headers, error?.name === 'TimeoutError' ? 'upstream_timeout' : 'upstream_unreachable');
  }
};

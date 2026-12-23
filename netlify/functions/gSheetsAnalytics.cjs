// Netlify Function: registra visitas no Google Sheets sem expor o segredo ao navegador.
const { createHmac } = require('node:crypto');

const ALLOWED_ORIGINS = new Set([
  'https://haxballboard.netlify.app',
  'https://tacticalboardhaxball.netlify.app'
]);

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
    return {
      statusCode: 503,
      headers,
      body: JSON.stringify({
        success: false,
        error: 'Configuração do Google Sheets incompleta no Netlify.',
        configuration: config.diagnostics
      })
    };
  }

  try {
    const visitorIp = String(
      event.headers?.['x-nf-client-connection-ip'] ||
      event.headers?.['X-Nf-Client-Connection-Ip'] || ''
    ).trim();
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
      signal: AbortSignal.timeout(8000)
    });
    const responseText = await response.text();

    if (!response.ok || responseText.trim().startsWith('<')) {
      return { statusCode: 502, headers, body: JSON.stringify({ success: false, error: 'Falha ao registrar visita no Google Sheets.' }) };
    }

    let data;
    try {
      data = JSON.parse(responseText);
    } catch (_) {
      return { statusCode: 502, headers, body: JSON.stringify({ success: false, error: 'Resposta inválida do Google Sheets.' }) };
    }
    return {
      statusCode: data.success ? 200 : 502,
      headers,
      body: JSON.stringify(data)
    };
  } catch (_) {
    return { statusCode: 502, headers, body: JSON.stringify({ success: false, error: 'Não foi possível acessar o Google Sheets.' }) };
  }
};

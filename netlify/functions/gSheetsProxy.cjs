// Netlify Function: registra visitas no Google Sheets sem expor o segredo ao navegador.
const { createHmac } = require('node:crypto');
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzOuK6yD2pbaWnj95cTAG8OOI9Rv58ycTTOKnRtFa0w4cpMG0-wUcUvl590BvCQVSSs/exec';
const ALLOWED_ORIGINS = new Set([
  'https://haxballboard.netlify.app',
  'https://tacticalboardhaxball.netlify.app'
]);

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.has(origin) ? origin : 'https://haxballboard.netlify.app';
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
    'Cache-Control': 'no-store'
  };
}

exports.handler = async function(event) {
  const origin = String(event.headers?.origin || event.headers?.Origin || '');
  const headers = corsHeaders(origin);
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ success: false, error: 'Método não permitido.' }) };
  if (origin && !ALLOWED_ORIGINS.has(origin)) return { statusCode: 403, headers, body: JSON.stringify({ success: false, error: 'Origem não permitida.' }) };

  const secret = String(process.env.GOOGLE_SHEETS_SHARED_SECRET || '');
  if (secret.length < 32) return { statusCode: 503, headers, body: JSON.stringify({ success: false, error: 'Analytics ainda não configurado no servidor.' }) };

  try {
    // Este endpoint público só aceita o evento de visita. Salas são registradas
    // diretamente pelo servidor Node após a criação real da sala.
    const visitorIp = String(event.headers?.['x-nf-client-connection-ip'] || event.headers?.['X-Nf-Client-Connection-Ip'] || '').trim();
    const visitorHash = visitorIp
      ? createHmac('sha256', secret).update(visitorIp).digest('hex')
      : '';
    const body = new URLSearchParams({
      secret,
      event: 'visit',
      visitorHash
    });
    const response = await fetch(SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      redirect: 'follow',
      signal: AbortSignal.timeout(8000)
    });
    const text = await response.text();
    if (!response.ok || text.trim().startsWith('<')) {
      return { statusCode: 502, headers, body: JSON.stringify({ success: false, error: 'Falha ao registrar visita no Google Sheets.' }) };
    }
    let data;
    try { data = JSON.parse(text); } catch (_) {
      return { statusCode: 502, headers, body: JSON.stringify({ success: false, error: 'Resposta inválida do Google Sheets.' }) };
    }
    return { statusCode: data.success ? 200 : 502, headers, body: JSON.stringify(data) };
  } catch (_) {
    return { statusCode: 502, headers, body: JSON.stringify({ success: false, error: 'Não foi possível acessar o Google Sheets.' }) };
  }
};

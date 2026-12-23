// JOJO Haxball — Google Apps Script de analytics
// O Resumo é calculado em JavaScript, sem fórmulas do Google Sheets.
// Isso evita diferenças de idioma (CONT.SES/COUNTIFS) e separador (; / ,).
//
// Propriedade do script:
// JOJO_ANALYTICS_SECRET = o mesmo valor de GOOGLE_SHEETS_SHARED_SECRET
// configurado no Netlify e na VPS.

const JOJO_TIMEZONE = 'America/Sao_Paulo';
const JOJO_EVENTS_SHEET = 'Eventos';
const JOJO_COUNTER_SHEET = 'Contador';
const JOJO_SUMMARY_SHEET = 'Resumo';

function doGet() {
  // Não expõe os números de analytics publicamente pelo endereço /exec.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureAnalyticsSheets_(ss);
  ensureSummary_(ss);
  return jsonOutput_({ success: true });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const params = (e && e.parameter) || {};
    const expected = PropertiesService.getScriptProperties().getProperty('JOJO_ANALYTICS_SECRET') || '';
    const supplied = String(params.secret || '');
    if (expected.length < 32 || !constantTimeEquals_(expected, supplied)) {
      return jsonOutput_({ success: false, error: 'Não autorizado.' });
    }

    const eventName = String(params.event || '');
    if (eventName !== 'visit' && eventName !== 'room_created') {
      return jsonOutput_({ success: false, error: 'Evento inválido.' });
    }

    const visitorHash = String(params.visitorHash || '');
    if (visitorHash && !/^[a-f0-9]{64}$/i.test(visitorHash)) {
      return jsonOutput_({ success: false, error: 'Identificador inválido.' });
    }

    lock.waitLock(10000);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const events = ensureEventsSheet_(ss);
    const counter = ensureCounterSheet_(ss);

    events.appendRow([new Date(), eventName, visitorHash]);

    // Preserva o contador legado exatamente em Contador!A1.
    // A1 não recebe cabeçalho, não é movida para A2 e só soma visitas.
    let count = Number(counter.getRange('A1').getValue()) || 0;
    if (eventName === 'visit') {
      count += 1;
      counter.getRange('A1').setValue(count);
    }

    ensureSummary_(ss);
    return jsonOutput_({ success: true, count: count });
  } catch (error) {
    console.error('Erro no analytics JOJO:', error);
    return jsonOutput_({ success: false, error: 'Não foi possível registrar o evento.' });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

// Execute esta função manualmente no editor do Apps Script para corrigir
// imediatamente todos os valores da aba Resumo, sem registrar uma visita.
function atualizarResumo() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureAnalyticsSheets_(ss);
    ensureSummary_(ss);
    return 'Resumo atualizado com sucesso.';
  } finally {
    lock.releaseLock();
  }
}

function ensureAnalyticsSheets_(ss) {
  ensureEventsSheet_(ss);
  ensureCounterSheet_(ss);
}

function ensureEventsSheet_(ss) {
  let sheet = ss.getSheetByName(JOJO_EVENTS_SHEET);
  if (!sheet) sheet = ss.insertSheet(JOJO_EVENTS_SHEET);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, 3).setValues([['Data/hora', 'Evento', 'Visitante anônimo']]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function ensureCounterSheet_(ss) {
  let sheet = ss.getSheetByName(JOJO_COUNTER_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(JOJO_COUNTER_SHEET);
    sheet.getRange('A1').setValue(0);
  }
  return sheet;
}

function getOrCreateSummarySheet_(ss) {
  let sheet = ss.getSheetByName(JOJO_SUMMARY_SHEET);
  if (!sheet) sheet = ss.insertSheet(JOJO_SUMMARY_SHEET);
  return sheet;
}

function ensureSummary_(ss) {
  // Garante Eventos antes de ler os registros.
  ensureEventsSheet_(ss);
  const counter = ensureCounterSheet_(ss);
  const events = ss.getSheetByName(JOJO_EVENTS_SHEET);
  const summary = getOrCreateSummarySheet_(ss);

  const lastRow = events.getLastRow();
  const data = lastRow >= 2
    ? events.getRange(2, 1, lastRow - 1, 3).getValues()
    : [];

  const todayKey = dateKey_(new Date());
  const weekStartKey = shiftDateKey_(todayKey, -6);
  const monthStartKey = shiftDateKey_(todayKey, -29);

  const stats = {
    visitsTotal: Number(counter.getRange('A1').getValue()) || 0,
    visitsToday: 0,
    visits7: 0,
    visits30: 0,
    uniqueAll: new Set(),
    uniqueToday: new Set(),
    unique7: new Set(),
    unique30: new Set(),
    roomsTotal: 0,
    roomsToday: 0,
    rooms7: 0,
    rooms30: 0
  };

  data.forEach(row => {
    const eventDate = row[0];
    const eventName = String(row[1] || '');
    const visitorHash = String(row[2] || '');
    const key = eventDate instanceof Date ? dateKey_(eventDate) : parseDateKey_(eventDate);
    if (!key) return;

    const isToday = key === todayKey;
    const in7 = key >= weekStartKey && key <= todayKey;
    const in30 = key >= monthStartKey && key <= todayKey;

    if (eventName === 'visit') {
      if (isToday) stats.visitsToday += 1;
      if (in7) stats.visits7 += 1;
      if (in30) stats.visits30 += 1;

      if (visitorHash) {
        stats.uniqueAll.add(visitorHash);
        if (isToday) stats.uniqueToday.add(visitorHash);
        if (in7) stats.unique7.add(visitorHash);
        if (in30) stats.unique30.add(visitorHash);
      }
    } else if (eventName === 'room_created') {
      stats.roomsTotal += 1;
      if (isToday) stats.roomsToday += 1;
      if (in7) stats.rooms7 += 1;
      if (in30) stats.rooms30 += 1;
    }
  });

  const rows = [
    ['Visitas totais', stats.visitsTotal],
    ['Visitas hoje', stats.visitsToday],
    ['Visitas últimos 7 dias', stats.visits7],
    ['Visitas últimos 30 dias', stats.visits30],
    ['Visitantes únicos (histórico)', stats.uniqueAll.size],
    ['Visitantes únicos hoje', stats.uniqueToday.size],
    ['Visitantes únicos últimos 7 dias', stats.unique7.size],
    ['Visitantes únicos últimos 30 dias', stats.unique30.size],
    ['Salas criadas totais', stats.roomsTotal],
    ['Salas criadas hoje', stats.roomsToday],
    ['Salas criadas últimos 7 dias', stats.rooms7],
    ['Salas criadas últimos 30 dias', stats.rooms30]
  ];

  // Substitui todos os resultados/fórmulas anteriores por valores numéricos.
  summary.clearContents();
  summary.getRange(1, 1, 1, 2).setValues([['Indicador', 'Valor']]);
  summary.getRange(2, 1, rows.length, 2).setValues(rows);
  summary.setFrozenRows(1);
  summary.autoResizeColumns(1, 2);
}

function dateKey_(date) {
  return Utilities.formatDate(date, JOJO_TIMEZONE, 'yyyy-MM-dd');
}

function parseDateKey_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return dateKey_(value);
  const text = String(value || '').trim();
  if (!text) return '';
  // Aceita datas já serializadas como yyyy-MM-dd ou dd/MM/yyyy.
  let match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return match[1] + '-' + match[2] + '-' + match[3];
  match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (match) return match[3] + '-' + match[2] + '-' + match[1];
  const parsed = new Date(text);
  return isNaN(parsed.getTime()) ? '' : dateKey_(parsed);
}

function shiftDateKey_(key, days) {
  const parts = key.split('-').map(Number);
  const shifted = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return shifted.toISOString().slice(0, 10);
}

function constantTimeEquals_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function jsonOutput_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

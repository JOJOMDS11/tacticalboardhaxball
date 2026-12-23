// JOJO Haxball — Google Apps Script de analytics
// Configure Script Properties: JOJO_ANALYTICS_SECRET = o mesmo valor
// definido em GOOGLE_SHEETS_SHARED_SECRET no Netlify e na VPS.

const JOJO_EVENTS_SHEET = 'Eventos';
const JOJO_COUNTER_SHEET = 'Contador';
const JOJO_SUMMARY_SHEET = 'Resumo';

function doGet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureAnalyticsSheets_(ss);
  ensureSummary_(ss);
  const summary = ss.getSheetByName(JOJO_SUMMARY_SHEET);
  return jsonOutput_({
    success: true,
    stats: summary.getRange(1, 1, summary.getLastRow(), 2).getValues()
  });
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
    const now = new Date();

    events.appendRow([now, eventName, visitorHash]);

    // Contador legado: o valor existente em Contador!A1 é mantido.
    // Não há cabeçalho nem migração para A2; somente visitas incrementam A1.
    const current = Number(counter.getRange('A1').getValue()) || 0;
    let count = current;
    if (eventName === 'visit') {
      count = current + 1;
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
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, 2).setValues([['Indicador', 'Valor']]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function ensureSummary_(ss) {
  // A aba Eventos precisa existir antes de gravar fórmulas que a referenciam.
  ensureAnalyticsSheets_(ss);
  const sheet = getOrCreateSummarySheet_(ss);

  // O separador ; é o padrão de fórmulas da planilha configurada para pt-BR.
  const rows = [
    ['Visitas totais', '=COUNTIF(\'Eventos\'!B:B;"visit")'],
    ['Visitas hoje', '=COUNTIFS(\'Eventos\'!B:B;"visit";\'Eventos\'!A:A;">="&TODAY();\'Eventos\'!A:A;"<"&TODAY()+1)'],
    ['Visitas últimos 7 dias', '=COUNTIFS(\'Eventos\'!B:B;"visit";\'Eventos\'!A:A;">="&TODAY()-6;\'Eventos\'!A:A;"<"&TODAY()+1)'],
    ['Visitas últimos 30 dias', '=COUNTIFS(\'Eventos\'!B:B;"visit";\'Eventos\'!A:A;">="&TODAY()-29;\'Eventos\'!A:A;"<"&TODAY()+1)'],
    ['Visitantes únicos (hashes)', '=IFERROR(COUNTUNIQUE(FILTER(\'Eventos\'!C2:C;\'Eventos\'!B2:B="visit";\'Eventos\'!C2:C<>""));0)'],
    ['Visitantes únicos hoje', '=IFERROR(COUNTUNIQUE(FILTER(\'Eventos\'!C2:C;\'Eventos\'!B2:B="visit";\'Eventos\'!C2:C<>"";\'Eventos\'!A2:A>=TODAY();\'Eventos\'!A2:A<TODAY()+1));0)'],
    ['Visitantes únicos últimos 7 dias', '=IFERROR(COUNTUNIQUE(FILTER(\'Eventos\'!C2:C;\'Eventos\'!B2:B="visit";\'Eventos\'!C2:C<>"";\'Eventos\'!A2:A>=TODAY()-6;\'Eventos\'!A2:A<TODAY()+1));0)'],
    ['Visitantes únicos últimos 30 dias', '=IFERROR(COUNTUNIQUE(FILTER(\'Eventos\'!C2:C;\'Eventos\'!B2:B="visit";\'Eventos\'!C2:C<>"";\'Eventos\'!A2:A>=TODAY()-29;\'Eventos\'!A2:A<TODAY()+1));0)'],
    ['Salas criadas totais', '=COUNTIF(\'Eventos\'!B:B;"room_created")'],
    ['Salas criadas hoje', '=COUNTIFS(\'Eventos\'!B:B;"room_created";\'Eventos\'!A:A;">="&TODAY();\'Eventos\'!A:A;"<"&TODAY()+1)'],
    ['Salas criadas últimos 7 dias', '=COUNTIFS(\'Eventos\'!B:B;"room_created";\'Eventos\'!A:A;">="&TODAY()-6;\'Eventos\'!A:A;"<"&TODAY()+1)'],
    ['Salas criadas últimos 30 dias', '=COUNTIFS(\'Eventos\'!B:B;"room_created";\'Eventos\'!A:A;">="&TODAY()-29;\'Eventos\'!A:A;"<"&TODAY()+1)']
  ];

  sheet.getRange(1, 1, 1, 2).setValues([['Indicador', 'Valor']]);
  sheet.getRange(2, 1, rows.length, 2).setValues(rows);
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, 2);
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

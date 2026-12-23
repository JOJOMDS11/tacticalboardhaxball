// JOJO Haxball — Google Apps Script de analytics
// Configure Script Properties: JOJO_ANALYTICS_SECRET = o mesmo valor
// definido em GOOGLE_SHEETS_SHARED_SECRET no Netlify e na VPS.

const JOJO_TIMEZONE = 'America/Sao_Paulo';
const JOJO_EVENTS_SHEET = 'Eventos';
const JOJO_COUNTER_SHEET = 'Contador';
const JOJO_SUMMARY_SHEET = 'Resumo';

function doGet() {
  return jsonOutput_({ success: true, stats: getStats_() });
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
    const events = getOrCreateSheet_(ss, JOJO_EVENTS_SHEET, ['Data/hora', 'Evento', 'Visitante anônimo']);
    const now = new Date();
    events.appendRow([now, eventName, visitorHash]);

    let count = 0;
    if (eventName === 'visit') {
      const counter = getOrCreateSheet_(ss, JOJO_COUNTER_SHEET, ['Total de visitas']);
      const current = Number(counter.getRange('A2').getValue()) || Number(counter.getRange('A1').getValue()) || 0;
      count = current + 1;
      counter.getRange('A1').setValue(count);
      counter.getRange('A2').setValue(count);
    } else {
      const counter = getOrCreateSheet_(ss, JOJO_COUNTER_SHEET, ['Total de visitas']);
      count = Number(counter.getRange('A2').getValue()) || Number(counter.getRange('A1').getValue()) || 0;
    }

    ensureSummary_(ss);
    return jsonOutput_({ success: true, count: count });
  } catch (error) {
    return jsonOutput_({ success: false, error: 'Não foi possível registrar o evento.' });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function ensureSummary_(ss) {
  const sheet = getOrCreateSheet_(ss, JOJO_SUMMARY_SHEET, ['Indicador', 'Valor']);
  const rows = [
    ['Visitas totais', '=COUNTIF(Eventos!B:B,"visit")'],
    ['Visitas hoje', '=COUNTIFS(Eventos!B:B,"visit",Eventos!A:A,">="&TODAY(),Eventos!A:A,"<"&TODAY()+1)'],
    ['Visitas últimos 7 dias', '=COUNTIFS(Eventos!B:B,"visit",Eventos!A:A,">="&TODAY()-6,Eventos!A:A,"<"&TODAY()+1)'],
    ['Visitas últimos 30 dias', '=COUNTIFS(Eventos!B:B,"visit",Eventos!A:A,">="&TODAY()-29,Eventos!A:A,"<"&TODAY()+1)'],
    ['Visitantes únicos (hashes)', '=IFERROR(COUNTUNIQUE(FILTER(Eventos!C2:C,Eventos!B2:B="visit",Eventos!C2:C<>"")),0)'],
    ['Visitantes únicos hoje', '=IFERROR(COUNTUNIQUE(FILTER(Eventos!C2:C,Eventos!B2:B="visit",Eventos!C2:C<>"",Eventos!A2:A>=TODAY(),Eventos!A2:A<TODAY()+1)),0)'],
    ['Visitantes únicos últimos 7 dias', '=IFERROR(COUNTUNIQUE(FILTER(Eventos!C2:C,Eventos!B2:B="visit",Eventos!C2:C<>"",Eventos!A2:A>=TODAY()-6,Eventos!A2:A<TODAY()+1)),0)'],
    ['Visitantes únicos últimos 30 dias', '=IFERROR(COUNTUNIQUE(FILTER(Eventos!C2:C,Eventos!B2:B="visit",Eventos!C2:C<>"",Eventos!A2:A>=TODAY()-29,Eventos!A2:A<TODAY()+1)),0)'],
    ['Salas criadas totais', '=COUNTIF(Eventos!B:B,"room_created")'],
    ['Salas criadas hoje', '=COUNTIFS(Eventos!B:B,"room_created",Eventos!A:A,">="&TODAY(),Eventos!A:A,"<"&TODAY()+1)'],
    ['Salas criadas últimos 7 dias', '=COUNTIFS(Eventos!B:B,"room_created",Eventos!A:A,">="&TODAY()-6,Eventos!A:A,"<"&TODAY()+1)'],
    ['Salas criadas últimos 30 dias', '=COUNTIFS(Eventos!B:B,"room_created",Eventos!A:A,">="&TODAY()-29,Eventos!A:A,"<"&TODAY()+1)']
  ];
  sheet.getRange(1, 1, 1, 2).setValues([['Indicador', 'Valor']]);
  sheet.getRange(2, 1, rows.length, 2).setValues(rows);
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, 2);
}

function getStats_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSummary_(ss);
  const sheet = ss.getSheetByName(JOJO_SUMMARY_SHEET);
  return sheet.getRange(1, 1, sheet.getLastRow(), 2).getValues();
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

// Coletor THEHAX: baixa HBR2, filtra Bazinga x3 no cabeçalho/início do
// replay e só entrega à fila do HBR2 o que é Futsal x3 Bazinga (ou o que
// o filtro não conseguiu julgar — fail-open, contado separado).
// Não interpreta tática, não filtra 3x3 simultâneo (isso é o ingest) e
// não treina o modelo.
//
// Melhorias 2026-12-28 (filtro-bazinga-cabecalho-v1):
// 1. Filtro de mapa ANTES da fila: replay de outro mapa é descartado no
//    coletor e marcado em vistos.json — não enche fila/quarentena e
//    nunca é baixado de novo. Ver filtro-bazinga.js.
// 2. Rodada mira ACEITOS (Bazinga enfileirado), não downloads: antes,
//    baixar 10 e descartar 9 no ingest rendia ~1 útil por rodada.
//    Agora baixa até ACEITOS_POR_RODADA úteis ou MAX_DOWNLOADS_RODADA
//    downloads, o que vier primeiro. 403/429 continua parando a rodada.
// 3. Listagem tenta fetch puro antes do Playwright (que quebrou na VPS);
//    Playwright vira fallback, com --no-sandbox/--disable-dev-shm-usage
//    (VPS pequena, /dev/shm curto). Download também é fetch puro.
// 4. Duplicata por sha é detectada antes de parsear/enfileirar.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { enqueueReplay, atomicWriteFile, writeReport, ensureQueue, acquireProcessLock, isReplayPending, COLLECTOR_VERSION } = require('./fila');
const { avaliarCabecalho, FILTRO_VERSION } = require('./filtro-bazinga');

const ROOT = __dirname;
const BASE = process.env.BASE || 'https://replay.thehax.pl';
const FILA = process.env.FILA_DIR || path.join(ROOT, 'fila');
const ACEITOS_POR_RODADA = Number(process.env.ACEITOS_POR_RODADA) || 10;
const MAX_DOWNLOADS_RODADA = Number(process.env.MAX_DOWNLOADS_RODADA) || 60;
const INTERVALO = 15 * 60 * 1000;
const MAX_PAGINAS = 50;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const espera = ms => new Promise(resolve => setTimeout(resolve, ms));
const VISTOS_PATH = path.join(ROOT, 'vistos.json');
const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; JOJO-HBR2-coletor/1.0)' };

function carregarVistos() {
  if (!fs.existsSync(VISTOS_PATH)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(VISTOS_PATH, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('formato raiz inválido');
    return parsed;
  } catch (error) {
    // Nunca sobrescrever silenciosamente um índice corrompido: isso poderia redownloadar tudo.
    throw new Error(`vistos.json inválido; preservei o arquivo e interrompi o coletor: ${error.message}`);
  }
}

// Inicializacao (vistos + lock) fica dentro do try principal: se falhar,
// sai RESUMO com motivo em vez de crash silencioso sem linha nenhuma
// (foi assim que a rodada de 29/12 falhou e ninguem soube por que).
let vistos = {};
let releaseLock = () => {};
const shaConhecido = new Map();
function inicializar() {
  vistos = carregarVistos();
  releaseLock = acquireProcessLock(path.join(FILA, '.collector.lock'));
  process.once('exit', releaseLock);
  process.once('SIGINT', () => { releaseLock(); process.exit(130); });
  process.once('SIGTERM', () => { releaseLock(); process.exit(143); });
  // sha -> id, pra duplicata não custar parse nem fila.
  for (const [id, v] of Object.entries(vistos)) if (v?.sha) shaConhecido.set(v.sha, id);
}

function salvarVistos() {
  atomicWriteFile(VISTOS_PATH, Buffer.from(`${JSON.stringify(vistos, null, 1)}\n`, 'utf8'));
}

// Descartado pelo filtro nunca volta a ser pendente, mesmo que a regra
// antiga da fila não conheça esse status.
function pendente(id) {
  return vistos[id]?.status !== 'descartado' && isReplayPending(vistos[id]);
}

function catarIds(texto, ids) {
  (String(texto).match(UUID) || []).forEach(id => ids.add(id.toLowerCase()));
}

// Listagem sem navegador: se a página vier com UUIDs no HTML/JSON, o
// Playwright nem abre. Se não vier nada (SPA), cai pro fallback abaixo.
async function listarViaFetch() {
  const ids = new Set();
  const response = await fetch(`${BASE}/lastReplays`, { headers: HEADERS });
  if (response.status === 429 || response.status === 403) {
    throw Object.assign(new Error(`site recusou: HTTP ${response.status}`), { parar: true, code: `HTTP_${response.status}` });
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  catarIds(await response.text(), ids);
  return ids;
}

async function listarViaPlaywright() {
  let chromium;
  try { ({ chromium } = require('playwright')); }
  catch {
    throw Object.assign(
      new Error('playwright nao instalado do lado do coletor e a listagem via fetch nao trouxe pendentes (pagina do TheHax e SPA)'),
      { code: 'PLAYWRIGHT_AUSENTE' });
  }
  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  try {
    const page = await (await browser.newContext()).newPage();
    const ids = new Set();
    const log = [];
    const lendo = [];
    const ouvir = response => {
      if (!response.url().startsWith(BASE)) return;
      const tipo = response.headers()['content-type'] || '';
      if (!/json|html/i.test(tipo)) return;
      lendo.push(response.text().then(texto => {
        log.push({ url: response.url(), status: response.status, inicio: texto.slice(0, 1500) });
        catarIds(texto, ids);
      }).catch(() => {}));
    };
    page.on('response', ouvir);
    await page.goto(`${BASE}/lastReplays`, { waitUntil: 'networkidle', timeout: 60000 });
    for (let pageNumber = 0; pageNumber < MAX_PAGINAS; pageNumber++) {
      await Promise.all(lendo);
      catarIds(await page.content(), ids);
      if ([...ids].filter(pendente).length >= MAX_DOWNLOADS_RODADA) break;
      const before = ids.size;
      await page.mouse.wheel(0, 20000);
      const next = page.locator('.page-item.next:not(.disabled) a, li.next:not(.disabled) a, a[rel=next], .paginate_button.next:not(.disabled), [aria-label*="next" i]:not([disabled])').first();
      if (await next.isVisible().catch(() => false)) await next.click().catch(() => {});
      await espera(2500);
      await Promise.all(lendo);
      catarIds(await page.content(), ids);
      if (ids.size === before) break;
    }
    page.off('response', ouvir);
    if (!ids.size) {
      atomicWriteFile(path.join(ROOT, 'diagnostico.json'), Buffer.from(`${JSON.stringify(log, null, 2)}\n`));
      console.log('Não achei replays na lista; diagnóstico salvo em robo-replays/diagnostico.json.');
    }
    return ids;
  } finally {
    await browser.close();
  }
}

async function listar() {
  let ids = new Set();
  try {
    ids = await listarViaFetch();
    if ([...ids].filter(pendente).length) {
      console.log('listagem via fetch:', ids.size, 'ids (sem Playwright)');
      return [...ids].filter(pendente).slice(0, MAX_DOWNLOADS_RODADA);
    }
    console.log('listagem via fetch sem pendentes; tentando Playwright');
  } catch (error) {
    if (error.parar) throw error;
    console.log('listagem via fetch falhou (', error.message, '); tentando Playwright');
  }
  const viaBrowser = await listarViaPlaywright();
  for (const id of viaBrowser) ids.add(id);
  return [...ids].filter(pendente).slice(0, MAX_DOWNLOADS_RODADA);
}

async function baixar(replayId) {
  const response = await fetch(`${BASE}/${replayId}/download`, { headers: HEADERS });
  if (response.status === 429 || response.status === 403) {
    throw Object.assign(new Error(`site recusou: HTTP ${response.status}`), { parar: true, code: `HTTP_${response.status}` });
  }
  if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { code: `HTTP_${response.status}` });
  return Buffer.from(await response.arrayBuffer());
}

async function processar(replayId) {
  const bytes = await baixar(replayId);
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  const duplicateOf = shaConhecido.get(sha);
  if (duplicateOf && duplicateOf !== replayId) {
    return { status: 'repetido', sha, duplicateOf, fila: null, bytes: bytes.length, totalFrames: null };
  }

  // Filtro Bazinga no cabeçalho/início, antes de qualquer fila.
  const filtro = await avaliarCabecalho(bytes);
  if (filtro.bazinga === false) {
    return {
      status: 'descartado', sha, duplicateOf: null, fila: null,
      bytes: bytes.length, totalFrames: null,
      motivo: filtro.motivo, estadios: filtro.estadios, filtroVersion: FILTRO_VERSION,
    };
  }

  const result = enqueueReplay({
    root: FILA,
    replayId,
    bytes,
    source: 'thehax',
    sourceUrl: `${BASE}/${replayId}`,
    collectorVersion: COLLECTOR_VERSION
  });
  return {
    status: result.status === 'queued' ? 'enfileirado' : 'repetido',
    sha: result.sha256,
    duplicateOf: result.duplicateOf || null,
    fila: result.existingState || 'entrada',
    bytes: bytes.length,
    totalFrames: result.manifest?.header?.totalFrames || null,
    // Inconclusivo entra na fila (fail-open), mas fica registrado por quê.
    ...(filtro.bazinga === null
      ? { filtroInconclusivo: filtro.motivo, filtroVersion: FILTRO_VERSION }
      : { estadios: filtro.estadios, filtroVersion: FILTRO_VERSION }),
  };
}

const statsRodada = {
  discovered: 0, downloaded: 0, queued: 0, descartadosMapa: 0,
  duplicateFiles: 0, inconclusivos: 0, errors: 0,
};
function imprimirResumo(motivo) {
  const st = statsRodada;
  console.log('RESUMO: rodada baixou', st.downloaded,
    '| Bazinga enfileirado', st.queued,
    '| descartado outro mapa', st.descartadosMapa,
    '| repetido', st.duplicateFiles,
    '| inconclusivo fail-open', st.inconclusivos,
    '| erro', st.errors,
    ...(motivo ? ['| motivo=' + motivo] : []));
}
function motivoDe(error) {
  if (!error) return null;
  if (error.code === 'LOCK_OCUPADO') return 'lock_ocupado';
  if (error.code === 'PLAYWRIGHT_AUSENTE') return 'playwright_ausente';
  if (/^HTTP_\d+$/.test(error.code || '')) return error.code.toLowerCase();
  if (/vistos\.json/.test(error.message || '')) return 'vistos_invalido';
  if (/Cannot find module/.test(error.message || '')) return 'modulo_ausente';
  if (/Executable doesn.t exist|browserType\.launch/.test(error.message || '')) return 'chromium_ausente';
  return 'erro_coletor';
}

let motivoParada = null;
async function rodada() {
  motivoParada = null;
  const stats = statsRodada;
  Object.assign(stats, {
    discovered: 0, downloaded: 0, queued: 0, descartadosMapa: 0,
    duplicateFiles: 0, inconclusivos: 0, errors: 0,
  });
  const ids = await listar();
  stats.discovered = ids.length;
  console.log(new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }), '-',
    ids.length, 'candidatos; meta', ACEITOS_POR_RODADA, 'Bazinga, teto', MAX_DOWNLOADS_RODADA, 'downloads');
  for (const replayId of ids) {
    if (stats.queued >= ACEITOS_POR_RODADA || stats.downloaded >= MAX_DOWNLOADS_RODADA) break;
    try {
      const result = await processar(replayId);
      stats.downloaded++;
      if (result.status === 'enfileirado') stats.queued++;
      else if (result.status === 'descartado') stats.descartadosMapa++;
      else stats.duplicateFiles++;
      if (result.filtroInconclusivo) stats.inconclusivos++;
      // Só marca como visto depois que a fila confirmou o replay (ou o
      // filtro descartou com motivo, ou confirmou duplicata existente).
      vistos[replayId] = { ...result, status: result.status, collectorVersion: COLLECTOR_VERSION, tentativas: 0, registradoEm: new Date().toISOString() };
      if (result.sha) shaConhecido.set(result.sha, replayId);
    } catch (error) {
      if (error.parar) {
        // 403/429: para a rodada declarando o motivo no RESUMO.
        motivoParada = motivoDe(error);
        console.log(error.message, '- encerrando esta rodada sem marcar o replay como visto');
        break;
      }
      stats.errors++;
      const attempts = (Number(vistos[replayId]?.tentativas) || 0) + 1;
      vistos[replayId] = {
        status: 'erro',
        collectorVersion: COLLECTOR_VERSION,
        tentativas: attempts,
        erroTerminal: attempts >= 3,
        errorCode: error.code || 'COLLECTOR_ERROR',
        erro: String(error.message || error).slice(0, 500),
        ultimaTentativa: new Date().toISOString()
      };
    }
    salvarVistos();
    console.log(replayId, vistos[replayId].status,
      vistos[replayId].estadios?.join('|') || vistos[replayId].motivo ||
      vistos[replayId].bytes || vistos[replayId].erro || '');
    await espera(1500);
  }
  const summary = writeReport({ root: FILA, collectorStats: stats });
  const totals = Object.values(vistos);
  console.log('funil:', JSON.stringify({
    rodada: stats,
    fila: summary.queue.byState,
    vistos: totals.length,
    enfileirados: totals.filter(item => item.collectorVersion === COLLECTOR_VERSION && item.status === 'enfileirado').length,
    descartadosMapa: totals.filter(item => item.status === 'descartado').length,
    repetidos: totals.filter(item => item.collectorVersion === COLLECTOR_VERSION && item.status === 'repetido').length,
    legadoPendente: totals.filter(item => item.collectorVersion !== COLLECTOR_VERSION && isReplayPending(item)).length,
    erros: totals.filter(item => item.status === 'erro').length
  }));
  imprimirResumo(motivoParada);
  return motivoParada;
}

(async () => {
  try {
    ensureQueue(FILA);
    inicializar();
  } catch (error) {
    console.error('falhou ao inicializar:', error.stack || error);
    imprimirResumo(motivoDe(error));
    process.exit(1);
  }
  for (;;) {
    let roundError = null, motivo = null;
    motivo = await rodada().catch(error => { roundError = error; console.error('falhou:', error.stack || error); return null; });
    if (roundError) imprimirResumo(motivoDe(roundError));
    if (process.env.UMA_VEZ) process.exit(roundError || motivo ? 1 : 0);
    await espera(INTERVALO);
  }
})().catch(error => {
  console.error(error.stack || error);
  imprimirResumo(motivoDe(error));
  process.exitCode = 1;
});

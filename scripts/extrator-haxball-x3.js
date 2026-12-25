#!/usr/bin/env node
'use strict';

// Extrator de replays Futsal x3 do Haxball Replay Analyzer.
// Requer Node.js 22+ e: npm install ws
// A busca descobre IDs automaticamente; não é necessário informar ID manualmente.
// Use respeitando as regras do serviço e obtenha autorização quando necessária.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const WebSocket = require('ws');

const WS_URL = 'wss://api.haxball-replay-analyzer.com/ws';
const ORIGIN = 'https://haxball-replay-analyzer.com';
const OUTPUT_DIR = path.resolve('./replays-haxball-x3');
const MANIFEST_FILE = path.join(OUTPUT_DIR, 'manifest.json');
const MAX_FILES = 10;
const SEARCH_TIMEOUT = 20000;
const DOWNLOAD_TIMEOUT = 90000;

function parseArgs(argv) {
  const options = { search: 'futsal x3', type: 'latest', period: 'week', limit: 10, listOnly: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--search') options.search = argv[++i];
    else if (arg === '--type') options.type = argv[++i];
    else if (arg === '--period') options.period = argv[++i];
    else if (arg === '--limit') options.limit = Number(argv[++i]);
    else if (arg === '--list-only') options.listOnly = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error('Opção desconhecida: ' + arg);
  }
  if (!Number.isInteger(options.limit) || options.limit < 1 || options.limit > MAX_FILES) throw new Error('--limit deve ser de 1 a 10.');
  if (!['latest', 'mostViewed'].includes(options.type)) throw new Error('--type deve ser latest ou mostViewed.');
  if (!['week', 'month', 'all-time'].includes(options.period)) throw new Error('--period deve ser week, month ou all-time.');
  if (!options.search || !options.search.trim()) throw new Error('--search não pode ficar vazio.');
  return options;
}

function printHelp() {
  console.log('Uso: node extrator-haxball-x3.js [opções]\n\n' +
    '--list-only             Lista IDs sem baixar\n' +
    '--limit 10              Máximo de arquivos novos (1 a 10)\n' +
    '--type latest           latest ou mostViewed\n' +
    '--period week           week, month ou all-time\n' +
    '--search "futsal x3"    Texto pesquisado no filtro Stadium\n\n' +
    'Exemplo: node extrator-haxball-x3.js --limit 10 --type latest');
}

function readManifest() {
  try {
    const data = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
    if (data && Array.isArray(data.downloads)) return data;
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('Aviso: manifesto inválido; será criado outro.');
  }
  return { version: 1, downloads: [] };
}

function writeManifest(data) {
  const temp = MANIFEST_FILE + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(data, null, 2));
  fs.renameSync(temp, MANIFEST_FILE);
}

function parseFrame(data, isBinary) {
  const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data);
  if (isBinary && bytes.subarray(0, 4).toString('ascii') === 'HBR2') return { binary: bytes };
  try { return { json: JSON.parse(bytes.toString('utf8')) }; }
  catch (_) { return { raw: bytes }; }
}

function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL, {
      origin: ORIGIN,
      handshakeTimeout: 15000,
      perMessageDeflate: false,
      headers: { 'User-Agent': 'Mozilla/5.0 Chrome/131.0 Safari/537.36' }
    });
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      ws.terminate();
      reject(new Error('Tempo esgotado ao conectar ao WebSocket.'));
    }, 18000);
    ws.once('open', () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      console.log('Conectado ao servidor de replays.');
      resolve(ws);
    });
    ws.once('unexpected-response', (_request, response) => {
      let body = '';
      response.on('data', chunk => { body += chunk.toString('utf8').slice(0, 1200); });
      response.on('end', () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(new Error('Handshake recusado: HTTP ' + response.statusCode + ' ' + (response.statusMessage || '') + ' ' + body));
      });
    });
    ws.once('error', error => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(new Error('Falha WebSocket: ' + (error.code || 'sem código') + ' — ' + error.message));
    });
  });
}

function sendAndWait(ws, payload, accept, timeoutMs, onFrame) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      ws.off('message', handleMessage);
      ws.off('error', handleError);
      ws.off('close', handleClose);
    };
    const timer = setTimeout(() => { cleanup(); reject(new Error('Sem resposta para ' + payload.header + ' em ' + (timeoutMs / 1000) + 's.')); }, timeoutMs);
    const handleError = error => { cleanup(); reject(error); };
    const handleClose = (code, reason) => { cleanup(); reject(new Error('WebSocket fechou (' + code + '): ' + reason.toString())); };
    const handleMessage = (data, isBinary) => {
      const frame = parseFrame(data, isBinary);
      if (onFrame) onFrame(frame);
      if (frame.json && accept(frame.json)) { cleanup(); resolve(frame.json); }
    };
    ws.on('message', handleMessage);
    ws.once('error', handleError);
    ws.once('close', handleClose);
    ws.send(JSON.stringify(payload), error => { if (error) { cleanup(); reject(error); } });
  });
}

function searchPayload(options) {
  return {
    header: 'top10 filtered',
    replaysType: options.type,
    period: options.period,
    searchText: options.search.trim(),
    filterPlayer: false,
    filterGoal: false,
    filterTeam: false,
    filterReplay: false,
    filterStadium: true,
    filterSpaceMode: false,
    filterRealSoccer: false,
    modes: ['futsal'],
    ratingProfile: null,
    players: [],
    stadium: null,
    startDate: null,
    endDate: null
  };
}

function extractRows(response) {
  const result = response && response.replays;
  if (!result || !Array.isArray(result.replays)) return [];
  const rows = [];
  for (let i = 0; i < result.replays.length; i++) {
    const replay = result.replays[i] || {};
    const matches = Array.isArray(result.matches && result.matches[i]) ? result.matches[i] : [];
    const stadiums = matches.map(match => match && match.StadiumName).filter(name => typeof name === 'string' && name.trim());
    const id = replay.PublicId || replay.ReplayId;
    if (id === undefined || id === null || !String(id).trim()) continue;
    if (!stadiums.some(name => /futsal\s*x\s*3/i.test(name))) continue;
    rows.push({
      id: String(id),
      name: replay.ReplayName || ('replay-' + id),
      stadiums: stadiums,
      views: replay.ViewsCount === undefined ? null : replay.ViewsCount,
      sentDate: replay.SentDate || null
    });
  }
  return rows;
}

function filenamePart(value) {
  return String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 90) || 'replay';
}

async function downloadReplay(ws, row) {
  const chunks = [];
  let binary = null;
  const response = await sendAndWait(ws, { header: 'select', id: row.id },
    message => message.header === 'replaySent' || message.header === 'invalidLink',
    DOWNLOAD_TIMEOUT, frame => {
      if (frame.binary) binary = frame.binary;
      if (frame.json && frame.json.header === 'replayPart') {
        const part = frame.json.rec && frame.json.rec.data;
        if (Array.isArray(part) || ArrayBuffer.isView(part)) chunks.push(Buffer.from(part));
        else if (typeof part === 'string') chunks.push(Buffer.from(part, 'base64'));
        else throw new Error('Formato inesperado de replayPart para ID ' + row.id + '.');
      }
    });
  if (response.header === 'invalidLink') throw new Error('ID não reconhecido pelo servidor: ' + row.id);
  const bytes = binary || Buffer.concat(chunks);
  if (bytes.length < 12 || bytes.subarray(0, 4).toString('ascii') !== 'HBR2') {
    throw new Error('Resposta não é HBR2 válido para ID ' + row.id + ' (' + bytes.length + ' bytes).');
  }
  const hash = crypto.createHash('sha256').update(bytes).digest('hex');
  const file = filenamePart(row.name) + '-' + filenamePart(row.id) + '.hbr2';
  fs.writeFileSync(path.join(OUTPUT_DIR, file), bytes, { flag: 'wx' });
  return { file, bytes: bytes.length, hash, version: bytes.readUInt32BE(4), frames: bytes.readUInt32BE(8) };
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) return printHelp();
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const manifest = readManifest();
  const knownIds = new Set(manifest.downloads.map(item => String(item.id)));
  const knownHashes = new Set(manifest.downloads.map(item => item.sha256).filter(Boolean));
  console.log('Buscando "' + options.search + '" no filtro Stadium + modo Futsal...');
  const ws = await connect();
  try {
    const response = await sendAndWait(ws, searchPayload(options), message => message.header === 'top10 stats', SEARCH_TIMEOUT);
    if (response.error === 'list_failed') throw new Error('O servidor respondeu list_failed para a busca.');
    const rows = extractRows(response);
    console.log('Cartões recebidos: ' + ((response.replays && response.replays.replays && response.replays.replays.length) || 0));
    console.log('Replays cujo mapa confirma Futsal x3: ' + rows.length);
    rows.forEach(row => console.log('- ID ' + row.id + ' | ' + row.name + ' | ' + row.stadiums.join(' / ')));
    if (options.listOnly) return console.log('Modo list-only: nenhum arquivo foi baixado.');
    const queue = rows.filter(row => !knownIds.has(row.id)).slice(0, options.limit);
    if (!queue.length) return console.log('Nenhum replay novo nos resultados desta busca.');
    for (let i = 0; i < queue.length; i++) {
      const row = queue[i];
      try {
        console.log('[' + (i + 1) + '/' + queue.length + '] Baixando ID ' + row.id + '...');
        const item = await downloadReplay(ws, row);
        if (knownHashes.has(item.hash)) {
          fs.unlinkSync(path.join(OUTPUT_DIR, item.file));
          console.log('  Duplicado por SHA-256; removido.');
        } else {
          manifest.downloads.push({ id: row.id, replayName: row.name, stadiums: row.stadiums, views: row.views, sentDate: row.sentDate,
            filename: item.file, bytes: item.bytes, sha256: item.hash, hbr2Version: item.version, totalFrames: item.frames, downloadedAt: new Date().toISOString() });
          knownIds.add(row.id);
          knownHashes.add(item.hash);
          writeManifest(manifest);
          console.log('  SALVO: ' + item.file + ' (' + item.bytes + ' bytes, versão ' + item.version + ', ' + item.frames + ' frames)');
        }
      } catch (error) { console.error('  FALHOU ' + row.id + ': ' + error.message); }
      if (i < queue.length - 1) await sleep(1800);
    }
    console.log('Concluído. Manifesto: ' + MANIFEST_FILE);
  } finally {
    if (ws.readyState === WebSocket.OPEN) ws.close(1000, 'coleta concluída');
    else ws.terminate();
  }
}

main().catch(error => { console.error('ERRO: ' + error.message); process.exitCode = 1; });

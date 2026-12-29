#!/usr/bin/env node
// Ingest de replays .hbr2 (arquivo .rar/.zip ou pasta) pra memória do THOR.
// Um replay por vez, em processo filho com teto de memória; checkpoint a cada
// arquivo (retoma de onde parou); dedup por SHA-256 e por sourceReplayId já
// presente na memória (leitura em streaming, nunca carrega o jsonl inteiro).
// Só entra partida Futsal x3 Bazinga 3x3. Nada de modelo/física/votos.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assessBazingaX3Stadium, MAP_FILTER_VERSION, sortReplayQueue } from './thor-map-filter.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.THOR_DATA_DIR || '/var/lib/jojo-hbr2-agent';
const MEMORY = process.env.HBR2_REPLAY_FEATURES_FILE || path.join(DATA, 'replay-features.jsonl');
const INBOX = process.env.THOR_REPLAY_INBOX || path.join(DATA, 'replay-inbox');
const MANIFEST = path.join(DATA, 'thor-ingest-manifest.json');
const REPORT = path.join(DATA, 'thor-ingest-report.json');
const MAX_FILES = 500, MAX_FILE_BYTES = 64 * 1024 * 1024, MAX_TOTAL_BYTES = 2 * 1024 ** 3;
const DEADLINE_MS = Number(process.env.THOR_INGEST_MAX_MS || 5 * 60 * 60 * 1000);
const f2 = v => Math.round(v * 100) / 100;

function shaFile(file) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    fs.createReadStream(file).on('data', c => h.update(c)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}
// IDs já na memória, em streaming de Buffer (linha pode ter MBs).
// NUNCA voltar pra string com `carry = text.slice(-128)`: slice segura a
// string-mãe no V8 e a cadeia retém o jsonl inteiro no heap — foi o OOM
// de 29/12 (memoria 211MB, teto 192MB, core-dump na coleta+ingest).
async function memoryIds() {
  const ids = new Set();
  if (!fs.existsSync(MEMORY)) return ids;
  let overlap = Buffer.alloc(0);
  for await (const chunk of fs.createReadStream(MEMORY, { highWaterMark: 256 * 1024 })) {
    // Scan em Buffer: capture de regex é slice e segura o chunk inteiro
    // no heap (mesma família do OOM); Buffer.toString cria string nova.
    const buf = Buffer.concat([overlap, chunk]);
    const marca = Buffer.from('"sourceReplayId":');
    for (let i = buf.indexOf(marca); i >= 0; i = buf.indexOf(marca, i + 1)) {
      let j = i + marca.length;
      while (j < buf.length && (buf[j] === 0x20 || buf[j] === 0x22)) j++;
      const ini = j; while (j < buf.length && /[0-9a-f]/.test(String.fromCharCode(buf[j]))) j++;
      if (j - ini >= 16) ids.add(buf.toString('latin1', ini, j));
    }
    overlap = Buffer.from(chunk.subarray(Math.max(0, chunk.length - 256)));
  }
  return ids;
}
function loadManifest() {
  try { const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); if (m && m.files) return m; } catch {}
  return { version: 1, files: {} };
}
function saveManifest(m) {
  fs.mkdirSync(DATA, { recursive: true });
  const tmp = MANIFEST + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(m, null, 1));
  fs.renameSync(tmp, MANIFEST);
}
const unsafeEntry = name => !name || name.startsWith('/') || name.startsWith('\\') ||
  /^[a-zA-Z]:/.test(name) || name.split(/[\\/]/).includes('..');

// Extração segura: lista antes, recusa caminho absoluto/../link, só .hbr2,
// teto de arquivos e de bytes descompactados. Nunca executa nada do arquivo.
function extractArchive(archive, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const tools = [['bsdtar', ['-tf', archive], ['-tvf', archive]],
    ['7z', ['l', '-slt', archive], null], ['unrar', ['lb', archive], null]];
  let tool = null;
  for (const [bin, listArgs, verboseArgs] of tools) {
    const r = spawnSync(bin, listArgs, { encoding: 'utf8', maxBuffer: 16 << 20 });
    if (r.error?.code === 'ENOENT') continue;
    if (r.status !== 0) throw new Error(bin + ' não conseguiu listar o arquivo: ' + (r.stderr || '').slice(0, 300));
    tool = { bin, list: r.stdout, verboseArgs };
    break;
  }
  if (!tool) throw new Error('Sem extrator de .rar na VPS (bsdtar/7z/unrar). Rode o instalador de novo — ele instala libarchive-tools.');
  let entries;
  if (tool.bin === '7z') {
    entries = [...tool.list.matchAll(/^Path = (.+)$/gm)].map(m => m[1].trim()).slice(1);
    if (/^Symbolic Link =|^Hard Link =/m.test(tool.list)) throw new Error('Arquivo contém link simbólico — recusado por segurança.');
  } else {
    entries = tool.list.split('\n').map(s => s.trim()).filter(Boolean);
    if (tool.verboseArgs) {
      const v = spawnSync(tool.bin, tool.verboseArgs, { encoding: 'utf8', maxBuffer: 16 << 20 });
      if (/^[lh]/m.test(v.stdout || '')) throw new Error('Arquivo contém link simbólico/hardlink — recusado por segurança.');
    }
  }
  const replays = entries.filter(e => /\.hbr2$/i.test(e));
  if (!replays.length) throw new Error('Nenhum .hbr2 dentro do arquivo (' + entries.length + ' itens).');
  if (replays.length > MAX_FILES) throw new Error(replays.length + ' replays — acima do teto de ' + MAX_FILES + '.');
  for (const e of entries) if (unsafeEntry(e)) throw new Error('Caminho perigoso dentro do arquivo: ' + e);
  const args = tool.bin === 'bsdtar' ? ['-xf', archive, '-C', dest, '--include', '*.[hH][bB][rR]2']
    : tool.bin === '7z' ? ['x', '-y', '-o' + dest, archive, '*.hbr2', '-r']
    : ['x', '-o+', '-inul', archive, '*.hbr2', dest + '/'];
  const r = spawnSync(tool.bin, args, { encoding: 'utf8', maxBuffer: 4 << 20 });
  if (r.status !== 0) throw new Error('Extração falhou: ' + (r.stderr || r.stdout || '').slice(0, 300));
  return replays.length;
}
function listReplays(dir) {
  const out = [];
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) walk(p);
      else if (/\.hbr2$/i.test(e.name)) out.push(p);
    }
  };
  walk(dir);
  return sortReplayQueue(out.map(file => ({ file, path: file }))).map(x => x.file);
}

// ---- processo filho: converte UM replay em registros schemaVersion 2 ----
async function convertOne(file, sha) {
  const { analyzeReplay, isReplayFile } = await import(path.join(ROOT, 'src/replay/core/analyze.js'));
  const bytes = new Uint8Array(fs.readFileSync(file));
  if (!isReplayFile(bytes)) throw new Error('não é HBR2');
  const r = analyzeReplay(bytes, { positionsEvery: 10, collectPlayerPos: false,
    maxTicks: 60 * 60 * 90, maxInflatedBytes: 128 * 1024 * 1024 });
  const records = [];
  const matchesInfo = [];
  r.matches.forEach((match, matchIndex) => {
    const name = match.stadium?.name || match.stadiumSummary?.name || '';
    // Nome não decide: física/dimensões do stadiumSummary + 3x3 nas amostras.
    // "Futsal x3  by Bazinga" (dois espaços) passa se dimensão/física bater;
    // nome certo com dimensão errada não passa. observed sempre preenchido.
    const summary = match.stadiumSummary || match.stadium || {};
    const verdict = assessBazingaX3Stadium({ ...summary, name });
    const observed = { ...verdict.observed, gameTicks: match.gameTicks || 0, playersMax: null };
    if (!verdict.accepted) { matchesInfo.push({ accepted: false, reasons: verdict.reasons, observed }); return; }
    if ((match.gameTicks || 0) < 1800) { // <30s: aquecimento, fora
      matchesInfo.push({ accepted: false, reasons: ['partida_curta'], observed }); return;
    }
    const samples = [];
    let prev = null, maxRed = 0, maxBlue = 0;
    for (const pos of r.positions || []) {
      if (pos.matchIndex !== matchIndex || !pos.ball) continue;
      const players = (pos.players || []).map(p => ({
        id: String(p[0]), x: f2(p[1]), y: f2(p[2]),
        team: /red|vermelh/i.test(String(p[3])) ? 1 : /blue|azul/i.test(String(p[3])) ? 2 : 0
      })).filter(p => p.team);
      maxRed = Math.max(maxRed, players.filter(p => p.team === 1).length);
      maxBlue = Math.max(maxBlue, players.filter(p => p.team === 2).length);
      if (players.filter(p => p.team === 1).length !== 3 || players.filter(p => p.team === 2).length !== 3) { prev = null; continue; }
      const ballObj = { x: f2(pos.ball[0]), y: f2(pos.ball[1]),
        vx: prev ? f2((pos.ball[0] - prev[0]) / 10) : 0, vy: prev ? f2((pos.ball[1] - prev[1]) / 10) : 0 };
      prev = pos.ball; const ball = ballObj;
      let carrier = null, carrierDist = 1e9;
      for (const p of players) {
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d < carrierDist) { carrierDist = d; carrier = p; }
      }
      const hasBall = carrierDist <= 25;
      const foes = hasBall ? players.filter(p => p.team !== carrier.team) : [];
      const mates = hasBall ? players.filter(p => p.team === carrier.team && p !== carrier) : [];
      const nearest = list => list.length ? f2(Math.min(...list.map(p => Math.hypot(p.x - ball.x, p.y - ball.y)))) : null;
      samples.push({ tick: pos.tick, ball: [ball.x, ball.y, ball.vx, ball.vy],
        carrierTeam: hasBall ? carrier.team : 0, carrier: hasBall ? carrier.id : null,
        pressure: nearest(foes), support: nearest(mates),
        overload: players.filter(p => Math.hypot(p.x - ball.x, p.y - ball.y) < 150).length,
        width: f2(Math.max(...players.map(p => p.y)) - Math.min(...players.map(p => p.y))),
        players: players.map(p => [p.x, p.y, p.team, p.id]) });
    }
    observed.playersMax = { red: maxRed, blue: maxBlue };
    if (samples.length < 100) { matchesInfo.push({ accepted: false, reasons: ['nao_3x3'], observed }); return; }
    const shotSamples = [];
    for (let i = 1; i < samples.length; i++) {
      const a = {vx:samples[i-1].ball[2],vy:samples[i-1].ball[3]}, b = {vx:samples[i].ball[2],vy:samples[i].ball[3]};
      const jump = Math.hypot(b.vx, b.vy) - Math.hypot(a.vx, a.vy);
      if (jump > 3 && Math.abs(b.vx) > 3)
        shotSamples.push({ tick: samples[i].tick, sampleIndex: i, team: samples[i].carrierTeam || (b.vx > 0 ? 1 : 2) });
    }
    records.push({ schemaVersion: 2, sourceReplayId: sha, matchIndex,
      source: 'ingest-rar', ingestedAt: new Date().toISOString(),
      stadium: { name, width: summary.width, height: summary.height,
        bgWidth: summary.bgWidth ?? null, bgHeight: summary.bgHeight ?? null,
        goalWidth: summary.goalWidth ?? null, goalCount: summary.goalCount ?? null,
        physicsSha256: summary.physicsSha256 ?? null,
        hbsSha256: summary.hbsSha256 ?? null,
        acceptedBy: 'fisica-dimensoes-jogadores', mapFilterVersion: MAP_FILTER_VERSION },
      rosterSize: { red: 3, blue: 3 }, durationTicks: match.gameTicks,
      score: { red: match.scoreRed || 0, blue: match.scoreBlue || 0 },
      eventTotals: { kicks: match.kicks?.length || 0, shots: match.shots?.length || 0,
        goals: (match.scoreRed || 0) + (match.scoreBlue || 0) },
      tacticalMetrics: {}, referenceSequences: [], stateSamples: samples, shotSamples });
    matchesInfo.push({ accepted: true, reasons: [], observed });
  });
  return { records, matches: matchesInfo };
}

function runChild(file, sha) {
  return new Promise(resolve => {
    const child = spawn(process.execPath,
      ['--max-old-space-size=160', fileURLToPath(import.meta.url), '--one', file, sha],
      { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 240000);
    child.stdout.on('data', c => { out += c; if (out.length > 64 << 20) child.kill('SIGKILL'); });
    child.stderr.on('data', c => { err = (err + c).slice(-2000); });
    child.on('close', code => {
      clearTimeout(timer);
      if (code !== 0) return resolve({ error: err.trim().split('\n').pop() || ('filho saiu ' + code) });
      try { const parsed = JSON.parse(out);
        resolve(Array.isArray(parsed) ? { records: parsed, matches: [] } : parsed); }
      catch { resolve({ error: 'saída do conversor inválida' }); }
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--one') {
    process.stdout.write(JSON.stringify(await convertOne(args[1], args[2])));
    return;
  }
  const input = args.find(a => !a.startsWith('--')) ||
    process.env.THOR_REPLAY_ARCHIVE || path.join(DATA, 'replays-103.rar');
  fs.mkdirSync(INBOX, { recursive: true });
  fs.mkdirSync(DATA, { recursive: true });
  let dir = input;
  if (fs.existsSync(input) && fs.statSync(input).isFile()) {
    const stamp = path.basename(input).replace(/[^\w.-]+/g, '_');
    dir = path.join(INBOX, stamp + '.extraido');
    if (!fs.existsSync(dir) || !listReplays(dir).length) {
      console.log('Extraindo seguro:', input);
      console.log('Replays no arquivo:', extractArchive(input, dir));
    }
  } else if (!fs.existsSync(input)) {
    console.log(JSON.stringify({ ok: true, aguardando: input,
      nota: 'Sobe o .rar pra esse caminho (ou passa o caminho como argumento) e roda de novo.' }));
    return;
  }
  const files = listReplays(dir);
  const manifest = loadManifest();
  if (manifest.mapFilterVersion !== MAP_FILTER_VERSION) {
    let cleared = 0;
    for (const [sha, entry] of Object.entries(manifest.files)) {
      if (entry?.status === 'descartado') { delete manifest.files[sha]; cleared++; }
    }
    manifest.mapFilterVersion = MAP_FILTER_VERSION;
    if (cleared) console.log('Filtro de mapa v' + MAP_FILTER_VERSION + ': ' + cleared + ' descartado(s) antigo(s) voltam pra fila.');
    saveManifest(manifest);
  }
  const known = await memoryIds();
  const started = Date.now();
  const summary = { total: files.length, novos: 0, repetidos: 0, descartados: 0, erros: 0, partidas: 0, amostras: 0 };
  let totalBytes = 0;
  for (const [i, file] of files.entries()) {
    if (Date.now() - started > DEADLINE_MS) { console.log('Teto de tempo da madrugada — retoma na próxima rodada.'); break; }
    try { const st = fs.statfsSync(DATA); if (st.bavail * st.bsize < 300 * 1024 * 1024) { console.log('Disco com menos de 300MB livres — parando pra não lotar a VPS. Retoma depois da limpa.'); break; } } catch {}
    const size = fs.statSync(file).size;
    totalBytes += size;
    if (size > MAX_FILE_BYTES || totalBytes > MAX_TOTAL_BYTES) {
      summary.erros++; console.log(i + 1 + '/' + files.length, path.basename(file), 'grande demais, pulado'); continue;
    }
    const sha = await shaFile(file);
    if (manifest.files[sha]?.status === 'salvo' || known.has(sha)) {
      summary.repetidos++; manifest.files[sha] = manifest.files[sha] || { status: 'repetido', nome: path.basename(file) };
      saveManifest(manifest); continue;
    }
    if (manifest.files[sha]?.status === 'erro' && (manifest.files[sha].tentativas || 0) >= 3) { summary.erros++; continue; }
    const { records, matches, error } = await runChild(file, sha);
    if (error) {
      summary.erros++;
      manifest.files[sha] = { status: 'erro', nome: path.basename(file), erro: error,
        tentativas: (manifest.files[sha]?.tentativas || 0) + 1 };
    } else if (!records.length) {
      summary.descartados++;
      const reasons = [...new Set((matches || []).flatMap(m => m.reasons || []))];
      manifest.files[sha] = { status: 'descartado', nome: path.basename(file),
        reason: reasons[0] || 'sem_partida_aproveitavel', reasons,
        motivo: 'rejeitado por dimensao/fisica/3x3 medidos (nome nao decide): ' + (reasons.join(',') || 'sem partida aproveitavel'),
        observed: matches?.[0]?.observed || null,
        matches: (matches || []).map(m => ({ reasons: m.reasons, observed: m.observed })),
        mapFilterVersion: MAP_FILTER_VERSION };
    } else {
      const fd = fs.openSync(MEMORY, 'a');
      for (const rec of records) fs.writeSync(fd, JSON.stringify(rec) + '\n');
      fs.fsyncSync(fd); fs.closeSync(fd);
      known.add(sha);
      summary.novos++; summary.partidas += records.length;
      summary.amostras += records.reduce((s, r) => s + r.stateSamples.length, 0);
      manifest.files[sha] = { status: 'salvo', nome: path.basename(file),
        partidas: records.length, amostras: records.reduce((s, r) => s + r.stateSamples.length, 0),
        em: new Date().toISOString() };
    }
    saveManifest(manifest);
    const entrada = manifest.files[sha];
    console.log(i + 1 + '/' + files.length, path.basename(file), entrada.status,
      entrada.partidas ? entrada.partidas + ' partidas'
        : entrada.reason ? entrada.reason + ' observed=' + JSON.stringify(entrada.observed) : '');
  }
  const report = { em: new Date().toISOString(), entrada: input, ...summary,
    memoria: MEMORY, modeloTocado: false };
  fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report, null, 1));
}
main().catch(e => { console.error('ERRO:', e.message); process.exit(1); });

#!/usr/bin/env node
// Ponte automática coletor TheHax (filtrado Bazinga x3) -> ingest -> memória.
//
// Por que a memória estava presa em 240: o estudo lê replay-features.jsonl,
// mas nada alimentava esse arquivo. O ingest automático antigo só relia o
// replays-103.rar já processado (dedup no manifest) e o coletor TheHax
// enfileirava em /opt/robo-replays/fila sem ninguém consumir a fila pro
// ingest. Este script fecha o circuito numa rodada só:
//   1. conta registros da memória (streaming);
//   2. roda UMA rodada do coletor filtrado (UMA_VEZ=1, teto de downloads);
//   3. varre fila/inbox atrás de .hbr2 cujo sha ainda não está no manifest
//      nem na memória (backlog antigo entra aqui também);
//   4. copia os desconhecidos (mais novos primeiro, teto por rodada) pra
//      replay-inbox-auto e roda o ingest-thor-replays.mjs nessa pasta —
//      quem decide Bazinga x3 3x3 continua sendo o ingest, como sempre;
//   5. conta a memória de novo e imprime RESUMO com antes/depois.
// Sem candidato novo e sem crescimento = honesto no RESUMO, nunca inventa.
// Rating externo nunca entra; nome de mapa nunca decide (filtro física).
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.THOR_DATA_DIR || '/var/lib/jojo-hbr2-agent';
const MEMORY = process.env.HBR2_REPLAY_FEATURES_FILE || path.join(DATA, 'replay-features.jsonl');
const MANIFEST = path.join(DATA, 'thor-ingest-manifest.json');
const STAGE = process.env.THOR_INBOX_AUTO || path.join(DATA, 'replay-inbox-auto');
const INGEST = process.env.THOR_INGEST_SCRIPT || path.join(ROOT, 'scripts', 'ingest-thor-replays.mjs');
const MAX_STAGE = Math.min(80, Number(process.env.THOR_INGEST_MAX_ARQUIVOS) || 40);
const COLETOR_TIMEOUT_MS = Number(process.env.THOR_COLETOR_TIMEOUT_MS) || 10 * 60 * 1000;
const INGEST_TIMEOUT_MS = Number(process.env.THOR_INGEST_TIMEOUT_MS) || 30 * 60 * 1000;

const log = (...a) => console.log('[coleta-ingest]', ...a);

async function contarMemoria() {
  if (!fs.existsSync(MEMORY)) return { registros: 0, ids: new Set() };
  let registros = 0, carry = '';
  const ids = new Set();
  for await (const chunk of fs.createReadStream(MEMORY, { encoding: 'utf8', highWaterMark: 1 << 20 })) {
    const text = carry + chunk;
    registros += (text.match(/\n/g) || []).length;
    for (const m of text.matchAll(/"sourceReplayId"\s*:\s*"([0-9a-f]{16,64})"/g)) ids.add(m[1]);
    carry = text.slice(-128);
  }
  return { registros, ids };
}

function shasConhecidos(idsMemoria) {
  const conhecidos = new Set(idsMemoria);
  try {
    const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
    for (const [sha, e] of Object.entries(m.files || {})) {
      // salvo/descartado não volta; erro só volta se tentativas < 3.
      if (e?.status !== 'erro' || (e.tentativas || 0) >= 3) conhecidos.add(sha);
    }
  } catch {}
  return conhecidos;
}

function rodar(cmd, args, { cwd, env = {}, timeoutMs }) {
  return new Promise(resolve => {
    const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const guardar = c => { out = (out + c).slice(-6000); process.stdout.write(c); };
    child.stdout.on('data', guardar);
    child.stderr.on('data', guardar);
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.on('error', e => { clearTimeout(timer); resolve({ code: -1, out, erro: e.message }); });
    child.on('close', code => { clearTimeout(timer); resolve({ code, out }); });
  });
}

function acharColetor() {
  const candidatos = [
    process.env.THOR_COLETOR_JS,
    '/opt/robo-replays/robo.js',
    path.join(ROOT, 'robo-replays', 'robo.js'),
  ].filter(Boolean);
  for (const js of candidatos) {
    const dir = path.dirname(js);
    // robo.js exige ./fila e ./filtro-bazinga do lado; sem fila ele nem sobe.
    if (fs.existsSync(js) && fs.existsSync(path.join(dir, 'fila.js')) &&
        fs.existsSync(path.join(dir, 'filtro-bazinga.js'))) return js;
    if (fs.existsSync(js)) log('coletor sem fila.js/filtro do lado, ignorando:', js);
  }
  return null;
}

function listarHbr2(dir, acc = [], profundidade = 0) {
  if (profundidade > 4 || acc.length > 3000) return acc;
  let entradas;
  try { entradas = fs.readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  for (const e of entradas) {
    if (e.isSymbolicLink()) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (/quarantine|quarentena|node_modules/i.test(e.name)) continue;
      listarHbr2(p, acc, profundidade + 1);
    } else if (/\.hbr2$/i.test(e.name)) {
      try { acc.push({ file: p, mtime: fs.statSync(p).mtimeMs, size: fs.statSync(p).size }); } catch {}
    }
  }
  return acc;
}

const shaFile = file => new Promise((resolve, reject) => {
  const h = createHash('sha256');
  fs.createReadStream(file).on('data', c => h.update(c)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
});

async function main() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.mkdirSync(STAGE, { recursive: true });
  const antes = await contarMemoria();
  log('memória antes:', antes.registros, 'registros');

  // 1) Coletor TheHax filtrado, uma rodada com teto.
  let coletor = 'pulado';
  if (process.env.THOR_PULAR_COLETOR !== '1') {
    const js = acharColetor();
    if (!js) {
      coletor = 'ausente';
      log('ERRO: coletor TheHax com fila.js+filtro não encontrado (/opt/robo-replays/robo.js).');
    } else {
      log('rodando coletor filtrado:', js);
      const r = await rodar(process.execPath, [js], {
        cwd: path.dirname(js),
        env: { UMA_VEZ: '1', ACEITOS_POR_RODADA: process.env.ACEITOS_POR_RODADA || '10',
               MAX_DOWNLOADS_RODADA: process.env.MAX_DOWNLOADS_RODADA || '30' },
        timeoutMs: COLETOR_TIMEOUT_MS,
      });
      coletor = r.code === 0 ? 'ok' : `falhou(${r.code})`;
      log('coletor terminou:', coletor);
    }
  }

  // 2) Backlog + fila nova: .hbr2 desconhecido do manifest/memória.
  const conhecidos = shasConhecidos(antes.ids);
  const pastas = [
    '/opt/robo-replays/fila',
    path.join(DATA, 'replay-inbox'),
    path.join(DATA, 'thehax-fila-raiz'),
    path.join(ROOT, 'robo-replays', 'fila'),
    STAGE,
  ];
  const vistosArquivo = new Set();
  const candidatos = [];
  for (const pasta of pastas) {
    for (const item of listarHbr2(pasta)) {
      if (vistosArquivo.has(item.file) || item.size === 0 || item.size > 64 * 1024 * 1024) continue;
      vistosArquivo.add(item.file);
      candidatos.push(item);
    }
  }
  candidatos.sort((a, b) => b.mtime - a.mtime);
  log('arquivos .hbr2 na fila/inbox:', candidatos.length);

  let staged = 0, jaConhecidos = 0;
  for (const item of candidatos) {
    if (staged >= MAX_STAGE) break;
    const sha = await shaFile(item.file).catch(() => null);
    if (!sha) continue;
    if (conhecidos.has(sha)) { jaConhecidos++; continue; }
    const destino = path.join(STAGE, `${sha.slice(0, 16)}-${path.basename(item.file)}`);
    if (path.resolve(item.file) !== path.resolve(destino) && !fs.existsSync(destino)) {
      fs.copyFileSync(item.file, destino);
    }
    conhecidos.add(sha);
    staged++;
  }
  log('desconhecidos staged pro ingest:', staged, '| já conhecidos pulados:', jaConhecidos);

  // 3) Ingest na pasta staged (dedup/filtro Bazinga 3x3 são dele).
  let ingest = 'sem-candidato';
  if (staged > 0) {
    if (!fs.existsSync(INGEST)) {
      ingest = 'ausente';
      log('ERRO: ingest não encontrado:', INGEST);
    } else {
      log('rodando ingest em', STAGE);
      const r = await rodar(process.execPath, ['--max-old-space-size=192', INGEST, STAGE], {
        cwd: ROOT,
        env: { THOR_DATA_DIR: DATA, THOR_INGEST_MAX_MS: String(INGEST_TIMEOUT_MS) },
        timeoutMs: INGEST_TIMEOUT_MS + 60000,
      });
      ingest = r.code === 0 ? 'ok' : `falhou(${r.code})`;
      log('ingest terminou:', ingest);
    }
  }

  const depois = await contarMemoria();
  const novos = depois.registros - antes.registros;
  const cresceu = novos > 0;
  console.log(`RESUMO: memoria ${antes.registros} -> ${depois.registros} registros (novos=${novos}) coletor=${coletor} staged=${staged} ingest=${ingest}` +
    (cresceu ? ' OK fluxo coletor filtrado -> ingest -> memoria provado'
             : staged > 0 ? ' FALHOU crescer apesar de candidato staged - cola o log acima'
             : ' sem replay novo desconhecido nesta rodada (nada inventado)'));
  // Falha visível no journal quando havia candidato e não cresceu, ou
  // coletor/ingest ausente; rodada vazia honesta não é erro do timer.
  if ((staged > 0 && !cresceu) || coletor === 'ausente' || ingest === 'ausente') process.exitCode = 1;
}

main().catch(e => { console.error('ERRO:', e.stack || e.message); process.exit(1); });

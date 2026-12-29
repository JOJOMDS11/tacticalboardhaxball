// Fila do coletor TheHax (robo.js).
//
// Este arquivo NUNCA foi enviado em zip nenhum: o robo.js preparado em
// 28/12 faz require('./fila'), mas só robo.js + filtro-bazinga.js
// existiam no workspace. Na VPS o coletor dependia de um fila.js antigo
// de origem desconhecida (exports podem não bater -> crash sem RESUMO,
// memória presa em 240). Agora a fila vai junto, conhecida e testada.
//
// Layout: <root>/entrada/<replayId>.hbr2 (+ <replayId>.json de origem).
// Quem consome é o thor-coleta-ingest-automatico.mjs, que varre a fila
// atrás de .hbr2 desconhecido e entrega pro ingest (filtro dimensão/
// física/3x3 continua sendo do ingest). Dedup aqui é por id e por sha
// (índice sha-index.json); vistos.json do robo.js é a primeira barreira.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const COLLECTOR_VERSION = 'coletor-thehax-filtro-v2';

function atomicWriteFile(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, bytes);
  fs.renameSync(tmp, file);
}

function ensureQueue(root) {
  fs.mkdirSync(path.join(root, 'entrada'), { recursive: true });
  return root;
}

function lerIndiceSha(root) {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(root, 'sha-index.json'), 'utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {}
  return {};
}

function enqueueReplay({ root, replayId, bytes, source, sourceUrl, collectorVersion }) {
  ensureQueue(root);
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  const indice = lerIndiceSha(root);
  const destino = path.join(root, 'entrada', `${replayId}.hbr2`);
  if (indice[sha256] && indice[sha256] !== replayId) {
    return { status: 'duplicate', sha256, duplicateOf: indice[sha256], existingState: 'entrada', manifest: null };
  }
  if (fs.existsSync(destino)) {
    return { status: 'duplicate', sha256, duplicateOf: replayId, existingState: 'entrada', manifest: null };
  }
  atomicWriteFile(destino, bytes);
  atomicWriteFile(path.join(root, 'entrada', `${replayId}.json`), Buffer.from(JSON.stringify({
    replayId, sha256, source: source || null, sourceUrl: sourceUrl || null,
    collectorVersion: collectorVersion || COLLECTOR_VERSION,
    enfileiradoEm: new Date().toISOString(), bytes: bytes.length,
  }, null, 1) + '\n'));
  indice[sha256] = replayId;
  atomicWriteFile(path.join(root, 'sha-index.json'), Buffer.from(JSON.stringify(indice, null, 1) + '\n'));
  return { status: 'queued', sha256, duplicateOf: null, existingState: 'entrada', manifest: null };
}

function writeReport({ root, collectorStats }) {
  ensureQueue(root);
  let entrada = 0;
  try {
    entrada = fs.readdirSync(path.join(root, 'entrada')).filter(n => /\.hbr2$/i.test(n)).length;
  } catch {}
  const summary = {
    em: new Date().toISOString(),
    collectorVersion: COLLECTOR_VERSION,
    collectorStats: collectorStats || null,
    queue: { byState: { entrada } },
  };
  atomicWriteFile(path.join(root, 'relatorio.json'), Buffer.from(JSON.stringify(summary, null, 1) + '\n'));
  return summary;
}

// Lock de processo: um coletor por vez. Lock velho (pid morto ou >2h)
// é removido; lock vivo lança erro com code LOCK_OCUPADO pro robo.js
// declarar o motivo no RESUMO em vez de crashar em silêncio.
function acquireProcessLock(lockPath) {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  const tentar = () => {
    const fd = fs.openSync(lockPath, 'wx');
    fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, em: new Date().toISOString() }));
    fs.closeSync(fd);
  };
  try {
    tentar();
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    let vivo = false, velho = false;
    try {
      const dono = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      velho = Date.now() - new Date(dono.em).getTime() > 2 * 60 * 60 * 1000;
      if (dono.pid && dono.pid !== process.pid) {
        try { process.kill(dono.pid, 0); vivo = true; } catch {}
      }
    } catch { velho = true; }
    if (vivo && !velho) {
      throw Object.assign(new Error(`outro coletor rodando (lock ${lockPath})`), { code: 'LOCK_OCUPADO' });
    }
    try { fs.unlinkSync(lockPath); } catch {}
    tentar();
  }
  let liberado = false;
  return () => {
    if (liberado) return;
    liberado = true;
    try { fs.unlinkSync(lockPath); } catch {}
  };
}

// Pendente = nunca visto, ou erro ainda com tentativa sobrando.
// Descartado/enfileirado/repetido nunca volta.
function isReplayPending(visto) {
  if (!visto) return true;
  if (visto.status === 'erro') return !visto.erroTerminal && (Number(visto.tentativas) || 0) < 3;
  return false;
}

module.exports = {
  enqueueReplay, atomicWriteFile, writeReport, ensureQueue,
  acquireProcessLock, isReplayPending, COLLECTOR_VERSION,
};

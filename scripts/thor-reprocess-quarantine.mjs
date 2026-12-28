#!/usr/bin/env node
// Reprocessa a quarentena/fila com o filtro de mapa corrigido, CURADOS
// PRIMEIRO: (1) coleção curada (ingest-rar) se ainda houver arquivo dela,
// (2) quarentena/fila comum. Usa o ingest oficial (dedup por SHA-256 e por
// sourceReplayId na memória, um replay por vez, teto de memória) — replay
// já na memória não duplica, mapa errado continua fora, e nada é apagado
// da quarentena. Não toca modelo ativo/física/votos.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sortReplayQueue } from './thor-map-filter.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.THOR_DATA_DIR || '/var/lib/jojo-hbr2-agent';

export function candidateDirs(env = process.env) {
  if (env.THOR_QUARANTINE_DIRS)
    return env.THOR_QUARANTINE_DIRS.split(':').filter(Boolean)
      .map(dir => ({ dir, curated: /(ingest-rar|curad|replay[-_ ]?foda|replays-103)/i.test(dir) }));
  const data = env.THOR_DATA_DIR || DATA;
  return [
    // PRIORIDADE 1: pasta só de replay foda/curados — lê essa primeiro
    { dir: path.join(data, 'replay-foda'), curated: true },
    { dir: path.join(data, 'curados'), curated: true },
    { dir: '/opt/jojo-hbr2-agent/replay-foda', curated: true },
    { dir: '/opt/jojo-hbr2-agent/curados', curated: true },
    { dir: path.join(data, 'replay-inbox'), curated: true },
    { dir: path.join(data, 'replays-103.rar'), curated: true },
    // quarentena/fila comum
    { dir: '/opt/robo-replays/fila', curated: false },
    { dir: path.join(data, 'quarantine'), curated: false },
    { dir: path.join(data, 'quarentena'), curated: false },
    { dir: path.join(data, 'replay-quarantine'), curated: false },
    { dir: '/opt/jojo-hbr2-agent/quarantine', curated: false },
    { dir: '/opt/jojo-hbr2-agent/quarentena', curated: false },
  ];
}

export function countHbr2(dir) {
  let count = 0;
  const walk = d => {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) walk(path.join(d, e.name));
      else if (/\.hbr2$/i.test(e.name)) count++;
    }
  };
  if (fs.existsSync(dir) && fs.statSync(dir).isFile())
    return /\.hbr2$|\.rar$|\.zip$/i.test(dir) ? 1 : 0;
  walk(dir);
  return count;
}

export function planReprocess(env = process.env) {
  const found = candidateDirs(env)
    .map(item => ({ ...item, replays: countHbr2(item.dir) }))
    .filter(item => item.replays > 0);
  // curados furam a fila mesmo se a ordem dos candidatos mudar
  return sortReplayQueue(found.map(item => ({ ...item, path: item.dir })));
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const plan = planReprocess();
  if (!plan.length) {
    console.log(JSON.stringify({ ok: true, reprocessados: 0,
      nota: 'Nenhum .hbr2 encontrado nos caminhos de quarentena/fila conhecidos. ' +
        'Se a quarentena mora em outro lugar: THOR_QUARANTINE_DIRS=/caminho1:/caminho2' }, null, 1));
    return;
  }
  console.log('Ordem (curados primeiro):');
  for (const item of plan)
    console.log(' -', item.curated ? '[curado]' : '[quarentena]', item.dir, '(' + item.replays + ' arquivo(s))');
  if (dryRun) { console.log('dry-run: nada executado.'); return; }
  for (const item of plan) {
    console.log('\n== Reprocessando', item.dir);
    const r = spawnSync(process.execPath,
      ['--max-old-space-size=160', path.join(ROOT, 'scripts/ingest-thor-replays.mjs'), item.dir],
      { stdio: 'inherit', env: process.env });
    if (r.status !== 0) console.error('Ingest saiu com código', r.status, 'em', item.dir, '— seguindo pros próximos.');
  }
  console.log('\nPronto. Conferir crescimento da memória:');
  console.log('  sudo wc -l ' + path.join(DATA, 'replay-features.jsonl'));
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();

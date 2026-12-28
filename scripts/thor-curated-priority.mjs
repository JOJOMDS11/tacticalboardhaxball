#!/usr/bin/env node
// Carimba a prioridade da coleção curada (ingest-rar: jogos de time/seleção)
// na memória do THOR. Somente leitura em streaming sobre
// replay-features.jsonl — não reprocessa .hbr2, não apaga voto, não toca
// modelo ativo/física/tactical-knowledge.json. Grava só o manifesto
// thor-curated-priority.json (escrita atômica) pra conferência.
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

export async function countCuratedPriority(filePath) {
  const out = { records: 0, curatedRecords: 0, curatedSamples: 0,
    curatedReplays: new Set(), curatedMatches: new Set(), invalidLines: 0 };
  const lines = createInterface({
    input: createReadStream(filePath, { encoding: 'utf8', highWaterMark: 64 * 1024 }),
    crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line.trim()) continue;
    let row;
    try { row = JSON.parse(line); } catch { out.invalidLines++; continue; }
    out.records++;
    if (row?.source !== 'ingest-rar') continue;
    out.curatedRecords++;
    if (row.sourceReplayId) out.curatedReplays.add(String(row.sourceReplayId));
    if (row.sourceReplayId && row.matchIndex !== undefined)
      out.curatedMatches.add(String(row.sourceReplayId) + ':' + row.matchIndex);
    if (Array.isArray(row.stateSamples)) out.curatedSamples += row.stateSamples.length;
    row = null;
  }
  return { records: out.records, invalidLines: out.invalidLines,
    curatedRecords: out.curatedRecords,
    curatedReplays: out.curatedReplays.size,
    curatedMatches: out.curatedMatches.size,
    curatedSamples: out.curatedSamples };
}

async function main() {
  const dataDir = path.resolve(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent');
  const input = path.resolve(process.env.HBR2_REPLAY_FEATURES_FILE ||
    path.join(dataDir, 'replay-features.jsonl'));
  const counts = await countCuratedPriority(input);
  const manifest = { version: 1, priority: 'curated-ingest-first',
    collectionSource: 'ingest-rar',
    appliesTo: ['avaliacao-humana-5-dia', 'bifurcacao-3-dia', 'aprendizado-tecnico-modelo'],
    existingDaysUnchanged: true, votesTouched: false, replaysReprocessed: false,
    activeModelTouched: false, ...counts, stampedAt: new Date().toISOString() };
  const target = path.join(dataDir, 'thor-curated-priority.json');
  await fs.mkdir(dataDir, { recursive: true, mode: 0o750 });
  await fs.writeFile(target + '.tmp', JSON.stringify(manifest, null, 2) + '\n', { mode: 0o640 });
  await fs.rename(target + '.tmp', target);
  console.log(JSON.stringify({ ok: true, manifest: target, ...manifest }, null, 2));
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href)
  main().catch(e => { console.error('ERRO:', e.message); process.exit(1); });

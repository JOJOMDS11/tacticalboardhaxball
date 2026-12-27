#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildThorUnderstandingAudit } from '../worker/hbr2-decision-evaluator.mjs';

const ROOT = path.resolve(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent');
const inputPath = path.resolve(process.env.HBR2_REPLAY_FEATURES_FILE || path.join(ROOT, 'replay-features.jsonl'));
const outputPath = path.resolve(process.env.HBR2_DECISION_AUDIT_FILE || path.join(ROOT, 'decision-audit', 'baseline.json'));

async function main() {
  const raw = await fs.readFile(inputPath, 'utf8');
  const rows = raw.split(/\r?\n/).filter(Boolean).map((line, index) => {
    try { return JSON.parse(line); }
    catch { throw new Error('Replay features JSONL inválido na linha ' + (index + 1)); }
  });
  const report = buildThorUnderstandingAudit(rows);
  await fs.mkdir(path.dirname(outputPath), { recursive: true, mode: 0o750 });
  const temporary = outputPath + '.' + process.pid + '.tmp';
  await fs.writeFile(temporary, JSON.stringify(report, null, 2) + '\n', { mode: 0o640 });
  await fs.rename(temporary, outputPath);
  process.stdout.write(JSON.stringify({
    ok: true,
    status: report.status,
    matches: report.matches,
    observedDomainCoveragePercent: report.observedDomainCoveragePercent,
    verifiedUnderstandingPercent: report.verifiedUnderstandingPercent,
    verifiedUnderstandingStatus: report.verifiedUnderstandingStatus,
    outputPath,
    activeModelChanged: false,
    trainingStarted: false
  }, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => {
    process.stderr.write(JSON.stringify({ ok: false, error: error.message }) + '\n');
    process.exitCode = 1;
  });
}

// Local offline snapshots, intended for an isolated testbed.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { renderPlayReport } from './report.mjs';

export async function saveAnalysis(root, input) {
  const report = renderPlayReport(input);
  return saveReport(root, input.missionId, input.playId, report);
}
export async function saveReport(root, missionId, playId, report) {
  const group = crypto.createHash('sha256').update(JSON.stringify([missionId, playId])).digest('hex');
  const dir = path.join(root, 'analyses', group);
  await fs.mkdir(dir, { recursive: true });
  const id = crypto.randomUUID();
  const record = { schema: 1, id, recordedAt: new Date().toISOString(),
    missionId, playId, ...report };
  await fs.writeFile(path.join(dir, id + '.json'), JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
  return record;
}

// Offline journal. Caller-supplied reviewer IDs are unverified.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { interpretReview } from './interpret.mjs';

function group(root, missionId, playId, reviewerId) {
  for (const value of [missionId, playId, reviewerId]) {
    if (typeof value !== 'string' || !value.trim()) throw new Error('Identificação incompleta');
  }
  const key = crypto.createHash('sha256').update(JSON.stringify([missionId, playId, reviewerId])).digest('hex');
  return path.join(root, key);
}
export async function readHistory(root, missionId, playId, reviewerId) {
  const dir = group(root, missionId, playId, reviewerId);
  const entries = await fs.readdir(dir).catch(e => { if (e.code === 'ENOENT') return []; throw e; });
  const records = [];
  for (let revision = 1; entries.includes(revision + '.json'); revision++) {
    const record = JSON.parse(await fs.readFile(path.join(dir, revision + '.json'), 'utf8'));
    if (record.revision !== revision || record.missionId !== missionId ||
        record.playId !== playId || record.reviewerId !== reviewerId) throw new Error('Histórico divergente');
    records.push(record);
  }
  if (records.length !== entries.length) throw new Error('Histórico incompleto; revisar antes de continuar');
  return records;
}
export async function appendReview(root, { missionId, playId, reviewerId, rating, comment = '', references = {}, expectedRevision = 0 }) {
  interpretReview({ reviewerId, rating, comment, references });
  const dir = group(root, missionId, playId, reviewerId);
  await fs.mkdir(dir, { recursive: true });
  const history = await readHistory(root, missionId, playId, reviewerId);
  if (expectedRevision !== history.length) throw new Error('Revisão desatualizada');
  const revision = history.length + 1;
  const record = { missionId, playId, reviewerId, rating, comment, references, revision,
    recordedAt: new Date().toISOString() };
  // Exclusive creation rejects a simultaneous revision.
  await fs.writeFile(path.join(dir, revision + '.json'), JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
  return record;
}

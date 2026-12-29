import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { buildDailyCandidateHtml, validateCurrentLabTemplate, getOrCreateCandidateVersion } from '../worker/hbr2-model-cycle.mjs';

const template = await fs.readFile(new URL('../templates/desafio-base.html', import.meta.url), 'utf8');
validateCurrentLabTemplate(template, 'templates/desafio-base.html');
assert.throws(() => validateCurrentLabTemplate('<title>velho</title>', 'v4'), /Base do laboratorio velha/);

const candidate = {
  schema: 'hbr2-tactical-model-v1', status: 'candidate', date: '2026-12-29',
  modelId: 'hbr2-2026-12-29-lab-test', comparedTo: 'hbr2-2026-12-27',
  approvalEligible: false, sourceReplayCount: 15, acceptedMatchCount: 43,
  categories: {}, generatorKnowledge: { schemaVersion: 1, sourceReplayCount: 15, acceptedMatchCount: 43, motifs: { local_overload: 13142 } }
};
const html = buildDailyCandidateHtml(template, candidate, 5, 'https://example.invalid', null, { source: 'public/desafio-v13.html (base atual do site)', sha256: 'teste' });
for (const marker of [
  'LABORATÓRIO PRIVADO V5', 'noindex,nofollow,noarchive', 'thorLabChanges', 'thorLabFeedback',
  'BLUE_PERCEPTION_DELAY_FRAMES=12', 'function goalkeeperTarget(b,path,carrier=null,keeper=null)',
  'function chips()', "chip('','Passe',passProgress+'/'+passTarget)", "chip('','Chute',(plannedShot(o)?1:0)+'/1')",
  "['GK','VL','PV']", 'não sobe pro site público sozinho', 'privateLab'
]) assert.ok(html.includes(marker), 'missing marker: ' + marker);
assert.ok(!html.includes("['GK','BLUE 2','BLUE 3']"), 'blue labels must be GK/VL/PV');
assert.ok(!html.includes('alert('), 'lab must not use native alert');
console.log(JSON.stringify({ ok: true, version: 5, bytes: html.length, counters: 'Movimentos/Passe/Chute ligados ao plano', gk: 'sai/abafa com percepcao 12 frames' }, null, 2));

const v5state=getOrCreateCandidateVersion({items:[{version:4,date:'2026-12-27',modelId:'old'}]},candidate);
assert.equal(v5state.entry.version,5);
assert.equal(v5state.entry.path,'public/hbr2-desafio/2026-12-29-v5.html');
console.log('lab v5 padrao OK');

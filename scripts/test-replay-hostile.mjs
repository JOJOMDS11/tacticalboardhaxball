import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { analyzeReplay, isReplayFile } from '../src/replay/core/analyze.js';

const fixture = new Uint8Array(await readFile(new URL('../test/fixtures/recording-01.hbr2', import.meta.url)));
assert.ok(isReplayFile(fixture));
assert.doesNotThrow(() => analyzeReplay(fixture, { simulate: false }));

const invalid = [
  new Uint8Array(),
  new TextEncoder().encode('<script>alert(1)</script>'),
  new Uint8Array([72,66,82,50]),
  new Uint8Array([72,66,82,50,0,0,0,3,0,0,0,1])
];
for (const input of invalid) assert.throws(() => analyzeReplay(input));

for (const size of [1,4,11,12,13,16,24,fixture.length-1]) {
  const truncated = fixture.slice(0,size);
  if (size < 12) assert.equal(isReplayFile(truncated), false);
  else assert.throws(() => analyzeReplay(truncated));
}

const unsupported = fixture.slice();
new DataView(unsupported.buffer).setUint32(4,99,false);
assert.throws(() => analyzeReplay(unsupported), error => error?.code === 'unsupported_version');

const oversizedTicks = fixture.slice();
new DataView(oversizedTicks.buffer).setUint32(8,0xffffffff,false);
assert.throws(() => analyzeReplay(oversizedTicks), error => error?.code === 'replay_too_long');

assert.throws(() => analyzeReplay(fixture,{simulate:false,maxInflatedBytes:32}), error => error?.code === 'replay_too_large');

let seed=0x4a4f4a4f;
function random(max){seed=(seed*1664525+1013904223)>>>0;return seed%max;}
const knownErrors=new Set(['not_a_replay','replay_too_long','unsupported_version','corrupt_replay','replay_too_large']);
for(let index=0;index<24;index++){
  const mutated=fixture.slice();
  mutated[12+random(Math.max(1,mutated.length-12))]^=1<<random(8);
  try{analyzeReplay(mutated,{simulate:false,maxInflatedBytes:128*1024*1024});}
  catch(error){
    assert.ok(error instanceof Error);
    assert.ok(knownErrors.has(error.code),'unexpected decoder error code: '+error.code);
  }
}
console.log('HBR2 hostile-input tests passed: invalid headers, truncation, unsupported version, extreme tick count, decompression budget and deterministic corruption probes.');

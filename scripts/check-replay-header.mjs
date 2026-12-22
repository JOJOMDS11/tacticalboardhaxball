import { isReplayFile, readReplayHeader } from '../src/replay/core/analyze.js';

const bytes = new Uint8Array(12);
bytes.set([0x48, 0x42, 0x52, 0x32]);
const view = new DataView(bytes.buffer);
view.setUint32(4, 3, false);
view.setUint32(8, 3600, false);

if (!isReplayFile(bytes)) throw new Error('HBR2 header was not detected.');
const header = readReplayHeader(bytes);
if (header.version !== 3 || header.totalFrames !== 3600) {
  throw new Error('HBR2 header fields were not decoded as big-endian values.');
}

const invalid = new Uint8Array(12);
if (isReplayFile(invalid)) throw new Error('Invalid file was accepted as HBR2.');

console.log('HBR2 header smoke test passed.');

import assert from 'node:assert/strict';
import { encodeGifFrames } from '../src/replay/gif-encoder.js';

function canvasFrom(seed) {
  const width = 120, height = 80;
  return {
    width,
    height,
    getContext(type) {
      assert.equal(type, '2d');
      return {
        getImageData() {
          const data = new Uint8ClampedArray(width * height * 4);
          let state = seed >>> 0;
          for (let index = 0; index < width * height; index += 1) {
            state = (state * 1664525 + 1013904223) >>> 0;
            data[index * 4] = state >>> 24;
            state = (state * 1664525 + 1013904223) >>> 0;
            data[index * 4 + 1] = state >>> 24;
            state = (state * 1664525 + 1013904223) >>> 0;
            data[index * 4 + 2] = state >>> 24;
            data[index * 4 + 3] = 255;
          }
          return { width, height, data };
        }
      };
    }
  };
}

const blob = encodeGifFrames([canvasFrom(20), canvasFrom(90)], { delayMs: 700 });
assert.equal(blob.type, 'image/gif', 'the capture export must return a GIF blob');
const bytes = new Uint8Array(await blob.arrayBuffer());
assert.equal(new TextDecoder().decode(bytes.slice(0, 6)), 'GIF89a', 'GIF output must have a valid GIF89a header');
assert.equal(bytes.at(-1), 0x3B, 'GIF output must end with the trailer byte');
let graphicControlBlocks = 0;
for (let index = 0; index < bytes.length - 2; index += 1) {
  if (bytes[index] === 0x21 && bytes[index + 1] === 0xF9 && bytes[index + 2] === 0x04) graphicControlBlocks += 1;
}
assert.equal(graphicControlBlocks, 2, 'every captured action frame must have its own animation delay block');
console.log('Replay GIF encoder checks passed.');

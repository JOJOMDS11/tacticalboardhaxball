import assert from 'node:assert/strict';
import { encodeGifFrames, quantizeGifFrame } from '../src/replay/gif-encoder.js';

function canvasFrom(seed, width = 120, height = 80) {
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

// Regression: the palette is 6 bits per RGB channel, so a bright pixel must
// be looked up with the same 6-bit key (the old 5-bit key produced green static).
const sixBitLookup = new Uint8Array(64 ** 3);
const sampleRed = 240, sampleGreen = 80, sampleBlue = 20;
const sixBitKey = ((sampleRed >> 2) << 12) | ((sampleGreen >> 2) << 6) | (sampleBlue >> 2);
sixBitLookup[sixBitKey] = 1;
const quantizedSample = quantizeGifFrame({
  width: 1, height: 1,
  data: new Uint8ClampedArray([sampleRed, sampleGreen, sampleBlue, 255])
}, [[0, 0, 0], [sampleRed, sampleGreen, sampleBlue]], sixBitLookup);
assert.equal(quantizedSample[0], 1, 'quantizer must use the same 6-bit RGB lookup key as adaptive palette construction');

const grayPalette = [[0, 0, 0], [255, 255, 255]];
const grayLookup = new Uint8Array(64 ** 3);
for (let red = 0; red < 64; red += 1) {
  for (let green = 0; green < 64; green += 1) {
    for (let blue = 0; blue < 64; blue += 1) {
      const luminance = (red + green + blue) * 4 / 3;
      grayLookup[(red << 12) | (green << 6) | blue] = luminance >= 128 ? 1 : 0;
    }
  }
}
const gradientData = new Uint8ClampedArray(32 * 4);
for (let x = 0; x < 32; x += 1) {
  const value = 112 + x;
  gradientData.set([value, value, value, 255], x * 4);
}
const dithered = quantizeGifFrame({ width: 32, height: 1, data: gradientData }, grayPalette, grayLookup);
const transitions = dithered.reduce((total, value, index) => total + (index > 0 && value !== dithered[index - 1] ? 1 : 0), 0);
assert.ok(transitions > 2, 'Floyd–Steinberg diffusion must distribute near-threshold gradient shades instead of forming one harsh colour boundary');

const gradientCanvas = {
  width: 256,
  height: 1,
  getContext(type) {
    assert.equal(type, '2d');
    return { getImageData() {
      const data = new Uint8ClampedArray(256 * 4);
      for (let x = 0; x < 256; x += 1) {
        data[x * 4] = x;
        data[x * 4 + 1] = x;
        data[x * 4 + 2] = x;
        data[x * 4 + 3] = 255;
      }
      return { width: 256, height: 1, data };
    }};
  }
};
const gradientGif = new Uint8Array(await encodeGifFrames([gradientCanvas]).arrayBuffer());
const adaptivePalette = new Set();
for (let offset = 13; offset < 13 + 256 * 3; offset += 3) {
  adaptivePalette.add(gradientGif[offset] + ',' + gradientGif[offset + 1] + ',' + gradientGif[offset + 2]);
}
assert.ok(adaptivePalette.size >= 48, 'higher-precision adaptive palette must retain more intermediate shades for smoother gradients');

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

const highResolution = encodeGifFrames([canvasFrom(1, 1280, 720), canvasFrom(2, 1280, 720)], { frameDelaysMs: [67, 100] });
const highBytes = new Uint8Array(await highResolution.arrayBuffer());
assert.equal(new TextDecoder().decode(highBytes.slice(0, 6)), 'GIF89a');
assert.equal(highBytes[6] | (highBytes[7] << 8), 1280, 'GIF export must support 1280px-wide frames');
assert.equal(highBytes[8] | (highBytes[9] << 8), 720, 'GIF height must preserve the source aspect ratio');
const delays = [];
for (let index = 0; index < highBytes.length - 5; index += 1) {
  if (highBytes[index] === 0x21 && highBytes[index + 1] === 0xF9 && highBytes[index + 2] === 0x04) {
    delays.push((highBytes[index + 4] | (highBytes[index + 5] << 8)) * 10);
  }
}
assert.deepEqual(delays, [70, 100], 'each GIF frame must use its measured per-frame delay');
assert.throws(() => encodeGifFrames([canvasFrom(1, 1281, 720)]), /Dimensões inválidas/);
console.log('Replay GIF encoder checks passed.');

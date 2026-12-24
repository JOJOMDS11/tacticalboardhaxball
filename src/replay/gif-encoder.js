const GIF_PALETTE_SIZE = 256;
// Six bits per RGB channel retain finer colour boundaries before the mandatory
// 256-colour GIF palette is built; sample more of the animation for a stable palette.
const HISTOGRAM_LEVELS = 64;
const HISTOGRAM_SIZE = HISTOGRAM_LEVELS ** 3;
const PALETTE_SAMPLE_BUDGET = 1_500_000;

function createAdaptivePalette(canvases) {
  const counts = new Uint32Array(HISTOGRAM_SIZE);
  const sumR = new Float64Array(HISTOGRAM_SIZE);
  const sumG = new Float64Array(HISTOGRAM_SIZE);
  const sumB = new Float64Array(HISTOGRAM_SIZE);
  const width = Number(canvases[0]?.width) || 1;
  const height = Number(canvases[0]?.height) || 1;
  const totalPixels = width * height * canvases.length;
  const stride = Math.max(1, Math.ceil(Math.sqrt(totalPixels / PALETTE_SAMPLE_BUDGET)));

  for (const canvas of canvases) {
    const context = canvas?.getContext?.('2d', { willReadFrequently: true });
    if (!context) throw new Error('Não foi possível ler um frame da captura.');
    const data = context.getImageData(0, 0, width, height).data;
    for (let y = 0; y < height; y += stride) {
      let offset = (y * width) * 4;
      for (let x = 0; x < width; x += stride, offset += stride * 4) {
        if (data[offset + 3] < 128) continue;
        const red = data[offset], green = data[offset + 1], blue = data[offset + 2];
        const key = ((red >> 2) << 12) | ((green >> 2) << 6) | (blue >> 2);
        counts[key] += 1;
        sumR[key] += red;
        sumG[key] += green;
        sumB[key] += blue;
      }
    }
  }

  const colors = [];
  for (let key = 0; key < HISTOGRAM_SIZE; key += 1) {
    const count = counts[key];
    if (!count) continue;
    colors.push({
      count,
      r: sumR[key] / count,
      g: sumG[key] / count,
      b: sumB[key] / count
    });
  }
  if (!colors.length) colors.push({ count: 1, r: 0, g: 0, b: 0 });

  const bounds = box => {
    let minR = 255, minG = 255, minB = 255;
    let maxR = 0, maxG = 0, maxB = 0, weight = 0;
    for (const color of box) {
      minR = Math.min(minR, color.r); maxR = Math.max(maxR, color.r);
      minG = Math.min(minG, color.g); maxG = Math.max(maxG, color.g);
      minB = Math.min(minB, color.b); maxB = Math.max(maxB, color.b);
      weight += color.count;
    }
    const ranges = [maxR - minR, maxG - minG, maxB - minB];
    let channel = 0;
    if (ranges[1] > ranges[channel]) channel = 1;
    if (ranges[2] > ranges[channel]) channel = 2;
    return { ranges, channel, weight, score: Math.max(...ranges) * Math.sqrt(weight) };
  };

  const boxes = [colors];
  while (boxes.length < GIF_PALETTE_SIZE) {
    let selectedIndex = -1, selectedBounds = null;
    for (let index = 0; index < boxes.length; index += 1) {
      if (boxes[index].length < 2) continue;
      const candidate = bounds(boxes[index]);
      if (!selectedBounds || candidate.score > selectedBounds.score) {
        selectedIndex = index;
        selectedBounds = candidate;
      }
    }
    if (selectedIndex < 0 || !selectedBounds || selectedBounds.ranges[selectedBounds.channel] <= 0) break;

    const box = boxes[selectedIndex];
    const key = selectedBounds.channel === 0 ? 'r' : selectedBounds.channel === 1 ? 'g' : 'b';
    box.sort((a, b) => a[key] - b[key]);
    const halfWeight = selectedBounds.weight / 2;
    let accumulated = 0, splitAt = 1;
    for (let index = 0; index < box.length - 1; index += 1) {
      accumulated += box[index].count;
      if (accumulated >= halfWeight) { splitAt = index + 1; break; }
    }
    splitAt = Math.max(1, Math.min(box.length - 1, splitAt));
    boxes.splice(selectedIndex, 1, box.slice(0, splitAt), box.slice(splitAt));
  }

  const paletteColors = boxes.map(box => {
    let red = 0, green = 0, blue = 0, weight = 0;
    for (const color of box) {
      red += color.r * color.count;
      green += color.g * color.count;
      blue += color.b * color.count;
      weight += color.count;
    }
    return [
      Math.round(red / weight),
      Math.round(green / weight),
      Math.round(blue / weight)
    ];
  });
  while (paletteColors.length < GIF_PALETTE_SIZE) {
    paletteColors.push(paletteColors[paletteColors.length - 1].slice());
  }

  const palette = new Uint8Array(GIF_PALETTE_SIZE * 3);
  paletteColors.forEach((color, index) => {
    palette[index * 3] = color[0];
    palette[index * 3 + 1] = color[1];
    palette[index * 3 + 2] = color[2];
  });

  // A small 5-bit RGB lookup table avoids a 256-colour search for every output pixel.
  const lookup = new Uint8Array(HISTOGRAM_SIZE);
  for (let key = 0; key < HISTOGRAM_SIZE; key += 1) {
    const red = ((key >> 12) & 63) * 4 + 2;
    const green = ((key >> 6) & 63) * 4 + 2;
    const blue = (key & 63) * 4 + 2;
    let nearest = 0, nearestDistance = Infinity;
    for (let index = 0; index < boxes.length; index += 1) {
      const color = paletteColors[index];
      const dr = red - color[0], dg = green - color[1], db = blue - color[2];
      const distance = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
      if (distance < nearestDistance) { nearestDistance = distance; nearest = index; }
    }
    lookup[key] = nearest;
  }
  return { palette, paletteColors, lookup };
}

export function quantizeGifFrame(imageData, paletteColors, lookup) {
  const { width, height, data } = imageData;
  const indexes = new Uint8Array(width * height);
  // Restore the Floyd–Steinberg diffusion used by the sharper 11:02 encoder.
  // Keep the current 6-bit adaptive palette lookup for finer colour sampling.
  const rowLength = (width + 2) * 3;
  let current = new Float32Array(rowLength);
  let next = new Float32Array(rowLength);
  const clamp = value => Math.max(0, Math.min(255, value));

  for (let y = 0, target = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1, target += 1) {
      const source = target * 4, errorOffset = (x + 1) * 3;
      if (data[source + 3] < 128) {
        indexes[target] = 0;
        continue;
      }
      const red = clamp(data[source] + current[errorOffset]);
      const green = clamp(data[source + 1] + current[errorOffset + 1]);
      const blue = clamp(data[source + 2] + current[errorOffset + 2]);
      const key = ((Math.round(red) >> 2) << 12) |
        ((Math.round(green) >> 2) << 6) | (Math.round(blue) >> 2);
      const paletteIndex = lookup[key] ?? 0;
      indexes[target] = paletteIndex;
      const chosen = paletteColors[paletteIndex] || paletteColors[0] || [0, 0, 0];
      const errorR = red - chosen[0], errorG = green - chosen[1], errorB = blue - chosen[2];

      // Floyd–Steinberg carries quantization error to nearby pixels, preserving
      // thin pitch markings, text, and gradients in the 256-colour GIF.
      current[errorOffset + 3] += errorR * (7 / 16);
      current[errorOffset + 4] += errorG * (7 / 16);
      current[errorOffset + 5] += errorB * (7 / 16);
      next[errorOffset - 3] += errorR * (3 / 16);
      next[errorOffset - 2] += errorG * (3 / 16);
      next[errorOffset - 1] += errorB * (3 / 16);
      next[errorOffset] += errorR * (5 / 16);
      next[errorOffset + 1] += errorG * (5 / 16);
      next[errorOffset + 2] += errorB * (5 / 16);
      next[errorOffset + 3] += errorR * (1 / 16);
      next[errorOffset + 4] += errorG * (1 / 16);
      next[errorOffset + 5] += errorB * (1 / 16);
    }
    const previous = current;
    current = next;
    next = previous;
    next.fill(0);
  }
  return indexes;
}

function lzwEncode(indexes) {
  const clearCode = 1 << 8;
  const endCode = clearCode + 1;
  let codeSize = 9;
  let nextCode = endCode + 1;
  let dictionary = new Map();
  const bytes = [];
  let bitBuffer = 0;
  let bitCount = 0;

  const emit = code => {
    bitBuffer |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      bytes.push(bitBuffer & 255);
      bitBuffer >>>= 8;
      bitCount -= 8;
    }
  };
  const reset = () => {
    dictionary = new Map();
    codeSize = 9;
    nextCode = endCode + 1;
  };

  emit(clearCode);
  if (!indexes.length) {
    emit(endCode);
  } else {
    let prefix = indexes[0];
    for (let index = 1; index < indexes.length; index += 1) {
      const value = indexes[index];
      const key = prefix * 256 + value;
      const found = dictionary.get(key);
      if (found !== undefined) {
        prefix = found;
        continue;
      }

      emit(prefix);
      if (nextCode < 4096) {
        dictionary.set(key, nextCode);
        nextCode += 1;
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize += 1;
      } else {
        emit(clearCode);
        reset();
      }
      prefix = value;
    }
    emit(prefix);
    emit(endCode);
  }

  if (bitCount > 0) bytes.push(bitBuffer & 255);
  return bytes;
}

function writeSubBlocks(output, bytes) {
  for (let offset = 0; offset < bytes.length; offset += 255) {
    const chunk = bytes.slice(offset, offset + 255);
    output.push(chunk.length, ...chunk);
  }
  output.push(0);
}

export function encodeGifFrames(canvases, { delayMs = 67, frameDelaysMs = [] } = {}) {
  if (!Array.isArray(canvases) || canvases.length === 0) {
    throw new Error('A captura não contém frames para montar o GIF.');
  }

  const width = Number(canvases[0]?.width);
  const height = Number(canvases[0]?.height);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 1280 || height > 960 || width * height > 1_228_800) {
    throw new Error('Dimensões inválidas para o GIF.');
  }
  for (const canvas of canvases) {
    if (!canvas || canvas.width !== width || canvas.height !== height) {
      throw new Error('Todos os frames do GIF precisam ter o mesmo tamanho.');
    }
  }

  const { palette, paletteColors, lookup } = createAdaptivePalette(canvases);
  const output = [];
  const writeText = value => { for (const character of value) output.push(character.charCodeAt(0)); };
  const writeWord = value => output.push(value & 255, (value >> 8) & 255);

  writeText('GIF89a');
  writeWord(width);
  writeWord(height);
  output.push(0xF7, 0, 0);
  output.push(...palette);
  output.push(0x21, 0xFF, 0x0B);
  writeText('NETSCAPE2.0');
  output.push(0x03, 0x01, 0x00, 0x00, 0x00);

  const defaultDelay = Math.max(10, Math.min(500, Math.round(Number(delayMs) / 10)));
  for (let frameIndex = 0; frameIndex < canvases.length; frameIndex += 1) {
    const canvas = canvases[frameIndex];
    const requestedDelay = Array.isArray(frameDelaysMs) ? frameDelaysMs[frameIndex] : undefined;
    const delay = Number.isFinite(Number(requestedDelay))
      ? Math.max(5, Math.min(500, Math.round(Number(requestedDelay) / 10)))
      : defaultDelay;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Não foi possível ler um frame da captura.');
    const indexes = quantizeGifFrame(context.getImageData(0, 0, width, height), paletteColors, lookup);

    output.push(0x21, 0xF9, 0x04, 0x00);
    writeWord(delay);
    output.push(0x00, 0x00);
    output.push(0x2C);
    writeWord(0);
    writeWord(0);
    writeWord(width);
    writeWord(height);
    output.push(0x00, 0x08);
    writeSubBlocks(output, lzwEncode(indexes));
  }

  output.push(0x3B);
  return new Blob([new Uint8Array(output)], { type: 'image/gif' });
}

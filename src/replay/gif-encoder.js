const GIF_PALETTE_SIZE = 256;

function makePalette() {
  const palette = new Uint8Array(GIF_PALETTE_SIZE * 3);
  for (let index = 0; index < GIF_PALETTE_SIZE; index += 1) {
    const red = (index >> 5) & 7;
    const green = (index >> 2) & 7;
    const blue = index & 3;
    palette[index * 3] = Math.round(red * 255 / 7);
    palette[index * 3 + 1] = Math.round(green * 255 / 7);
    palette[index * 3 + 2] = blue * 85;
  }
  return palette;
}

const PALETTE = makePalette();

function quantize(imageData) {
  const rgba = imageData.data;
  const indexes = new Uint8Array(imageData.width * imageData.height);
  for (let source = 0, target = 0; source < rgba.length; source += 4, target += 1) {
    const alpha = rgba[source + 3];
    if (alpha < 128) {
      indexes[target] = 0;
      continue;
    }
    indexes[target] = ((rgba[source] >> 5) << 5)
      | ((rgba[source + 1] >> 5) << 2)
      | (rgba[source + 2] >> 6);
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

  const output = [];
  const writeText = value => { for (const character of value) output.push(character.charCodeAt(0)); };
  const writeWord = value => output.push(value & 255, (value >> 8) & 255);

  writeText('GIF89a');
  writeWord(width);
  writeWord(height);
  output.push(0xF7, 0, 0);
  output.push(...PALETTE);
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
    if (!canvas || canvas.width !== width || canvas.height !== height) {
      throw new Error('Todos os frames do GIF precisam ter o mesmo tamanho.');
    }
    const context = canvas.getContext?.('2d', { willReadFrequently: true });
    if (!context) throw new Error('Não foi possível ler um frame da captura.');
    const indexes = quantize(context.getImageData(0, 0, width, height));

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

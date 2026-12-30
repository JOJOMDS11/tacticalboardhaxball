// JOJO Haxball · gerador do GIF da jogada (desafio 3x3 Futsal Bazinga).
// Só lê os frames já capturados; não toca em física, desafio, lab nem Modelos.
// Uso: JojoGif.gerar(jogada.passos, {chainOf}) -> {bytes, largura, altura, quadros, eventos}
(function (root) {
'use strict';

const E = .57, W = 720, TOPO = 26, H = TOPO + 312;
const CX = 360, CY = TOPO + 156;
const PX = x => CX + x * E, PY = y => CY + y * E;
const NOMES = ['GK', 'VL', 'PV'];
const COR = { vermelho: '#e53935', azul: '#1e88e5' };
// identidade JOJO: roxo na bola, no rastro e nos destaques
const ROXO = '#9b10e0', ROXO_VIVO = '#b917ff', LILAS = '#f1d6ff';
// copo da logo (LOGO JOJOS.png recortada em 30x46) embutido: sem rede na hora de gerar
const LOGO = typeof Image === 'function' ? Object.assign(new Image(), { src: 'data:image/png;base64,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' }) : null;
const INICIO_CS = 90, FIM_CS = 180, QUADRO_CS = 5; // 5cs = 20fps, velocidade real

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ---------- linha do tempo ----------
function montaLinha(passos, chainOf) {
  const linha = [];
  passos.forEach((p, ip) => {
    const cadeia = p.ordem ? chainOf(p.ordem) : [];
    let soltos = 0, voo = null, parado = 0, defendeu = false;
    p.frames.forEach((f, i) => {
      // no 1º quadro do lance compara com o fim do anterior (chute pode sair de cara)
      const ant = i ? p.frames[i - 1]
        : { ...(ip ? passos[ip - 1].frames[passos[ip - 1].frames.length - 1] : f), kn: 0 };
      const q = { f, passo: ip, total: passos.length, ev: {} };
      {
        const chutou = f.kn != null ? f.kn > (ant.kn || 0) : ant.own != null && f.own == null;
        if (chutou) {
          const tipo = cadeia[f.kn != null ? f.kn - 1 : soltos]?.t === 'chute' ? 'chute' : 'passe';
          soltos++;
          voo = { tipo, de: ant.b };
          q.ev.solta = tipo;
        }
        // defesa: GK azul encosta na bola solta e o lance não vira gol
        if (voo && !defendeu && p.fim !== 'gol' && f.own == null && f.d[0] && dist(f.b, f.d[0]) <= 30) {
          q.ev.defesa = true; defendeu = true;
        }
      }
      if (f.own != null) voo = null;
      q.voo = voo;
      // corta tempo morto: no máximo 4 quadros parados seguidos
      const mexeu = i === 0 || dist(f.b, ant.b) > .6 ||
        f.a.some((x, k) => dist(x, ant.a[k]) > .6) || f.d.some((x, k) => dist(x, ant.d[k]) > .6);
      parado = mexeu ? 0 : parado + 1;
      if (parado > 4 && !q.ev.solta && !q.ev.defesa && i < p.frames.length - 1) return;
      linha.push(q);
    });
    const ult = linha[linha.length - 1];
    if (p.fim === 'perdeu') {
      let quem = 0;
      ult.f.d.forEach((x, k) => { if (dist(x, ult.f.b) < dist(ult.f.d[quem], ult.f.b)) quem = k; });
      if (quem === 0 && !defendeu) ult.ev.defesa = true;
      else if (quem !== 0) ult.ev.roubo = quem;
    }
    if (p.fim === 'gol') caudaDoGol(linha, p);
  });
  // a defesa fica na tela por ~1s
  linha.forEach((q, i) => {
    if (!q.ev.defesa) return;
    let j = i;
    for (; j < i + 20; j++) {
      if (!linha[j]) linha.push({ ...linha[j - 1], ev: {} });
      else if (linha[j].passo !== q.passo) break;
      linha[j].defesa = j - i;
    }
  });
  return linha;
}

// a simulação para quando a bola cruza a linha; aqui ela termina de entrar na rede
function caudaDoGol(linha, p) {
  const n = p.frames.length, fim = p.frames[n - 1], ant = p.frames[Math.max(0, n - 2)];
  const lado = fim.b[0] >= 0 ? 1 : -1;
  let [x, y] = fim.b, vx = fim.b[0] - ant.b[0], vy = fim.b[1] - ant.b[1];
  const base = linha[linha.length - 1];
  for (let k = 0; k < 16; k++) {
    x = lado * Math.min(580, Math.abs(x + vx)); y = Math.max(-74, Math.min(74, y + vy));
    vx *= .7; vy *= .7;
    linha.push({ ...base, f: { ...fim, b: [x, y] }, ev: {}, gol: k, lado });
  }
}

// ---------- desenho ----------
function disco(g, x, y, r, cor) {
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = cor; g.fill();
}
function anel(g, x, y, r, cor, lw) {
  g.beginPath(); g.arc(x, y, r, 0, 7); g.strokeStyle = cor; g.lineWidth = lw; g.stroke();
}
function campo(g) {
  g.fillStyle = '#4c4c4c'; g.fillRect(0, TOPO, W, H - TOPO);
  for (let i = 0; i < 10; i++) {
    g.fillStyle = i % 2 ? '#6e6e6e' : '#626262';
    const a = Math.round(PX(-550 + i * 110)), b = Math.round(PX(-550 + (i + 1) * 110));
    g.fillRect(a, PY(-240), b - a, 480 * E);
  }
  g.strokeStyle = '#fff'; g.lineWidth = 2.5;
  g.strokeRect(PX(-550), PY(-240), 1100 * E, 480 * E);
  g.beginPath(); g.moveTo(PX(0), PY(-240)); g.lineTo(PX(0), PY(240)); g.stroke();
  anel(g, CX, CY, 80 * E, '#fff', 2.5);
  disco(g, CX, CY, 3, '#fff');
}

function goleira(g, lado, flash) {
  const x0 = PX(lado * 550), x1 = PX(lado * 590), e = Math.min(x0, x1), w = Math.abs(x1 - x0);
  const y0 = PY(-80), y1 = PY(80);
  g.fillStyle = '#2b2b2b'; g.fillRect(e, y0, w, y1 - y0);
  if (flash > 0) { g.fillStyle = `rgba(185,23,255,${flash})`; g.fillRect(e, y0, w, y1 - y0); }
  g.strokeStyle = '#8d8d8d'; g.lineWidth = 1;
  g.beginPath();
  for (let x = e + 6; x < e + w; x += 6) { g.moveTo(x, y0); g.lineTo(x, y1); }
  for (let y = y0 + 7; y < y1; y += 7) { g.moveTo(e, y); g.lineTo(e + w, y); }
  g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1, y1); g.lineTo(x0, y1); g.stroke();
  for (const y of [y0, y1]) {
    disco(g, x0, y, 5, lado < 0 ? COR.vermelho : COR.azul);
    anel(g, x0, y, 5, '#111', 2);
  }
}

function jogador(g, p, cor, nome) {
  const x = PX(p[0]), y = PY(p[1]);
  g.beginPath(); g.ellipse(x + 2.5, y + 3.5, 11, 10, 0, 0, 7); g.fillStyle = 'rgba(0,0,0,.32)'; g.fill();
  disco(g, x, y, 11, cor);
  anel(g, x, y, 11, '#111', 2.5);
  g.font = 'bold 11px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.fillText(nome, x, y + .5);
}

function topo(g, q) {
  g.fillStyle = '#17101f'; g.fillRect(0, 0, W, TOPO);
  g.fillStyle = '#9b10e0'; g.fillRect(0, TOPO - 2, W, 2);
  g.textBaseline = 'middle';
  if (LOGO?.complete && LOGO.naturalWidth) g.drawImage(LOGO, 8, 1, 15, 22);
  else { disco(g, 15, 12, 5, ROXO_VIVO); disco(g, 15, 12, 2, LILAS); }
  g.font = 'bold 12px Arial'; g.textAlign = 'left'; g.fillStyle = '#fff';
  g.fillText('JOJO Haxball · haxballboard.netlify.app', 29, 12.5);
  g.textAlign = 'right'; g.fillStyle = '#e9d5ff';
  g.fillText(`Lance ${q.passo + 1}/${q.total}`, W - 10, 12.5);
}

function rastro(g, linha, i) {
  const q = linha[i];
  g.save(); g.lineCap = 'round'; g.strokeStyle = ROXO_VIVO;
  for (let k = 5; k > 0; k--) {
    const a = linha[i - k], b = linha[i - k + 1];
    if (!a || !b || a.passo !== q.passo || dist(a.f.b, b.f.b) < 2) continue;
    const chute = q.voo?.tipo === 'chute';
    g.globalAlpha = (chute ? .8 : .45) * (1 - (k - 1) / 5);
    g.lineWidth = (chute ? 6 : 4) - k * .6;
    g.beginPath(); g.moveTo(PX(a.f.b[0]), PY(a.f.b[1])); g.lineTo(PX(b.f.b[0]), PY(b.f.b[1])); g.stroke();
  }
  g.restore();
}

function bola(g, p) {
  const x = PX(p[0]), y = PY(p[1]);
  disco(g, x, y, 9.5, 'rgba(185,23,255,.22)');
  disco(g, x, y, 7.5, 'rgba(185,23,255,.38)');
  disco(g, x, y, 5.5, ROXO);
  anel(g, x, y, 5.5, '#24063a', 1.4);
  disco(g, x - .6, y - .6, 2.3, LILAS);
}

function desenha(g, linha, i) {
  const q = linha[i], f = q.f;
  // um único clarão roxo na goleira, sumindo em 0,4s
  const flash = q.gol != null && q.gol < 8 ? .7 * (1 - q.gol / 8) : 0;
  campo(g);
  goleira(g, -1, q.lado < 0 ? flash : 0);
  goleira(g, 1, q.lado > 0 ? flash : 0);
  rastro(g, linha, i);

  f.d.forEach((p, k) => jogador(g, p, COR.azul, NOMES[k]));
  f.a.forEach((p, k) => jogador(g, p, COR.vermelho, NOMES[k]));

  // defesa: halo roxo no goleiro e etiqueta pequena
  if (q.defesa != null) {
    const x = PX(f.d[0][0]), y = PY(f.d[0][1]);
    anel(g, x, y, 14.5, ROXO_VIVO, 3);
    anel(g, x, y, 17.5, 'rgba(185,23,255,.35)', 2.5);
    const ey = y + 26;
    g.fillStyle = '#24063a'; g.fillRect(x - 24, ey - 7, 48, 14);
    g.font = 'bold 9px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = LILAS; g.fillText('DEFESA', x, ey + .5);
  }
  bola(g, f.b);

  // toque leve só na saída do chute
  for (let k = 0; k < 3; k++) {
    const a = linha[i - k];
    if (a?.ev.solta !== 'chute' || a.passo !== q.passo || !a.voo) continue;
    anel(g, PX(a.voo.de[0]), PY(a.voo.de[1]), 8 + k * 3, `rgba(241,214,255,${.8 - k * .25})`, 1.6);
  }
  if (q.ev.roubo != null) anel(g, PX(f.d[q.ev.roubo][0]), PY(f.d[q.ev.roubo][1]), 15, '#ff9d9d', 1.5);
  topo(g, q);
}

// ---------- GIF89a ----------
function lzw(indices, minCode) {
  const out = []; let cur = 0, bits = 0, dict, size, next;
  const emit = c => { cur |= c << bits; bits += size; while (bits >= 8) { out.push(cur & 255); cur >>>= 8; bits -= 8; } };
  const reset = () => { dict = new Map(); next = (1 << minCode) + 2; size = minCode + 1; };
  reset(); emit(1 << minCode);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i], key = (prefix << 8) | k, found = dict.get(key);
    if (found !== undefined) { prefix = found; continue; }
    emit(prefix);
    if (next < 4096) { dict.set(key, next++); if (next - 1 === (1 << size) && size < 12) size++; }
    else { emit(1 << minCode); reset(); }
    prefix = k;
  }
  emit(prefix); emit((1 << minCode) + 1);
  if (bits > 0) out.push(cur & 255);
  return out;
}

// paleta tirada da própria cena (o 3-3-2 antigo deixava o cinza esverdeado)
function montaPaleta(amostras) {
  const conta = new Map();
  for (const img of amostras) for (let i = 0; i < img.length; i += 4) {
    const c = (img[i] << 16) | (img[i + 1] << 8) | img[i + 2];
    conta.set(c, (conta.get(c) || 0) + 1);
  }
  const rgb = c => [c >> 16, (c >> 8) & 255, c & 255];
  const pal = [0x4c4c4c, 0x626262, 0x6e6e6e, 0xffffff, 0x111111, 0xe53935, 0x1e88e5,
    0x9b10e0, 0xb917ff, 0xf1d6ff, 0x24063a, 0x17101f].map(rgb);
  const ordem = [...conta].sort((a, b) => b[1] - a[1]);
  for (const min of [220, 40, 0]) for (const [c] of ordem) {
    if (pal.length >= 127) break;
    const p = rgb(c);
    if (pal.every(q => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 > min)) pal.push(p);
  }
  while (pal.length < 128) pal.push([0, 0, 0]);
  return pal; // índice 127 = transparente
}

function gerar(passos, opts = {}) {
  const chainOf = opts.chainOf || (o => [o?.k, ...(o?.seq?.length ? o.seq : o?.f ? [o.f] : [])].filter(Boolean));
  const validos = (passos || []).filter(p => p?.frames?.length);
  if (!validos.length) throw new Error('jogada sem frames');
  const linha = montaLinha(validos, chainOf);

  const cv = opts.criaCanvas ? opts.criaCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = cv.getContext('2d', { willReadFrequently: true });
  const pixels = i => { desenha(g, linha, i); return g.getImageData(0, 0, W, H).data; };

  // amostra para a paleta: espalhados + todos os momentos especiais
  const chaves = new Set([0, linha.length - 1]);
  linha.forEach((q, i) => {
    if (i % 25 === 0 || q.ev.solta || q.ev.defesa || q.ev.roubo != null || q.gol === 0 || q.gol === 4) chaves.add(i);
  });
  const pal = montaPaleta([...chaves].map(pixels));
  const cache = new Map();
  const indice = (r, gr, b) => {
    const c = (r << 16) | (gr << 8) | b;
    let v = cache.get(c);
    if (v === undefined) {
      let melhor = Infinity;
      for (let k = 0; k < 127; k++) {
        const p = pal[k], d = (p[0] - r) ** 2 + (p[1] - gr) ** 2 + (p[2] - b) ** 2;
        if (d < melhor) { melhor = d; v = k; }
      }
      cache.set(c, v);
    }
    return v;
  };

  // quadros: só o retângulo que mudou, resto transparente
  const quadros = []; let tela = null;
  // jogadas longas: metade dos quadros com o dobro do tempo (mesma velocidade)
  const salto = linha.length > 300 ? 2 : 1;
  for (let i = 0; i < linha.length; i += salto) {
    if (i + salto >= linha.length) i = linha.length - 1;
    const img = pixels(i), idx = new Uint8Array(W * H);
    for (let p = 0; p < idx.length; p++) idx[p] = indice(img[p * 4], img[p * 4 + 1], img[p * 4 + 2]);
    const cs = QUADRO_CS * salto;
    if (!tela) { quadros.push({ x: 0, y: 0, w: W, h: H, dados: idx, cs: INICIO_CS }); tela = idx; continue; }
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let p = 0; p < idx.length; p++) if (idx[p] !== tela[p]) {
      const x = p % W, y = (p / W) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) { quadros[quadros.length - 1].cs += cs; continue; }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, dados = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = (y + y0) * W + x + x0;
      dados[y * w + x] = idx[p] === tela[p] ? 127 : idx[p];
    }
    quadros.push({ x: x0, y: y0, w, h, dados, cs });
    tela = idx;
  }
  quadros[quadros.length - 1].cs += FIM_CS;

  const out = [];
  const txt = s => { for (const c of s) out.push(c.charCodeAt(0)); };
  const u16 = v => out.push(v & 255, (v >> 8) & 255);
  txt('GIF89a'); u16(W); u16(H); out.push(0xF6, 0, 0); // paleta global de 128
  for (const p of pal) out.push(p[0], p[1], p[2]);
  txt('!\xFF\x0BNETSCAPE2.0\x03\x01\x00\x00\x00'); // loop infinito
  for (const q of quadros) {
    txt('!\xF9\x04'); out.push(0x05); u16(q.cs); out.push(127, 0);
    out.push(0x2C); u16(q.x); u16(q.y); u16(q.w); u16(q.h); out.push(0, 7);
    const data = lzw(q.dados, 7);
    for (let i = 0; i < data.length; i += 255) {
      const n = Math.min(255, data.length - i);
      out.push(n);
      for (let k = 0; k < n; k++) out.push(data[i + k]);
    }
    out.push(0);
  }
  out.push(0x3B);

  return {
    bytes: new Uint8Array(out), largura: W, altura: H, quadros: quadros.length,
    duracaoS: quadros.reduce((t, q) => t + q.cs, 0) / 100,
    eventos: {
      passes: linha.filter(q => q.ev.solta === 'passe').length,
      chutes: linha.filter(q => q.ev.solta === 'chute').length,
      gol: linha.some(q => q.gol === 0), defesa: linha.some(q => q.ev.defesa),
      roubo: linha.some(q => q.ev.roubo != null)
    }
  };
}

root.JojoGif = { gerar };
})(typeof window !== 'undefined' ? window : globalThis);

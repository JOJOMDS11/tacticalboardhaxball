// Coleta nick REAL do replay bruto .hbr2 (backfill + daqui pra frente).
// Memoria/cofre so guardam papel/time (VL azul), nao nick. Este script
// tenta inflar o corpo comprimido do HBR2 e extrair strings UTF-8;
// filtra mapa/arquivo/papel. Sem nick achado = posta vazio honesto,
// nunca inventa nome. Uso na VPS: node coletar-nomes-hbr2.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOTS = ['/var/lib/jojo-hbr2-agent', '/opt/jojo-hbr2-agent'];
const LIMITE = Number(process.env.THOR_NOMES_LIMITE || 400);
const arquivos = [];
for (const root of ROOTS) {
  const pilha = [root];
  while (pilha.length && arquivos.length < LIMITE) {
    const dir = pilha.pop();
    let itens = [];
    try { itens = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const it of itens) {
      const p = path.join(dir, it.name);
      if (it.isDirectory()) pilha.push(p);
      else if (it.name.toLowerCase().endsWith('.hbr2')) arquivos.push(p);
      if (arquivos.length >= LIMITE) break;
    }
  }
}
const LIXO = /futsal|bazinga|haxball|haxmaps|stadium|https?:|\.hbr2$|^HBR2$|^(GK|VL|PV)\s+(azul|vermelho)$/i;
function stringsDe(buf) {
  const txt = buf.toString('utf8');
  return txt.match(/[\p{L}\p{N}][\p{L}\p{N} _.\-]{1,38}/gu) || [];
}
function candidatosDoArquivo(file) {
  const data = fs.readFileSync(file);
  const achados = new Set();
  const tentativas = [data];
  for (let off = 0; off <= 64 && off < data.length; off++) {
    for (const fn of [zlib.inflateSync, zlib.inflateRawSync, zlib.gunzipSync]) {
      try { tentativas.push(fn(data.subarray(off))); } catch {}
    }
  }
  for (const buf of tentativas)
    for (const s of stringsDe(buf)) {
      const nome = s.trim().replace(/\s+/g, ' ');
      if (nome.length >= 3 && nome.length <= 40 && /[aeiouáéíóúâêôãõ]/i.test(nome) && !/^[a-z]{2,3}$/.test(nome) && !LIXO.test(nome) &&
          /[\p{L}]/u.test(nome) && !/^[\d\s_.\-]+$/.test(nome))
        achados.add(nome);
    }
  return achados;
}
const contagem = new Map();
let comNick = 0;
for (const file of arquivos) {
  let nomes = new Set();
  try { nomes = candidatosDoArquivo(file); } catch {}
  // Nick plausivel repete entre replays; string solta de 1 replay e ruido.
  if (nomes.size) comNick++;
  for (const nome of nomes) contagem.set(nome, (contagem.get(nome) || 0) + 1);
}
const jogadores = [...contagem.entries()]
  .filter(([, n]) => n >= 5)
  .sort((a, b) => b[1] - a[1]).slice(0, 300)
  .map(([nome, jogadas]) => ({ nome, jogadas, bom: 0, duvida: jogadas, ruim: 0 }));
console.log('COLETA NOMES arquivos', arquivos.length, 'com candidato', comNick,
  'nomes plausiveis repetidos>=5', jogadores.length);
console.log('NOMES', jogadores.slice(0, 30).map(j => j.nome + ' x' + j.jogadas).join(' | ') || '(nenhum)');
// Posta pro site (adm) se tiver env da VPS.
const env = {};
try {
  for (const linha of fs.readFileSync('/opt/jojo-hbr2-agent/thor-schedule.env', 'utf8').split('\n')) {
    const i = linha.indexOf('=');
    if (i > 0 && !linha.trim().startsWith('#'))
      env[linha.slice(0, i).trim()] = linha.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
} catch {}
const base = (env.THOR_API_BASE || 'https://haxballboard.netlify.app/api/thor-review').replace(/\/$/, '');
if (env.THOR_OWNER_PASSWORD) {
  const login = await fetch(base + '/login', { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password: env.THOR_OWNER_PASSWORD }) });
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const r = await fetch(base + '/jogadores-notados', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ jogadores, arquivosLidos: arquivos.length,
      comNick, source: 'vps replay bruto inflate+strings' }) });
  console.log('POST /jogadores-notados HTTP', r.status);
} else console.log('Sem THOR_OWNER_PASSWORD no env: coleta nao postada.');
console.log('RESUMO: nomes coleta arquivos=' + arquivos.length +
  ' nomes=' + jogadores.length +
  (jogadores.length ? ' nick plausivel postado (conferir na tela)' : ' sem nick real na fonte (lixo 2 letras removido, nada inventado)'));

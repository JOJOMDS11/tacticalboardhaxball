#!/usr/bin/env node
// Ponte automática coletor TheHax (filtrado Bazinga x3) -> ingest -> memória.
//
// Por que a memória estava presa em 240: o estudo lê replay-features.jsonl,
// mas nada alimentava esse arquivo. Este script fecha o circuito numa rodada:
//   1. conta registros da memória (streaming em Buffer, ver abaixo);
//   2. roda UMA rodada do coletor filtrado (UMA_VEZ=1, teto de downloads);
//   3. varre fila/inbox atrás de .hbr2 desconhecido do manifest/memória,
//      fila nova do coletor primeiro, backlog depois, lote pequeno;
//   4. copia o lote pra replay-inbox-auto e roda o ingest-thor-replays.mjs
//      (quem decide Bazinga x3 3x3 continua sendo o ingest, como sempre);
//   5. registra veredito/retry, apaga cópia staged terminal e imprime
//      RESUMO com memoria antes -> depois, mesmo em falha parcial.
//
// Correção do OOM de 29/12 (core-dump, heap 190MB, memoria presa em 240):
// contarMemoria usava `carry = text.slice(-128)` em chunks de string de
// 1MB. Slice de string no V8 segura a string-mãe, então a cadeia de carry
// retinha o jsonl de 211MB inteiro no heap — a 1ª contagem já enchia o
// teto de 192MB e a 2ª (depois do ingest) estourava. Agora tudo é Buffer:
// conta byte \n, regex em latin1 por chunk com overlap copiado em Buffer,
// nenhuma string grande retida. O memoryIds do ingest tinha o mesmo bug e
// foi corrigido junto. Lote caiu de 40 pra 10 candidatos por rodada.
//
// Descartado não repete: o ingest grava status/motivo no manifest a cada
// arquivo (descartado = sem partida Bazinga x3 3x3 aproveitável: backlog
// pré-filtro de outro mapa, curto/aquecimento ou sem 3x3 simultâneo).
// Rodada seguinte pula sha conhecido sem nem hashear (prefixo no nome da
// cópia staged), apaga cópia staged terminal e avança pro próximo lote e
// pra coleta nova. Erro/sem-veredito tem contador próprio
// (thor-coleta-ingest-estado.json): 3 tentativas e para de tentar.
// Rating externo nunca entra; nome de mapa nunca decide (filtro física).
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.THOR_DATA_DIR || '/var/lib/jojo-hbr2-agent';
const MEMORY = process.env.HBR2_REPLAY_FEATURES_FILE || path.join(DATA, 'replay-features.jsonl');
const MANIFEST = path.join(DATA, 'thor-ingest-manifest.json');
const REPORT = path.join(DATA, 'thor-ingest-report.json');
const ESTADO = path.join(DATA, 'thor-coleta-ingest-estado.json');
const STAGE = process.env.THOR_INBOX_AUTO || path.join(DATA, 'replay-inbox-auto');
const INGEST = process.env.THOR_INGEST_SCRIPT || path.join(ROOT, 'scripts', 'ingest-thor-replays.mjs');
// Lote adaptativo RAM/disco (VPS ~908MiB): ingest continua 1 a 1 em
// streaming, lote maior so reduz idas e vindas. Rodada repete lotes
// ate o orcamento de tempo/total, drenando o backlog da fila.
function loteAdaptativo() {
  const env = Number(process.env.THOR_INGEST_MAX_ARQUIVOS);
  if (env > 0) return Math.max(1, Math.min(25, env));
  let livreGB = 99;
  try { const st = fs.statfsSync(DATA); livreGB = st.bavail * st.bsize / 1e9; } catch {}
  const livreMB = os.freemem() / 1048576;
  if (livreGB < 0.8 || livreMB < 180) return 10;
  if (livreGB < 1.5 || livreMB < 300) return 20;
  return 25;
}
const MAX_STAGE = loteAdaptativo();
const MAX_TOTAL_RODADA = Math.max(MAX_STAGE, Math.min(120, Number(process.env.THOR_INGEST_MAX_TOTAL) || 60));
const ORCAMENTO_MS = Number(process.env.THOR_RODADA_ORCAMENTO_MS) || 12 * 60 * 1000;
const META_PARTIDAS_HORA = Number(process.env.THOR_META_PARTIDAS_HORA) || 20;
const COLETOR_TIMEOUT_MS = Number(process.env.THOR_COLETOR_TIMEOUT_MS) || 6 * 60 * 1000;
const INGEST_TIMEOUT_MS = Number(process.env.THOR_INGEST_TIMEOUT_MS) || 10 * 60 * 1000;
const MAX_TENTATIVAS = 3;

const log = (...a) => console.log('[coleta-ingest]', ...a);

// Contagem + ids da memória em streaming de Buffer. NUNCA voltar pra
// string com slice de carry: retém o arquivo inteiro no heap (OOM 29/12).
async function contarMemoria() {
  const ids = new Set();
  if (!fs.existsSync(MEMORY)) return { registros: 0, ids };
  let registros = 0;
  let overlap = Buffer.alloc(0);
  for await (const chunk of fs.createReadStream(MEMORY, { highWaterMark: 256 * 1024 })) {
    for (let i = 0; i < chunk.length; i++) if (chunk[i] === 0x0a) registros++;
    // Scan em Buffer: capture de regex é slice e segura o chunk inteiro
    // no heap (mesma família do OOM); Buffer.toString cria string nova.
    const buf = Buffer.concat([overlap, chunk]);
    const marca = Buffer.from('"sourceReplayId":');
    for (let i = buf.indexOf(marca); i >= 0; i = buf.indexOf(marca, i + 1)) {
      let j = i + marca.length;
      while (j < buf.length && (buf[j] === 0x20 || buf[j] === 0x22)) j++;
      const ini = j; while (j < buf.length && /[0-9a-f]/.test(String.fromCharCode(buf[j]))) j++;
      if (j - ini >= 16) ids.add(buf.toString('latin1', ini, j));
    }
    // Cópia destacada dos últimos 256 bytes (cobre id cortado no chunk).
    overlap = Buffer.from(chunk.subarray(Math.max(0, chunk.length - 256)));
  }
  return { registros, ids };
}

// Manifest em streaming (regex por chunk, overlap em Buffer): sha -> veredito.
// Entrada é objeto raso com "status" primeiro; tentativas quando houver.
async function lerManifest() {
  const vereditos = new Map();
  let mapFilterVersion = null;
  if (!fs.existsSync(MANIFEST)) return { vereditos, mapFilterVersion };
  let overlap = Buffer.alloc(0);
  for await (const chunk of fs.createReadStream(MANIFEST, { highWaterMark: 256 * 1024 })) {
    const texto = Buffer.concat([overlap, chunk]).toString('latin1');
    for (const m of texto.matchAll(/"([0-9a-f]{64})"\s*:\s*\{\s*"status"\s*:\s*"(\w+)"([\s\S]{0,800}?)\}/g)) {
      const tent = /"tentativas"\s*:\s*(\d+)/.exec(m[3]);
      const reason = /"reason"\s*:\s*"(\w+)"/.exec(m[3]);
      vereditos.set(Buffer.from(m[1]).toString(), {
        status: Buffer.from(m[2]).toString(),
        tentativas: tent ? Number(tent[1]) : 0,
        reason: reason ? Buffer.from(reason[1]).toString() : null,
      });
    }
    for (const m of texto.matchAll(/"mapFilterVersion"\s*:\s*(\d+)/g)) {
      mapFilterVersion = Math.max(mapFilterVersion || 0, Number(m[1]));
    }
    overlap = Buffer.from(chunk.subarray(Math.max(0, chunk.length - 2048)));
  }
  return { vereditos, mapFilterVersion };
}

// Versão do filtro de mapa atual (thor-map-filter.mjs ao lado). Descartado
// por versão velha — ex.: decisão por nome nome_nao_e_bazinga_x3, que
// derrubava "Futsal x3  by Bazinga" com dois espaços — NÃO é morto pra
// sempre: reabre e reprocessa pelo filtro dimensão/física/3x3.
async function versaoFiltroAtual() {
  try {
    const mod = await import(path.join(ROOT, 'scripts', 'thor-map-filter.mjs'));
    return mod.MAP_FILTER_VERSION ?? null;
  } catch { return null; }
}

function lerEstado() {
  try {
    const e = JSON.parse(fs.readFileSync(ESTADO, 'utf8'));
    if (e && typeof e === 'object' && e.tentativas) return e;
  } catch {}
  return { tentativas: {} };
}
function salvarEstado(estado) {
  const tmp = ESTADO + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(estado, null, 1));
  fs.renameSync(tmp, ESTADO);
}

// Roda filho repassando saída pro journal e guardando só a cauda (Buffers,
// sem cadeia de slice de string retendo tudo).
function rodar(cmd, args, { cwd, env = {}, timeoutMs }) {
  return new Promise(resolve => {
    const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    const cauda = [];
    let caudaBytes = 0;
    const guardar = c => {
      process.stdout.write(c);
      cauda.push(c); caudaBytes += c.length;
      while (caudaBytes > 32768 && cauda.length > 1) caudaBytes -= cauda.shift().length;
    };
    child.stdout.on('data', guardar);
    child.stderr.on('data', guardar);
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.on('error', e => { clearTimeout(timer); resolve({ code: -1, out: Buffer.concat(cauda).toString('utf8'), erro: e.message }); });
    child.on('close', code => { clearTimeout(timer); resolve({ code, out: Buffer.concat(cauda).toString('utf8') }); });
  });
}

function acharColetor() {
  const candidatos = [
    process.env.THOR_COLETOR_JS,
    // O coletor que vai no zip (com fila.js/filtro-bazinga.js conhecidos
    // e testados) ganha do /opt/robo-replays antigo: foi o coletor de
    // origem desconhecida que falhou em silencio em 29/12 (exit 1, sem
    // linha RESUMO, memoria presa em 240 com o backlog ja limpo).
    path.join(ROOT, 'robo-replays', 'robo.js'),
    '/opt/robo-replays/robo.js',
  ].filter(Boolean);
  for (const js of candidatos) {
    const dir = path.dirname(js);
    // robo.js exige ./fila e ./filtro-bazinga do lado; sem fila ele nem sobe.
    if (fs.existsSync(js) && fs.existsSync(path.join(dir, 'fila.js')) &&
        fs.existsSync(path.join(dir, 'filtro-bazinga.js'))) return js;
    if (fs.existsSync(js)) log('coletor sem fila.js/filtro-bazinga.js do lado, ignorando:', js);
  }
  return null;
}

// Ultimas linhas uteis da saida do filho, pra cauda ir pro journal e o
// motivo entrar no RESUMO mesmo se o coletor crashar antes do RESUMO dele.
function caudaUtil(out, maxLinhas = 6) {
  return String(out || '')
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split('\n').map(l => l.trim()).filter(Boolean)
    .slice(-maxLinhas);
}
function motivoDaCauda(out, code) {
  const t = String(out || '');
  if (/LISTAGEM_VAZIA|listagem .*vazia/.test(t)) return 'listagem_vazia';
  if (/Executable doesn't exist|browserType\.launch|chromium.*(nao|não) (existe|encontrado)/i.test(t)) return 'chromium_ausente';
  if (/LOCK_OCUPADO|outro coletor rodando/.test(t)) return 'lock_ocupado';
  if (/vistos\.json/.test(t)) return 'vistos_invalido';
  const http = /HTTP[_ ](403|429|\d{3})/.exec(t);
  if (http) return 'http_' + http[1];
  const mod = /Cannot find module '([^']+)'/.exec(t);
  if (mod) return 'modulo_ausente:' + mod[1];
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|fetch failed/.test(t)) return 'rede';
  return 'exit_' + code;
}

function listarHbr2(dir, acc = [], profundidade = 0) {
  if (profundidade > 4 || acc.length > 3000) return acc;
  let entradas;
  try { entradas = fs.readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  for (const e of entradas) {
    if (e.isSymbolicLink()) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (/quarantine|quarentena|node_modules/i.test(e.name)) continue;
      listarHbr2(p, acc, profundidade + 1);
    } else if (/\.hbr2$/i.test(e.name)) {
      try { const st = fs.statSync(p); acc.push({ file: p, mtime: st.mtimeMs, size: st.size }); } catch {}
    }
  }
  return acc;
}

const shaFile = file => new Promise((resolve, reject) => {
  const h = createHash('sha256');
  fs.createReadStream(file).on('data', c => h.update(c)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
});

// Governador de vazao (jojos: nao foder a VPS ~908MiB/6,7GB):
// HBRA+TheHax JUNTOS (sequencial, nunca paralelo pesado) dentro do
// teto; apertou RAM/disco/load -> alterna 1 fonte/rodada; critico ->
// so backlog pequeno, sem download. 403/429 -> backoff persistido da
// fonte (429=2h, 403=6h), a outra continua. Orcamento por hora por
// fonte gravado no estado: HBRA <=40 downloads/h, TheHax <=80/h.
const FONTES_ESTADO = path.join(DATA, 'thor-coleta-fontes-estado.json');
const LIMITE_HORA = { hbra: Number(process.env.HBRA_LIMITE_HORA) || 40,
  thehax: Number(process.env.THEHAX_LIMITE_HORA) || 80 };
function lerFontesEstado() {
  try { const e = JSON.parse(fs.readFileSync(FONTES_ESTADO, 'utf8'));
    if (e && typeof e === 'object') return e; } catch {}
  return {};
}
function salvarFontesEstado(e) {
  try { const tmp = FONTES_ESTADO + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(e, null, 1));
    fs.renameSync(tmp, FONTES_ESTADO); } catch {}
}
export function decidirModoColeta({ livreMB, livreGB, load1 }) {
  if (livreMB < 180 || livreGB < 0.8 || load1 > 2) return 'backlog';
  if (livreMB < 300 || livreGB < 1.5 || load1 > 1.2) return 'alterna';
  return 'ambas';
}
export function fonteDaJanela(agoraMs = Date.now()) {
  return Math.floor(agoraMs / 1800000) % 2 === 0 ? 'hbra' : 'thehax';
}
function pressaoVps() {
  let livreGB = 99;
  try { const st = fs.statfsSync(DATA); livreGB = st.bavail * st.bsize / 1e9; } catch {}
  return { livreMB: Math.round(os.freemem() / 1048576),
    livreGB: Math.round(livreGB * 10) / 10,
    load1: Math.round((os.loadavg()[0] || 0) * 100) / 100 };
}

async function main() {
  const inicioRodada = Date.now();
  let partidasRodada = 0, lotesRodada = 0;
  fs.mkdirSync(DATA, { recursive: true });
  fs.mkdirSync(STAGE, { recursive: true });
  const antes = await contarMemoria();
  log('memória antes:', antes.registros, 'registros | lote máx', MAX_STAGE, 'candidatos');
  let coletor = 'pulado', coletorDetalhe = '';
  let ingest = 'sem-candidato', ingestDetalhe = '';
  let staged = 0;
  const pressao = pressaoVps();
  const modoColeta = decidirModoColeta(pressao);
  const fontesEstado = lerFontesEstado();
  const agoraMs = Date.now();
  const emBackoff = f => Number(fontesEstado[f]?.backoffAte || 0) > agoraMs;
  const usadosHora = f => (fontesEstado[f]?.downloads || [])
    .filter(t => agoraMs - t < 3600000).length;
  const restanteHora = f => Math.max(0, LIMITE_HORA[f] - usadosHora(f));
  let fontesPermitidas = modoColeta === 'ambas' ? ['thehax', 'hbra']
    : modoColeta === 'alterna' ? [fonteDaJanela(agoraMs)] : [];
  fontesPermitidas = fontesPermitidas.filter(f =>
    !emBackoff(f) && restanteHora(f) > 0);
  const fonteUsada = fontesPermitidas.length === 2 ? 'ambas'
    : fontesPermitidas[0] || 'backlog';
  const backoffTxt = ['thehax', 'hbra'].filter(emBackoff)
    .map(f => f + '_ate_' + new Date(fontesEstado[f].backoffAte)
      .toISOString().slice(11, 16) + 'Z').join(',') || 'nenhum';
  log('governador:', 'modo=' + modoColeta, 'fonte=' + fonteUsada,
    'ram_livre_mb=' + pressao.livreMB, 'disco_livre_gb=' + pressao.livreGB,
    'load1=' + pressao.load1, 'backoff=' + backoffTxt,
    'hbra_hora=' + usadosHora('hbra') + '/' + LIMITE_HORA.hbra,
    'thehax_hora=' + usadosHora('thehax') + '/' + LIMITE_HORA.thehax);
  const registrarFonte = (f, baixou, motivo) => {
    fontesEstado[f] = fontesEstado[f] || {};
    const lista = (fontesEstado[f].downloads || [])
      .filter(t => agoraMs - t < 3600000);
    for (let i = 0; i < (Number(baixou) || 0); i++) lista.push(agoraMs);
    fontesEstado[f].downloads = lista.slice(-200);
    if (motivo === 'http_429' || motivo === '429')
      fontesEstado[f].backoffAte = agoraMs + 2 * 3600000;
    else if (motivo === 'http_403' || motivo === '403')
      fontesEstado[f].backoffAte = agoraMs + 6 * 3600000;
    else if (!motivo) delete fontesEstado[f].backoffAte;
    salvarFontesEstado(fontesEstado);
  };
  try {
    // 1) Coletor TheHax filtrado, uma rodada com teto (se permitido).
    if (process.env.THOR_PULAR_COLETOR !== '1' &&
        fontesPermitidas.includes('thehax')) {
      const js = acharColetor();
      if (!js) {
        coletor = 'falhou(ausente)';
        coletorDetalhe = 'baixou=0 enfileirado=0 outroMapa=0';
        log('ERRO: coletor TheHax com fila.js+filtro-bazinga.js não encontrado (robo-replays/robo.js nem /opt/robo-replays/robo.js). Backlog ainda é processado.');
      } else {
        log('rodando coletor filtrado:', js);
        const r = await rodar(process.execPath, [js], {
          cwd: path.dirname(js),
          env: { UMA_VEZ: '1', ACEITOS_POR_RODADA: process.env.ACEITOS_POR_RODADA || '15',
                 MAX_DOWNLOADS_RODADA: String(Math.min(
                   Number(process.env.MAX_DOWNLOADS_RODADA) || 40,
                   restanteHora('thehax'))),
                 THOR_COLETOR_PARALELO: '2', THOR_COLETOR_ESPERA_MS: '400' },
          timeoutMs: COLETOR_TIMEOUT_MS,
        });
        const m = /RESUMO: (?:fonte=thehax )?rodada baixou (\d+) \| Bazinga enfileirado (\d+) \| descartado outro mapa (\d+) \| repetido (\d+) \| inconclusivo fail-open (\d+) \| erro (\d+)(?: \| motivo=(\S+))?/.exec(r.out);
        if (m) {
          coletorDetalhe = `baixou=${m[1]} enfileirado=${m[2]} outroMapa=${m[3]} repetido=${m[4]} inconclusivo=${m[5]} erro=${m[6]}`;
          // Motivo no RESUMO do coletor (403/429, playwright, lock...)
          // = rodada incompleta, mesmo se ele tiver enfileirado algo.
          coletor = (r.code === 0 && !m[7]) ? 'ok' : `falhou(${m[7] || 'exit_' + r.code})`;
          registrarFonte('thehax', m[1], m[7] || null);
          log('coletor terminou:', coletor, '|', coletorDetalhe);
        } else {
          // Crash antes do RESUMO dele: cauda vai pro journal e o
          // motivo entra no nosso RESUMO. Nunca "falhou sem linha".
          const motivo = motivoDaCauda(r.out, r.code);
          coletor = `falhou(${motivo})`;
          coletorDetalhe = 'baixou=0 enfileirado=0 outroMapa=0 sem_RESUMO_do_coletor';
          log('coletor terminou:', coletor, '| sem linha RESUMO dele; cauda da saida:');
          for (const linha of caudaUtil(r.out)) log('  coletor>', linha.slice(0, 300));
          if (!caudaUtil(r.out).length) log('  coletor> (nenhuma saida stdout/stderr)');
        }
      }
    }

    // 1b) Coletor HBRA (lista publica Latest, triagem 3v3 Futsal
    // LatAm/futsal, fonte All): mesma fila, rating nunca entra.
    // Falha dele nao derruba TheHax nem backlog.
    if (process.env.THOR_PULAR_HBRA !== '1' &&
        fontesPermitidas.includes('hbra')) {
      const hbraJs = path.join(ROOT, 'robo-replays', 'hbra.js');
      if (fs.existsSync(hbraJs)) {
        const r = await rodar(process.execPath, [hbraJs], {
          cwd: path.dirname(hbraJs),
          env: { HBRA_ACEITOS_POR_RODADA: process.env.HBRA_ACEITOS_POR_RODADA || '15',
                 HBRA_MAX_DOWNLOADS_RODADA: String(Math.min(
                   Number(process.env.HBRA_MAX_DOWNLOADS_RODADA) || 20,
                   restanteHora('hbra'))),
                 HBRA_PAGINAS: '8', HBRA_ESPERA_MS: '800' },
          timeoutMs: COLETOR_TIMEOUT_MS,
        });
        const m = /RESUMO: fonte=hbra rodada baixou (\d+) \| Bazinga enfileirado (\d+) \| descartado outro mapa (\d+) \| repetido (\d+) \| inconclusivo fail-open (\d+) \| erro (\d+)(?: \| motivo=(\S+))?/.exec(r.out);
        if (m) {
          coletorDetalhe += ` hbra_baixou=${m[1]} hbra_enfileirado=${m[2]} hbra_outroMapa=${m[3]}`;
          registrarFonte('hbra', m[1], m[7] || null);
          log('coletor HBRA terminou:', m[7] ? 'falhou(' + m[7] + ')' : 'ok', '| enfileirado', m[2]);
          if (coletor === 'pulado') coletor = m[7] ? `falhou(hbra_${m[7]})` : 'ok';
        } else {
          coletorDetalhe += ' hbra_sem_RESUMO';
          log('coletor HBRA sem RESUMO; cauda:', caudaUtil(r.out).join(' / ').slice(0, 300));
        }
      }
    }

    // 2) Conhecidos: memória + manifest terminal + retry esgotado.
    const { vereditos: manifest, mapFilterVersion: manifestVersao } = await lerManifest();
    const filtroVersao = await versaoFiltroAtual();
    const descartadoVelhoReabre = filtroVersao !== null && (manifestVersao || 0) < filtroVersao;
    if (descartadoVelhoReabre) log('filtro de mapa v' + filtroVersao + ' > manifest v' + (manifestVersao || 0) +
      ': descartado antigo (ex. decisao por nome) reabre pra reprocessar por dimensao/fisica/3x3');
    const estado = lerEstado();
    const conhecidos = new Set(antes.ids);
    let reabertos = 0;
    for (const [sha, v] of manifest) {
      if (v.status === 'descartado' && descartadoVelhoReabre) { reabertos++; continue; }
      if (v.status !== 'erro' || v.tentativas >= MAX_TENTATIVAS) conhecidos.add(sha);
    }
    if (reabertos) log('descartados antigos reabertos pra reprocessar:', reabertos);
    for (const [sha, t] of Object.entries(estado.tentativas)) {
      if ((t?.n || 0) >= MAX_TENTATIVAS) conhecidos.add(sha);
    }
    const prefixosConhecidos = new Set([...conhecidos].map(s => s.slice(0, 16)));

    // 3) Candidatos: fila nova do coletor primeiro, backlog depois,
    //    cópia staged (retry) por último. Dentro do grupo, mais novo antes.
    const pastas = process.env.THOR_COLETA_PASTAS
      ? process.env.THOR_COLETA_PASTAS.split(',').filter(Boolean).map((dir, i) => ({ dir, origem: 'pasta' + i, prio: i }))
      : [
          { dir: '/opt/robo-replays/fila', origem: 'fila-coletor', prio: 0 },
          { dir: path.join(ROOT, 'robo-replays', 'fila'), origem: 'fila-coletor', prio: 0 },
          { dir: path.join(DATA, 'replay-inbox'), origem: 'backlog-inbox', prio: 1 },
          { dir: path.join(DATA, 'thehax-fila-raiz'), origem: 'backlog-thehax', prio: 1 },
          { dir: STAGE, origem: 'stage-retry', prio: 2 },
        ];
    const vistosArquivo = new Set();
    const candidatos = [];
    for (const { dir, origem, prio } of pastas) {
      const achados = listarHbr2(dir);
      if (achados.length) log('candidatos em', origem, dir + ':', achados.length);
      for (const item of achados) {
        if (vistosArquivo.has(item.file) || item.size === 0 || item.size > 64 * 1024 * 1024) continue;
        vistosArquivo.add(item.file);
        candidatos.push({ ...item, origem, prio });
      }
    }
    candidatos.sort((a, b) => a.prio - b.prio || b.mtime - a.mtime);
    log('arquivos .hbr2 candidatos:', candidatos.length);

    // 4) Lotes repetidos ate drenar desconhecidos, teto total ou
    // orcamento de tempo da rodada (timer 30min nao sobrepoe).
    let jaConhecidos = 0, copiasApagadas = 0, cursorCand = 0;
    while (staged < MAX_TOTAL_RODADA && Date.now() - inicioRodada < ORCAMENTO_MS) {
    const lote = [];
    for (; cursorCand < candidatos.length; cursorCand++) {
      const item = candidatos[cursorCand];
      if (lote.length >= MAX_STAGE) break;
      const prefixo = /^([0-9a-f]{16})-/.exec(path.basename(item.file))?.[1];
      if (prefixo && prefixosConhecidos.has(prefixo)) {
        jaConhecidos++;
        // Cópia staged terminal não precisa ficar ocupando a pasta.
        if (path.dirname(item.file) === STAGE) { try { fs.unlinkSync(item.file); copiasApagadas++; } catch {} }
        continue;
      }
      const sha = await shaFile(item.file).catch(() => null);
      if (!sha) continue;
      if (conhecidos.has(sha)) {
        jaConhecidos++;
        if (path.dirname(item.file) === STAGE) { try { fs.unlinkSync(item.file); copiasApagadas++; } catch {} }
        continue;
      }
      const destino = path.join(STAGE, `${sha.slice(0, 16)}-${path.basename(item.file).replace(/^[0-9a-f]{16}-/, '')}`);
      if (path.resolve(item.file) !== path.resolve(destino) && !fs.existsSync(destino)) {
        fs.copyFileSync(item.file, destino);
      }
      conhecidos.add(sha);
      prefixosConhecidos.add(sha.slice(0, 16));
      lote.push({ sha, destino, origem: item.origem });
    }
    if (!lote.length) break;
    lotesRodada++;
    staged += lote.length;
    log('lote', lotesRodada, 'desconhecidos staged pro ingest:', lote.length, '(total rodada', staged + ')',
      lote.length ? '(' + lote.map(l => l.origem).join(',') + ')' : '',
      '| já conhecidos pulados:', jaConhecidos, '| cópias staged terminais apagadas:', copiasApagadas);

    // 5) Ingest no lote (dedup/filtro Bazinga 3x3 são dele, um a um).
    if (staged > 0) {
      if (!fs.existsSync(INGEST)) {
        ingest = 'ausente';
        log('ERRO: ingest não encontrado:', INGEST);
      } else {
        log('rodando ingest em', STAGE);
        const r = await rodar(process.execPath, ['--max-old-space-size=160', INGEST, STAGE], {
          cwd: ROOT,
          env: { THOR_DATA_DIR: DATA, THOR_INGEST_MAX_MS: String(INGEST_TIMEOUT_MS) },
          timeoutMs: INGEST_TIMEOUT_MS + 60000,
        });
        ingest = r.code === 0 ? 'ok' : `falhou(${r.code})`;
        log('ingest terminou:', ingest);
        try {
          const rep = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
          partidasRodada += Number(rep.partidas) || 0;
          ingestDetalhe = `novos=${rep.novos} descartados=${rep.descartados} erros=${rep.erros} partidas=${rep.partidas}`;
        } catch {}
      }
      // Vereditos do lote: terminal apaga cópia staged; erro/sem-veredito
      // conta tentativa no estado e para depois de MAX_TENTATIVAS.
      const { vereditos: depoisManifest } = await lerManifest();
      let terminais = 0, retries = 0;
      for (const { sha, destino } of lote) {
        const v = depoisManifest.get(sha);
        if (v && v.status !== 'erro') {
          delete estado.tentativas[sha];
          try { fs.unlinkSync(destino); } catch {}
          terminais++;
        } else {
          const n = (estado.tentativas[sha]?.n || 0) + 1;
          estado.tentativas[sha] = { n, ultimo: v ? 'erro' : 'sem-veredito', em: new Date().toISOString() };
          retries++;
          if (n >= MAX_TENTATIVAS) { try { fs.unlinkSync(destino); } catch {} }
        }
      }
      salvarEstado(estado);
      const motivos = {};
      for (const { sha } of lote) {
        const v = depoisManifest.get(sha);
        if (v?.status === 'descartado') motivos[v.reason || 'sem_reason'] = (motivos[v.reason || 'sem_reason'] || 0) + 1;
      }
      const motivosTxt = Object.entries(motivos).map(([k, n]) => k + '=' + n).join(',');
      if (motivosTxt) ingestDetalhe = (ingestDetalhe + ' motivosDescartado=' + motivosTxt).trim();
      log('vereditos do lote: terminais registrados (não voltam)=', terminais, '| erro/sem-veredito p/ retry limitado=', retries,
        motivosTxt ? '| motivos descartado: ' + motivosTxt : '');
    }
    } // fim while lotes
  } catch (e) {
    // RESUMO sai mesmo em falha parcial; exit code visível, sem core-dump.
    console.error('[coleta-ingest] ERRO:', e.stack || e.message);
    process.exitCode = 1;
    ingestDetalhe = (ingestDetalhe + ' erro=' + e.message).trim();
  }

  const depois = await contarMemoria().catch(() => antes);
  const novos = depois.registros - antes.registros;
  const coletorFalhou = coletor === 'ausente' || coletor.startsWith('falhou');
  const ingestFalhou = ingest === 'ausente' || ingest.startsWith('falhou');
  const falhou = process.exitCode === 1 || coletorFalhou || ingestFalhou;
  const duracaoS = Math.max(1, Math.round((Date.now() - inicioRodada) / 1000));
  const partidasHora = Math.round((partidasRodada / (duracaoS / 3600)) * 10) / 10;
  console.log(`RESUMO: memoria ${antes.registros} -> ${depois.registros} registros (novos=${novos}) ` +
    `fonte_usada=${fonteUsada} modo=${modoColeta} limite_hbra_hora=${LIMITE_HORA.hbra} hbra_usados_hora=${usadosHora('hbra')} limite_thehax_hora=${LIMITE_HORA.thehax} backoff=${backoffTxt} ram_livre_mb=${pressao.livreMB} disco_livre_gb=${pressao.livreGB} lote=${MAX_STAGE} lotes=${lotesRodada} duracao_s=${duracaoS} partidas_rodada=${partidasRodada} partidas_hora=${partidasHora} meta_partidas_hora=${META_PARTIDAS_HORA} ` +
    `coletor=${coletor}${coletorDetalhe ? ' ' + coletorDetalhe : ''} staged=${staged} ingest=${ingest}` +
    `${ingestDetalhe ? ' ' + ingestDetalhe : ''} ` +
    (novos > 0
      ? 'OK fluxo coletor filtrado -> ingest -> memoria provado'
      : coletorFalhou
        ? 'FALHOU no coletor (bloqueio e ele, nao o ingest: backlog lixo descartado pelo filtro nao e falha) - cola o log acima'
        : ingestFalhou || process.exitCode === 1
          ? 'FALHOU nesta rodada - cola o log acima (sem OOM, descartado registrado nao repete)'
          : staged > 0
            ? 'rodada ok sem replay Bazinga novo: lote era backlog descartado pelo filtro (registrado no manifest, nao volta) - proxima rodada avanca'
            : 'rodada ok sem replay Bazinga novo desconhecido (nada inventado)'));
  if (falhou) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) ===
    fileURLToPath(import.meta.url)) main().catch(e => {
  console.error('[coleta-ingest] ERRO fatal:', e.stack || e.message);
  console.log('RESUMO: memoria ? -> ? registros FALHOU antes de contar - cola o log acima');
  process.exit(1);
});

// Coleta QUEM JOGOU via Haxball Replay Analyzer (HBRA), sem chat.
//
// Regra do jojos: nome só de quem estava em campo (matches[].players /
// teams), stats só fato (gols, assistências, passes, chutes, defesas,
// posse). Rating/nota externa do Analyzer NUNCA entra: não é lido, não
// é gravado em cache, log, memória, diário nem treino. A nota 1-10 do
// jogador é opinião do THOR, por critério próprio dele sobre os fatos.
// Gol contra é só fato registrado, sem culpa e sem pesar na nota.
//
// Chave só em env da VPS (HBRA_API_KEY ou THOR_HBRA_API_KEY, em
// thor-schedule.env ou ambiente). Nunca no chat, Git ou página.
// Sem chave: posta lista vazia honesta e apaga nome de chat antigo.
// Limites HBRA: 60 uploads/hora, 500/dia. Rodada padrão 20 replays
// novos, cache por sha256 no disco da VPS pra nunca reenviar o mesmo.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOTS = ['/var/lib/jojo-hbr2-agent', '/opt/jojo-hbr2-agent'];
const LIMITE_RODADA = Math.max(0, Math.min(50,
  Number(process.env.THOR_HBRA_LIMITE_RODADA || 20)));
const CACHE_PATH = process.env.THOR_HBRA_CACHE ||
  '/var/lib/jojo-hbr2-agent/thor-hbra-nomes-cache.json';

const env = { ...process.env };
try {
  for (const linha of fs.readFileSync(
    '/opt/jojo-hbr2-agent/thor-schedule.env', 'utf8').split('\n')) {
    const i = linha.indexOf('=');
    if (i > 0 && !linha.trim().startsWith('#')) {
      const k = linha.slice(0, i).trim();
      if (!env[k]) env[k] = linha.slice(i + 1).trim().replace(/^["']|["']$/g, '');
    }
  }
} catch {}
const HBRA_KEY = env.HBRA_API_KEY || env.THOR_HBRA_API_KEY || '';
const HBRA_BASE = (env.HBRA_API_BASE ||
  'https://api.haxball-replay-analyzer.com').replace(/\/$/, '');

function listarReplays() {
  const arquivos = [];
  for (const root of ROOTS) {
    const pilha = [root];
    while (pilha.length) {
      const dir = pilha.pop();
      let itens = [];
      try { itens = fs.readdirSync(dir, { withFileTypes: true }); }
      catch { continue; }
      for (const it of itens) {
        const p = path.join(dir, it.name);
        if (it.isDirectory()) {
          if (!/node_modules|\.git/.test(it.name)) pilha.push(p);
        } else if (it.name.toLowerCase().endsWith('.hbr2')) {
          try {
            const st = fs.statSync(p);
            if (st.size > 0 && st.size <= 10_000_000)
              arquivos.push({ path: p, size: st.size, mtime: st.mtimeMs });
          } catch {}
        }
      }
    }
  }
  // Mais recentes primeiro; duplicata por caminho/tamanho sai depois no sha.
  return arquivos.sort((a, b) => b.mtime - a.mtime);
}

function lerCache() {
  try {
    const c = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
    return c && typeof c === 'object' ? c : {};
  } catch { return {}; }
}
function salvarCache(cache) {
  try {
    fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
    const tmp = CACHE_PATH + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(cache));
    fs.renameSync(tmp, CACHE_PATH);
  } catch (e) { console.log('cache HBRA nao salvou:', e.message); }
}

// Só fato de quem jogou. Qualquer campo de rating externo é descartado
// aqui, antes de cache/memória: nem o nome do campo sobrevive.
function normalizarPartidas(payload) {
  const partidas = [];
  for (const m of payload?.matches || []) {
    const jogadores = [];
    for (const p of m?.players || []) {
      const nome = String(p?.nick || '').trim().slice(0, 60);
      if (!nome) continue;
      jogadores.push({
        nome, time: p.team === 'blue' ? 'blue' : 'red',
        gols: Number(p.goals) || 0,
        assistencias: Number(p.assists) || 0,
        chutes: Number(p.kicks) || 0,
        passes: Number(p.passes) || 0,
        chutesAGol: Number(p.shotsOnGoal) || 0,
        defesas: Number(p.saves) || 0,
        // Fato, sem culpa: não entra na nota nem no critério.
        golsContraFato: Number(p.ownGoals) || 0,
      });
    }
    // Quem jogou mesmo sem stat na tabela continua sendo quem jogou.
    const emCampo = new Set(jogadores.map(j => j.nome));
    for (const time of ['red', 'blue'])
      for (const nomeBruto of m?.teams?.[time]?.players || []) {
        const nome = String(nomeBruto || '').trim().slice(0, 60);
        if (nome && !emCampo.has(nome)) {
          jogadores.push({ nome, time, gols: 0, assistencias: 0,
            chutes: 0, passes: 0, chutesAGol: 0, defesas: 0,
            golsContraFato: 0 });
          emCampo.add(nome);
        }
      }
    if (jogadores.length) partidas.push({
      estadio: String(m?.stadium?.name || '').slice(0, 120),
      duracaoSegundos: Number(m?.duration?.seconds) || 0,
      placar: { red: Number(m?.score?.red) || 0,
        blue: Number(m?.score?.blue) || 0 },
      posse: { red: Number(m?.teamStats?.possessionPct?.red) || null,
        blue: Number(m?.teamStats?.possessionPct?.blue) || null },
      jogadores,
    });
  }
  return partidas;
}

const clampNota = v => Math.round(Math.max(1, Math.min(10, v)) * 10) / 10;

// Nota 1-10 é opinião do THOR sobre fato, critério próprio:
// passe = passes por chute; decisão = gol/assistência por partida e
// chute a gol; GK = defesas por partida; posição = posse do time nas
// partidas dele (contexto, peso menor). Drible/parede: API não mede,
// fica sem dados, nunca inventado. Gol contra fora da conta.
function agregar(cache) {
  const byName = new Map();
  for (const item of Object.values(cache)) {
    for (const partida of item.partidas || []) {
      for (const j of partida.jogadores || []) {
        const cur = byName.get(j.nome) || { nome: j.nome, partidas: 0,
          gols: 0, assistencias: 0, chutes: 0, passes: 0, chutesAGol: 0,
          defesas: 0, golsContraFato: 0, posseSoma: 0, posseN: 0,
          times: {} };
        cur.partidas++;
        cur.gols += j.gols; cur.assistencias += j.assistencias;
        cur.chutes += j.chutes; cur.passes += j.passes;
        cur.chutesAGol += j.chutesAGol; cur.defesas += j.defesas;
        cur.golsContraFato += j.golsContraFato;
        cur.times[j.time] = (cur.times[j.time] || 0) + 1;
        const posse = partida.posse?.[j.time];
        if (Number.isFinite(posse)) { cur.posseSoma += posse; cur.posseN++; }
        byName.set(j.nome, cur);
      }
    }
  }
  return [...byName.values()].map(j => {
    const criterios = {};
    if (j.chutes >= 5) criterios.passe = {
      nota: clampNota(3 + (j.passes / Math.max(1, j.chutes)) * 9),
      n: j.partidas, base: j.passes + ' passes / ' + j.chutes + ' chutes' };
    criterios.decisao = {
      nota: clampNota(4.5 + ((j.gols + j.assistencias) / j.partidas) * 3.5 +
        (j.chutesAGol / j.partidas) * 0.5),
      n: j.partidas,
      base: j.gols + ' gol(s), ' + j.assistencias + ' assistência(s) em ' +
        j.partidas + ' partida(s)' };
    if (j.defesas > 0) criterios.gk = {
      nota: clampNota(4.5 + (j.defesas / j.partidas) * 1.8),
      n: j.partidas, base: j.defesas + ' defesa(s)' };
    if (j.posseN) criterios.posicao = {
      nota: clampNota(5 + ((j.posseSoma / j.posseN) - 50) / 10),
      n: j.posseN,
      base: 'posse média do time ' +
        Math.round(j.posseSoma / j.posseN) + '%' };
    const pesos = { passe: 1, decisao: 1.4, gk: 1, posicao: 0.5 };
    let soma = 0, peso = 0;
    for (const [c, v] of Object.entries(criterios)) {
      soma += v.nota * pesos[c]; peso += pesos[c];
    }
    const notaThor = peso ? clampNota(soma / peso) : null;
    return {
      nome: j.nome, fonteTipo: 'hbra-api', jogadas: j.partidas,
      partidas: j.partidas, notaThor,
      bom: notaThor !== null && notaThor >= 6.2 ? j.partidas : 0,
      ruim: notaThor !== null && notaThor <= 4.8 ? j.partidas : 0,
      duvida: notaThor === null ||
        (notaThor > 4.8 && notaThor < 6.2) ? j.partidas : 0,
      criterios,
      criteriosSemDados: ['drible', 'parede'],
      fatos: { gols: j.gols, assistencias: j.assistencias,
        passes: j.passes, chutes: j.chutes, chutesAGol: j.chutesAGol,
        defesas: j.defesas, golsContraFato: j.golsContraFato,
        notaGolContra: 'fato registrado, sem culpa e fora da nota' },
    };
  }).sort((a, b) => (b.notaThor || 0) - (a.notaThor || 0) ||
    b.partidas - a.partidas).slice(0, 300);
}

const arquivos = listarReplays();
const cache = lerCache();
let enviados = 0, doCache = 0, erros = 0, ultimoErro = '';
if (HBRA_KEY) {
  for (const arq of arquivos) {
    let bytes;
    try { bytes = fs.readFileSync(arq.path); } catch { continue; }
    const sha = crypto.createHash('sha256').update(bytes).digest('hex');
    if (cache[sha]) { doCache++; continue; }
    if (enviados >= LIMITE_RODADA) break;
    try {
      const r = await fetch(HBRA_BASE + '/v1/stats?visibility=unlisted', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + HBRA_KEY,
          'Content-Type': 'application/octet-stream',
          'X-HBRA-Source': 'thor-jojo-haxball' },
        body: bytes,
      });
      enviados++;
      if (r.status === 429) {
        ultimoErro = 'limite HBRA (429), paro a rodada';
        console.log(ultimoErro);
        break;
      }
      if (!r.ok) {
        erros++;
        ultimoErro = 'HBRA HTTP ' + r.status;
        continue;
      }
      const payload = await r.json();
      cache[sha] = { partidas: normalizarPartidas(payload),
        coletadoEm: new Date().toISOString() };
      salvarCache(cache);
    } catch (e) {
      erros++; ultimoErro = String(e.message || e).slice(0, 160);
    }
    await new Promise(res => setTimeout(res, 1100));
  }
}

// Alguns em bom/ruim sem rating externo: limiar da nota THOR primeiro;
// se ficar tudo no meio, top/bottom 15% relativos com motivo escrito.
function classificarJogadores(jogadores) {
  const validos = jogadores.filter(j => Number.isFinite(j.notaThor));
  const qtd = validos.length >= 4
    ? Math.max(1, Math.min(Math.floor(validos.length / 3),
        Math.round(validos.length * 0.15))) : 0;
  const spread = validos.length > 1
    ? validos[0].notaThor - validos.at(-1).notaThor : 0;
  const top = new Set(spread > 0 ? validos.slice(0, qtd) : []);
  const bottom = new Set(spread > 0 && qtd > 0 ? validos.slice(-qtd) : []);
  return jogadores.map((j, i) => {
    let classe = j.notaThor === null ? 'duvida'
      : j.notaThor >= 6.2 ? 'bom' : j.notaThor <= 4.8 ? 'ruim' : 'duvida';
    let classeMotivo = classe === 'bom'
      ? 'bom pela nota THOR ' + j.notaThor.toFixed(1) + ' (limiar 6,2)'
      : classe === 'ruim'
        ? 'ruim pela nota THOR ' + j.notaThor.toFixed(1) + ' (limiar 4,8)'
        : 'dúvida: nota THOR no meio da régua ou sem nota ainda';
    if (classe === 'duvida' && top.has(j)) {
      classe = 'bom';
      classeMotivo = 'bom relativo: top ' + qtd + ' da lista atual (nota THOR ' +
        j.notaThor.toFixed(1) + '); amostra pequena, não é verdade absoluta';
    } else if (classe === 'duvida' && bottom.has(j)) {
      classe = 'ruim';
      classeMotivo = 'ruim relativo: bottom ' + qtd + ' da lista atual (nota THOR ' +
        j.notaThor.toFixed(1) + '); amostra pequena, não é verdade absoluta';
    }
    return { ...j, classe, classeMotivo, posicaoNotaThor: i + 1,
      bom: classe === 'bom' ? j.partidas : 0,
      ruim: classe === 'ruim' ? j.partidas : 0,
      duvida: classe === 'duvida' ? j.partidas : 0 };
  });
}
const jogadores = HBRA_KEY ? classificarJogadores(agregar(cache)) : [];
const fonte = HBRA_KEY
  ? 'HBRA API (quem jogou + stats fato; nota externa descartada, ' +
    'nota 1-10 é do THOR) · ' + enviados + ' replay(s) enviado(s) ' +
    'nesta rodada, ' + doCache + ' já em cache, limite ' +
    LIMITE_RODADA + '/rodada'
  : 'Sem HBRA_API_KEY no env da VPS: nome de chat removido, nenhum ' +
    'nome inventado. Chave só no env, nunca no chat/Git.';
console.log('COLETA HBRA arquivos', arquivos.length,
  'chave', HBRA_KEY ? 'presente' : 'ausente',
  'enviados', enviados, 'cache', doCache, 'erros', erros,
  ultimoErro || '');
console.log('JOGADORES quem jogou', jogadores.length,
  jogadores.slice(0, 20).map(j => j.nome + ' ' + j.classe + ' notaTHOR ' +
    (j.notaThor ?? 'sem dados')).join(' | ') || '(nenhum)');

const base = (env.THOR_API_BASE ||
  'https://haxballboard.netlify.app/api/thor-review').replace(/\/$/, '');
if (env.THOR_OWNER_PASSWORD) {
  const login = await fetch(base + '/login', { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password: env.THOR_OWNER_PASSWORD }) });
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const r = await fetch(base + '/jogadores-notados', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ jogadores, arquivosLidos: arquivos.length,
      comNick: jogadores.length, source: 'hbra-api quem-jogou', fonte }) });
  console.log('POST /jogadores-notados HTTP', r.status);
} else console.log('Sem THOR_OWNER_PASSWORD no env: coleta nao postada.');
console.log('RESUMO: HBRA chave=' + (HBRA_KEY ? 'presente' : 'ausente') +
  ' enviados=' + enviados + ' cache=' + doCache +
  ' jogadores=' + jogadores.length +
  ' rating externo descartado; nota 1-10 do THOR' +
  (HBRA_KEY ? '' : ' - falta HBRA_API_KEY no env da VPS'));

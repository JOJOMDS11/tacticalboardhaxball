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
          defesas: 0, golsContraFato: 0, posseSoma: 0, posseN: 0, jogosFechados:0, saldoSoma:0, adversárioPosseSoma:0, adversárioPosseN:0,
          times: {} };
        cur.partidas++;
        cur.gols += Number(j.gols)||0; cur.assistencias += Number(j.assistencias ?? j['assistências'])||0;
        cur.chutes += Number(j.chutes)||0; cur.passes += Number(j.passes)||0;
        cur.chutesAGol += Number(j.chutesAGol)||0; cur.defesas += Number(j.defesas)||0;
        cur.golsContraFato += Number(j.golsContraFato)||0;
        cur.times[j.time] = (cur.times[j.time] || 0) + 1;
        const posse = partida.posse?.[j.time];
        if (Number.isFinite(posse)) { cur.posseSoma += posse; cur.posseN++; }
        const outro=j.time==='red'?'blue':'red';
        const posseAdv=partida.posse?.[outro];
        if(Number.isFinite(posseAdv)){cur.adversárioPosseSoma+=posseAdv;cur.adversárioPosseN++;}
        const gf=partida.placar?.[j.time]||0, ga=partida.placar?.[outro]||0;
        cur.saldoSoma+=gf-ga;
        if(Math.abs(gf-ga)<=1)cur.jogosFechados++; // dois times bons/jogo travado
        byName.set(j.nome, cur);
      }
    }
  }
  const todos = [...byName.values()];
  // Percentil por partida contra quem joga de verdade (>=5 partidas;
  // se a lista for curta, todo mundo). Total bruto nao manda: quem tem
  // 133 partidas nao pode cair pra nota 1 so por acumular numero, e
  // chute na parede e recurso do jogo: nao pune nem premia sozinho.
  const pool = todos.filter(j => j.partidas >= 5);
  const ref = pool.length >= 20 ? pool : todos;
  const metrica = {
    passe: j => j.passes / j.partidas,
    decisao: j => (j.gols + j.assistencias) / j.partidas +
      Math.min(j.chutesAGol / j.partidas, 3) * 0.15,
    gk: j => j.defesas / j.partidas,
  };
  const percentil = (tipo, valor) => {
    const vals = ref.map(metrica[tipo]).sort((a, b) => a - b);
    if (!vals.length) return 0.5;
    let abaixo = 0, iguais = 0;
    for (const v of vals) { if (v < valor) abaixo++; else if (v === valor) iguais++; }
    return (abaixo + iguais / 2) / vals.length;
  };
  // Percentil vira nota 2,5-9,5 e encolhe pra 5,5 com pouca partida:
  // amostra curta nao vira deus nem lixo.
  const notaPercentil = (tipo, j) => {
    const bruta = 2.5 + 7 * percentil(tipo, metrica[tipo](j));
    const peso = j.partidas / (j.partidas + 8);
    return clampNota(5.5 + (bruta - 5.5) * peso);
  };
  return todos.map(j => {
    const defP=j.defesas/j.partidas, passeP=j.passes/j.partidas, chuteP=j.chutesAGol/j.partidas;
    const função=defP>=1?'goleiro (muita defesa)':passeP>=12&&chuteP<1?'volante/apoio (muito passe, pouco chute)':chuteP>=1?'pivo/ataque (chuta a gol)':'função mista/sem certeza';
    const posseAdv=j.adversárioPosseN?j.adversárioPosseSoma/j.adversárioPosseN:50;
    const fechado=j.jogosFechados/j.partidas;
    const contexto=Math.max(-0.6,Math.min(0.8,(posseAdv-50)/40+fechado*0.5));
    const frase = (nota, muito, bem, normal, pouco) =>
      nota >= 7.5 ? muito : nota >= 6 ? bem : nota >= 5 ? normal : pouco;
    const pct = tipo => Math.round(percentil(tipo, metrica[tipo](j)) * 100);
    const criterios = {};
    const notaPasse = notaPercentil('passe', j);
    criterios.passe = { nota: notaPasse,
      n:j.partidas, rotulo:frase(notaPasse,'passa muito bem','passa bem','passa normal','passa pouco'),
      base:passeP.toFixed(1)+' passes por partida (percentil '+pct('passe')+' de quem joga); passe vale mesmo sem gol; passe errado contaria mais, mas a fonte não mede: sem dados, não invento' };
    const notaDecisao = notaPercentil('decisao', j);
    criterios.decisao = { nota: notaDecisao,
      n:j.partidas, rotulo:frase(notaDecisao,'chuta muito bem e decide perto do gol','chuta bem perto do gol','decide normal perto do gol','chuta/decide pouco perto do gol'),
      base:((j.gols+j.assistencias)/j.partidas).toFixed(2)+' gol+assist por partida (percentil '+pct('decisao')+'), '+j.gols+' gol(s), '+j.assistencias+' assistência(s); parede é recurso do jogo, chute nela não pune nem premia sozinho; jogo fechado não pune' };
    if (j.defesas > 0) { const notaGk = notaPercentil('gk', j);
      criterios.gk = { nota: notaGk,
        n:j.partidas, rotulo:frase(notaGk,'fecha muito bem o gol','fecha bem o gol','fecha o gol normal','fecha pouco o gol'),
        base:defP.toFixed(1)+' defesas por partida (percentil '+pct('gk')+'); defender conta igual atacar' }; }
    const notaPosicao = clampNota(5.4 + contexto + (j.saldoSoma/j.partidas)*0.25);
    criterios.posicao = { nota: notaPosicao,
      n:j.partidas, rotulo:frase(notaPosicao,'segura muito bem jogo fechado e contexto difícil','segura bem o contexto do jogo','segura o contexto normal','sofre no contexto do jogo'),
      base:função+'; adversário com posse média '+Math.round(posseAdv)+'%; '+j.jogosFechados+' de '+j.partidas+' jogo(s) fechado(s), os dois times podem ser bons' };
    const pesos = { passe: 1.3, decisao: 0.7, gk: 1.3, posicao: 1 };
    let soma = 0, peso = 0;
    for (const [c, v] of Object.entries(criterios)) { soma += v.nota * pesos[c]; peso += pesos[c]; }
    const notaThor = peso ? clampNota(soma / peso) : null;
    return { nome:j.nome, fonteTipo:'hbra-api', jogadas:j.partidas, partidas:j.partidas, notaThor,
      funçãoInferida:função,
      bom: notaThor>=6.2?j.partidas:0, ruim: notaThor<=4.8?j.partidas:0,
      duvida: notaThor>4.8&&notaThor<6.2?j.partidas:0,
      criterios, criteriosSemDados:[
        'passe errado: sem dados (contaria mais, fonte não mede)',
        'perda de posse: sem dados (contaria mais, fonte não mede)',
        'parede é recurso do jogo: sem medida de uso bom/ruim, não pune nem premia sozinha',
        'drible: sem dados (fonte não mede)',
        'fecha o passe/cobre a linha: sem dados direto (não afirmo sem medida)'],
      fatos:{gols:j.gols,assistencias:j.assistencias,passes:j.passes,chutes:j.chutes,chutesAGol:j.chutesAGol,defesas:j.defesas,golsContraFato:j.golsContraFato,notaGolContra:'fato registrado, sem culpa e fora da nota'} };
  }).sort((a,b)=>(b.notaThor||0)-(a.notaThor||0)||b.partidas-a.partidas).slice(0,300);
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
    const rotulos = Object.values(j.criterios || {})
      .sort((a, b) => b.nota - a.nota).map(v => v.rotulo).filter(Boolean);
    const semente = [...String(j.nome||'')].reduce((a,c)=>a+c.charCodeAt(0),0);
    const fato = rotulos[0] && rotulos[0].includes('chuta')
      ? ((j.gols+j.assistencias)/j.partidas).toFixed(2)+' gol+assist/partida'
      : rotulos[0] && rotulos[0].includes('fecha')
      ? (j.defesas/j.partidas).toFixed(1)+' defesas/partida'
      : (j.passes/j.partidas).toFixed(1)+' passes/partida';
    let classeMotivo = classe === 'bom'
      ? ['bom porque ','bom: ','rende porque '][semente%3] +
        (rotulos.slice(0, 2).join(' e ') || 'rende acima do meio') +
        ' ['+fato+']; ' +
        ' (' + j.partidas + ' partida(s); nota THOR ' + j.notaThor.toFixed(1) + ' é só o resumo)'
      : classe === 'ruim'
        ? 'ruim porque ' + (rotulos.slice(-2).join(' e ') || 'rende abaixo do meio') +
          ' (' + j.partidas + ' partida(s); nota THOR ' + j.notaThor.toFixed(1) + ' é só o resumo)'
        : 'dúvida: ' + (rotulos[0] || 'critérios no meio') +
          ', mas ainda não fecha bom/ruim sem mais partidas';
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

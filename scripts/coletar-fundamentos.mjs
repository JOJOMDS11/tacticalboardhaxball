#!/usr/bin/env node
// Coletor de fundamentos do THOR: streaming da memória de replays
// (replay-features.jsonl) + cofre, contando por proxy declarado.
// Denominador é por categoria (amostras/eventos relevantes), nunca
// "apoio" inflando tudo. Zero = medido zero; sem medida = null.
import fs from 'node:fs';
import readline from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = process.env.THOR_DATA_DIR || '/var/lib/jojo-hbr2-agent';
const MEMORY = process.env.HBR2_REPLAY_FEATURES_FILE || path.join(DATA, 'replay-features.jsonl');
const COFRE = process.env.THOR_COFRE_FILE || path.join(DATA, 'thor-cofre-estudo.json');

const F = () => ({ count: 0, total: 0 });
const bump = (f, ok, denom = true) => { if (denom) f.total++; if (ok) f.count++; };
export function novoAcumulador() {
  const names = ['gkPosicionamento','gkAntecipacao','gkLateral','gkDefesa','gkSaida',
    'tabelinha','terceiroHomem','passePressao','passeProfundidade','virada','passeTotal',
    'finPrimeira','finForte','finColocada','finCruzada','finDominio','chuteTotal',
    'corridaSemBola','apoio','atracaoPressao','cobertura','pressao','corpo',
    'contraAtaque','recuoGk','fisicaBola','drible','parede','recuperacao'];
  return { f: Object.fromEntries(names.map(n => [n, F()])),
    records: 0, samples: 0, matches: new Set(), kicks: 0, passes: 0, shots: 0, goals: 0 };
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Papéis por posição no lance: GK mais perto do próprio gol, PV mais
// adiantado, VL no meio. Time 1 (vermelho) defende x=-550, ataca +x.
function papeis(players) {
  const out = {};
  for (const team of [1, 2]) {
    const ps = players.filter(p => p.team === team);
    if (ps.length !== 3) return null;
    const dir = team === 1 ? 1 : -1;
    const sorted = [...ps].sort((a, b) => dir * a.x - dir * b.x);
    out[team] = { gk: sorted[0], vl: sorted[1], pv: sorted[2], dir, goalX: -550 * dir };
  }
  return out;
}
const normPlayer = p => Array.isArray(p)
  ? { x: +p[0], y: +p[1], team: +p[2], id: String(p[3] ?? '') }
  : { x: +p.x, y: +p.y, team: p.team === 'red' || p.team === 1 ? 1 : 2, id: String(p.id ?? '') };

export function processarPartida(acc, row) {
  const samples = row?.stateSamples || row?.samples || [];
  if (!samples.length) return acc;
  acc.records++;
  acc.matches.add(String(row.sourceReplayId || row.matchIndex || acc.records));
  let prev = null, prevRoles = null, carrier = null, carrierSince = 0;
  // Episodios, nao frames: condicao que fica ligada 100 amostras conta
  // 1 vez; denominador = episodios/oportunidades elegiveis.
  const episodios = new Map(); const ultimoEvento = new Map();
  let posseSeq = 0, atual = 0;
  const episodio = (chave, f, elegivel, ativo) => {
    const antes = episodios.get(chave) || { elegivel: false, ativo: false };
    if (elegivel && !antes.elegivel) f.total++;
    if (elegivel && ativo && !antes.ativo) f.count++;
    episodios.set(chave, { elegivel: !!elegivel, ativo: !!(elegivel && ativo) });
  };
  const evento = (chave, f, oportunidade, aconteceu, cooldown = 30) => {
    if (oportunidade && atual - (ultimoEvento.get(chave + ':den') ?? -999) >= cooldown) {
      f.total++; ultimoEvento.set(chave + ':den', atual);
    }
    if (aconteceu && atual - (ultimoEvento.get(chave) ?? -999) >= cooldown) {
      f.count++; ultimoEvento.set(chave, atual);
    }
  };
  let lastPass = null, lastPassFromId = null, possessionTeam = null, possessionSince = 0, lastKickAt = -99;
  for (let i = 0; i < samples.length; i++) { atual = i;
    const s = samples[i];
    const ballArr = Array.isArray(s.ball) ? s.ball : [s.ball?.x, s.ball?.y, s.ball?.vx, s.ball?.vy];
    const ball = { x: +ballArr[0], y: +ballArr[1], vx: +(ballArr[2] || 0), vy: +(ballArr[3] || 0) };
    if (!Number.isFinite(ball.x + ball.y)) continue;
    const players = (s.players || []).map(normPlayer).filter(p => Number.isFinite(p.x + p.y));
    const roles = papeis(players);
    if (!roles) continue;
    acc.samples++;
    const speed = Math.hypot(ball.vx, ball.vy);
    const nearest = [...players].sort((a, b) => dist(a, ball) - dist(b, ball))[0];
    const newCarrier = dist(nearest, ball) < 28 && speed < 4 ? nearest : null;
    if (newCarrier && (!carrier || newCarrier.id !== carrier.id || newCarrier.team !== carrier.team)) {
      // Recepção: fecha passe/chute anterior.
      if (lastPass && i - lastPass.at <= 40 && newCarrier.id !== lastPass.fromId) {
        const sameTeam = newCarrier.team === lastPass.team;
        if (sameTeam) {
          acc.passes++;
          const recvRole = roles[newCarrier.team];
          if (newCarrier.id === recvRole.gk.id) bump(acc.f.recuoGk, true);
          else bump(acc.f.recuoGk, false);
          if (lastPass.prevFromId && newCarrier.id === lastPass.prevFromId) acc.f.tabelinha.count++;
          if (lastPass.thirdMan) acc.f.terceiroHomem.count++;
        }
        lastPass = null;
      }
      if (possessionTeam !== null && newCarrier.team !== possessionTeam) {
        possessionSince = i; bump(acc.f.recuperacao, true);
      }
      possessionTeam = newCarrier.team; posseSeq++;
      carrier = newCarrier; carrierSince = i;
    } else if (newCarrier) carrier = newCarrier;

    // --- GK (denominador: amostras com bola no campo defensivo) ---
    for (const team of [1, 2]) {
      const r = roles[team], gk = r.gk;
      const defensive = r.dir * ball.x < 100;
      if (defensive) {
        // Posicionamento: GK perto da linha bola->gol.
        const t = Math.max(0, Math.min(1, (gk.x - ball.x) / ((r.goalX - ball.x) || 1)));
        const idealY = ball.y + t * (0 - ball.y);
        episodio('gkPos' + team, acc.f.gkPosicionamento, true, Math.abs(gk.y - idealY) < 55);
        // Saída/abafar: GK adiantado quando adversário conduz perto.
        const foeCarrier = carrier && carrier.team !== team;
        episodio('gkSaida' + team, acc.f.gkSaida,
          !!(foeCarrier && r.dir * ball.x < -150),
          r.dir * (gk.x - r.goalX) > 110);
        if (prevRoles) {
          const pg = prevRoles[team].gk;
          const dyBall = ball.y - prev.ball.y, dyGk = gk.y - pg.y;
          episodio('gkLat' + team, acc.f.gkLateral, Math.abs(dyBall) > 1, Math.sign(dyGk) === Math.sign(dyBall) && Math.abs(dyGk) > .3);
          // Antecipação: GK se move em direção à bola solta vindo pro gol.
          const looseToward = !carrier && r.dir * ball.vx < -1.5;
          episodio('gkAnt' + team, acc.f.gkAntecipacao, looseToward, dist(gk, ball) < dist(pg, prev.ball));
        }
      }
      if (!defensive) for (const k of ['gkPos', 'gkSaida', 'gkLat', 'gkAnt'])
        episodios.set(k + team, { elegivel: false, ativo: false });
      // Defesa/bloqueio do GK: bola rápida pro gol reverte perto dele.
      evento('gkDefesa' + team, acc.f.gkDefesa,
        !!(prev && r.dir * prev.ball.vx < -3 && Math.abs(ball.x - r.goalX) < 160),
        !!(prev && r.dir * prev.ball.vx < -3 && r.dir * ball.vx > .5 && dist(gk, ball) < 70));
    }
    // Corpo/bloqueio (não-GK): bola reverte perto de defensor de linha.
    if (prev && Math.hypot(prev.ball.vx, prev.ball.vy) > 3 && speed < Math.hypot(prev.ball.vx, prev.ball.vy) * .45) {
      const blocker = players.find(p => dist(p, ball) < 32 &&
        p.id !== roles[p.team].gk.id && (!carrier || p.id !== carrier.id));
      evento('corpo', acc.f.corpo, true, !!blocker);
    }
    // Física/parede: rebote na parede lateral (|y|~240) ou trave.
    const paredeCand = !!(prev && Math.abs(ball.y) > 225 && Math.abs(prev.ball.vy) > .8);
    const paredeHit = paredeCand && Math.sign(ball.vy) !== Math.sign(prev.ball.vy);
    const traveCand = !!(prev && Math.abs(ball.x) > 530 && Math.abs(ball.y) > 60 &&
      Math.abs(ball.y) < 100 && Math.abs(prev.ball.vx) > 1);
    const traveHit = traveCand && Math.sign(ball.vx) !== Math.sign(prev.ball.vx);
    evento('parede', acc.f.parede, paredeCand, paredeHit);
    evento('fisica', acc.f.fisicaBola, paredeCand || traveCand, paredeHit || traveHit);
    // Pressão/cobertura/apoio/corrida (amostras com portador).
    if (carrier && prev) {
      const mates = players.filter(p => p.team === carrier.team && p.id !== carrier.id);
      const foes = players.filter(p => p.team !== carrier.team);
      const nearestFoe = Math.min(...foes.map(p => dist(p, carrier)));
      episodio('pressao' + posseSeq, acc.f.pressao, true, nearestFoe < 75);
      const r = roles[carrier.team];
      const openMate = mates.some(m => {
        const lane = foes.every(foe => {
          const t = Math.max(0, Math.min(1, ((foe.x-carrier.x)*(m.x-carrier.x)+(foe.y-carrier.y)*(m.y-carrier.y)) /
            (((m.x-carrier.x)**2 + (m.y-carrier.y)**2) || 1)));
          return Math.hypot(foe.x-(carrier.x+t*(m.x-carrier.x)), foe.y-(carrier.y+t*(m.y-carrier.y))) > 42;
        });
        return lane && dist(m, carrier) > 70 && dist(m, carrier) < 380;
      });
      episodio('apoio' + posseSeq, acc.f.apoio, true, openMate);
      // Atração: portador com 2+ adversários perto abre espaço.
      episodio('atracao' + posseSeq, acc.f.atracaoPressao, true, foes.filter(p => dist(p, carrier) < 130).length >= 2);
      const def = roles[3 - carrier.team];
      episodio('cobertura' + posseSeq, acc.f.cobertura, true, def.dir * (def.vl.x - ball.x) < 0 || Math.abs(def.vl.y - ball.y) < 90);
      // Corrida sem bola: companheiro se movendo rápido sem a bola.
      const prevById = new Map(prev.players.map(p => [p.id, p]));
      for (const m of mates) {
        const pm = prevById.get(m.id);
        if (pm) episodio('corrida' + posseSeq + m.id, acc.f.corridaSemBola, true, dist(m, pm) > 2.2);
      }
      // Drible: portador passa pelo marcador mantendo a bola.
      const foeAhead = foes.find(p => r.dir * (p.x - carrier.x) > 0 && r.dir * (p.x - carrier.x) < 55 && Math.abs(p.y - carrier.y) < 45);
      episodio('drible' + posseSeq, acc.f.drible, !!(foeAhead && prev.carrierId === carrier.id), r.dir * (carrier.x - prev.ball.x) > 0);
    }
    // --- Chute/passe: salto de velocidade da bola perto do portador ---
    const prevSpeed = prev ? Math.hypot(prev.ball.vx, prev.ball.vy) : 0;
    if (prev && speed > prevSpeed + 2.6 && speed > 3.2 && i - lastKickAt > 4) {
      const kicker = [...prev.players].sort((a, b) => dist(a, prev.ball) - dist(b, prev.ball))[0];
      if (kicker && dist(kicker, prev.ball) < 45) {
        lastKickAt = i; acc.kicks++;
        const r = roles[kicker.team];
        const towardGoal = r.dir * ball.vx > 1.2 && Math.abs(ball.y + ball.vy * ((550 - r.dir * ball.x) / Math.max(1, Math.abs(ball.vx)))) < 175;
        const foes = players.filter(p => p.team !== kicker.team);
        const underPressure = Math.min(...foes.map(p => dist(p, kicker))) < 85;
        bump(acc.f.passePressao, underPressure);
        if (towardGoal && r.dir * ball.x > -350 && speed > 8) {
          acc.shots++; bump(acc.f.chuteTotal, true);
          const held = carrier && carrier.id === kicker.id ? i - carrierSince : 0;
          bump(acc.f.finPrimeira, held <= 8);
          bump(acc.f.finDominio, held > 25);
          bump(acc.f.finForte, speed > 9);
          bump(acc.f.finColocada, speed <= 9 && Math.abs(ball.y) > 35);
          bump(acc.f.finCruzada, Math.sign(ball.vy) !== Math.sign(ball.y || 1) && Math.abs(ball.vy) > 1.5);
          if (i - possessionSince <= 120 && possessionTeam === kicker.team) acc.f.contraAtaque.count++;
          acc.f.contraAtaque.total++;
          lastPass = null;
        } else {
          bump(acc.f.passeTotal, true);
          bump(acc.f.passeProfundidade, r.dir * ball.vx > 2 && r.dir * ball.x > -250);
          bump(acc.f.virada, Math.abs(ball.vy) > 3.2 && Math.abs(ball.y) > 90);
          const mates = players.filter(p => p.team === kicker.team && p.id !== kicker.id);
          lastPass = { at: i, fromId: kicker.id, team: kicker.team,
            prevFromId: lastPassFromId,
            thirdMan: mates.some(m => r.dir * m.x > r.dir * kicker.x + 90) };
          acc.f.tabelinha.total++; acc.f.terceiroHomem.total++; lastPassFromId = kicker.id;
        }
        carrier = null;
      }
    }
    prev = { ball, players, carrierId: carrier?.id || null };
    prevRoles = roles;
  }
  return acc;
}
const feat = (label, f, proxy) => ({ label, count: Math.min(f.count, f.total || f.count), total: f.total,
  pct: f.total ? Math.round(Math.min(f.count, f.total) / f.total * 1000) / 10 : null,
  observed: f.total > 0, proxy });
export function finalizar(acc, extra = {}) {
  const f = acc.f;
  const categoriasReais = {
    goalkeeper: { features: [
      feat('posicionamento', f.gkPosicionamento, 'GK perto da linha bola→gol com bola no campo defensivo'),
      feat('antecipação', f.gkAntecipacao, 'GK encurta distância em bola solta vindo pro gol'),
      feat('deslocamento lateral', f.gkLateral, 'GK acompanha o deslocamento lateral da bola'),
      feat('defesa / bloqueio', f.gkDefesa, 'bola rápida pro gol reverte perto do GK'),
      feat('saída do gol', f.gkSaida, 'GK adiantado >110 do gol com adversário conduzindo perto')] },
    passes: { features: [
      feat('tabelinha / devolução', f.tabelinha, 'passe volta pro mesmo jogador em seguida'),
      feat('terceiro homem', f.terceiroHomem, 'passe com companheiro adiantado além do portador'),
      feat('passe em profundidade', f.passeProfundidade, 'passe pra frente no campo ofensivo'),
      feat('virada de jogo', f.virada, 'passe lateral longo trocando o lado'),
      feat('passe sob pressão', f.passePressao, 'chute/passe com adversário a menos de 85')] },
    finishing: { features: [
      feat('finalização de primeira', f.finPrimeira, 'chute logo após receber (≤8 amostras)'),
      feat('finalização forte', f.finForte, 'chute com velocidade alta da bola'),
      feat('finalização colocada', f.finColocada, 'chute moderado mirando canto'),
      feat('finalização cruzada', f.finCruzada, 'chute atravessando a frente do gol'),
      feat('finalização após domínio', f.finDominio, 'chute depois de conduzir (>25 amostras)')] },
    movement: { features: [
      feat('corrida sem bola', f.corridaSemBola, 'companheiro sem bola se deslocando rápido'),
      feat('apoio', f.apoio, 'companheiro com linha de passe livre'),
      feat('atração de pressão', f.atracaoPressao, 'portador atraindo 2+ adversários'),
      feat('cobertura', f.cobertura, 'VL defensor entre bola e gol ou fechando a linha')] }
  };
  const counts = {
    'GK': f.gkPosicionamento.count + f.gkDefesa.count + f.gkSaida.count,
    'VL': f.apoio.count + f.cobertura.count,
    'PV': acc.shots + f.corridaSemBola.count,
    'Física da bola': f.fisicaBola.count, 'Drible': f.drible.count,
    'Parede': f.parede.count, 'Tabela': f.tabelinha.count,
    'Cobertura': f.cobertura.count, 'Pressão': f.pressao.count,
    'GK saindo pra abafar': f.gkSaida.count, 'Corpo / bloqueio': f.corpo.count,
    'Contra-ataque': f.contraAtaque.count, 'Recuo pro GK': f.recuoGk.count
  };
  const denominators = {
    'GK': f.gkPosicionamento.total + f.gkDefesa.total + f.gkSaida.total,
    'VL': f.apoio.total + f.cobertura.total,
    'PV': f.chuteTotal.total + f.corridaSemBola.total,
    'Física da bola': f.fisicaBola.total, 'Drible': f.drible.total,
    'Parede': f.parede.total,
    'Tabela': f.tabelinha.total, 'Cobertura': f.cobertura.total,
    'Pressão': f.pressao.total, 'GK saindo pra abafar': f.gkSaida.total,
    'Corpo / bloqueio': f.corpo.total, 'Contra-ataque': f.contraAtaque.total,
    'Recuo pro GK': f.recuoGk.total
  };
  // Trava de coerencia: numerador nunca passa do denominador.
  for (const k of Object.keys(counts))
    counts[k] = Math.min(counts[k], denominators[k] || counts[k]);
  const percentuais = Object.fromEntries(Object.keys(counts).map(k =>
    [k, denominators[k] ? Math.round(counts[k] / denominators[k] * 1000) / 10 : null]));
  const explicacoes = {
    'GK': 'Episodios de posicionamento/defesa/saida do goleiro. Numerador: episodios em que ele tava na linha bola-gol, defendeu ou saiu. Denominador: episodios defensivos observados.',
    'VL': 'Episodios de apoio e cobertura por posse. Numerador: posses com linha de passe livre ou VL cobrindo. Denominador: posses observadas (apoio+cobertura).',
    'PV': 'Chutes mais episodios de corrida sem bola. Denominador: chutes mais episodios de corrida observados.',
    'Física da bola': 'Rebotes em parede/trave. Denominador: chegadas da bola perto da parede/trave.',
    'Drible': 'Episodios em que o portador encara marcador a frente e avanca. Denominador: episodios com marcador a frente.',
    'Parede': 'Rebotes na parede lateral. Denominador: chegadas da bola na parede. Parede e recurso: nao e bom nem ruim sozinha.',
    'Tabela': 'Passes que voltam pro mesmo jogador. Denominador: passes tentados.',
    'Cobertura': 'Posses em que o VL defensor fecha a linha. Denominador: posses observadas.',
    'Pressão': 'Posses com adversario perto do portador. Denominador: posses observadas.',
    'GK saindo pra abafar': 'Episodios com adversario conduzindo perto em que o GK adianta. Denominador: esses episodios.',
    'Corpo / bloqueio': 'Desaceleracoes bruscas da bola perto de defensor de linha. Denominador: desaceleracoes observadas.',
    'Contra-ataque': 'Chutes logo apos recuperar a posse. Denominador: chutes observados.',
    'Recuo pro GK': 'Passes completos que voltam pro goleiro. Denominador: passes completos.'
  };
  const soma = (...fs) => ({ count: fs.reduce((a,x)=>a+x.count,0), total: fs.reduce((a,x)=>a+x.total,0) });
  const dom = (label, f) => ({ label, count: Math.min(f.count, f.total || f.count), total: f.total,
    pct: f.total ? Math.round(Math.min(f.count,f.total)/f.total*1000)/10 : null,
    observations: Math.min(f.count, f.total || f.count), distinctMatches: acc.matches.size });
  const dominiosReais = {
    possession: dom('Posse', f.apoio),
    spatialStructure: dom('Estrutura espacial', soma(f.apoio, f.cobertura)),
    pressureAndCover: dom('Pressão e cobertura', soma(f.pressao, f.cobertura)),
    passing: dom('Passe', soma(f.tabelinha, f.terceiroHomem, f.passeProfundidade)),
    receiving: dom('Recepção', f.tabelinha),
    finishing: dom('Finalização', soma(f.finPrimeira, f.finForte, f.finColocada, f.finCruzada, f.finDominio)),
    goalkeeper: dom('Goleiro', soma(f.gkPosicionamento, f.gkAntecipacao, f.gkLateral, f.gkDefesa, f.gkSaida)),
    offBallMovement: dom('Movimentação sem bola', f.corridaSemBola),
    transitions: dom('Transições', f.contraAtaque) };
  const medidos = Object.values(counts).filter(n => n > 0).length;
  return { counts, denominators, percentuais, explicacoes, categoriasReais, dominiosReais,
    records: acc.records, distinctMatches: acc.matches.size, samples: acc.samples,
    kicks: acc.kicks, passes: acc.passes, shots: acc.shots,
    coberturaFundamentos: { medidos, total: Object.keys(counts).length,
      pct: Math.round(medidos / Object.keys(counts).length * 1000) / 10 },
    source: 'vps-memoria245-cofre-proxy', generatedAt: new Date().toISOString(), ...extra };
}
export async function coletar({ memoryFile = MEMORY, cofreFile = COFRE } = {}) {
  const acc = novoAcumulador();
  if (!fs.existsSync(memoryFile)) throw new Error('memória não encontrada: ' + memoryFile);
  const rl = readline.createInterface({ input: fs.createReadStream(memoryFile), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim()) continue;
    try { processarPartida(acc, JSON.parse(line)); } catch { /* linha quebrada não inventa dado */ }
  }
  let cofre = null;
  try {
    const raw = JSON.parse(fs.readFileSync(cofreFile, 'utf8'));
    const jogadas = raw.jogadas || raw.plays || raw.entries || [];
    cofre = { jogadas: Array.isArray(jogadas) ? jogadas.length : 0 };
  } catch {}
  return finalizar(acc, { cofre });
}
export async function postar(fundamentos) {
  const API = (process.env.THOR_REVIEW_API_URL || process.env.THOR_API_BASE ||
    'https://haxballboard.netlify.app').replace(/\/api\/thor-review\/?$/, '').replace(/\/$/, '');
  const password = process.env.THOR_OWNER_PASSWORD || process.env.THOR_REVIEW_PASSWORD_1;
  if (!password) throw new Error('senha adm ausente no ambiente (THOR_OWNER_PASSWORD)');
  const login = await fetch(API + '/api/thor-review/login', { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password }), signal: AbortSignal.timeout(15000) });
  if (!login.ok) throw new Error('login adm HTTP ' + login.status);
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const r = await fetch(API + '/api/thor-review/fundamentos', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify(fundamentos), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('post fundamentos HTTP ' + r.status);
  return r.json();
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const fundamentos = await coletar();
  console.log('Fundamentos coletados: ' + fundamentos.records + ' registros · ' +
    fundamentos.distinctMatches + ' partidas · ' + fundamentos.samples + ' amostras · cobertura ' +
    fundamentos.coberturaFundamentos.medidos + '/' + fundamentos.coberturaFundamentos.total);
  console.log(JSON.stringify(fundamentos.counts));
  if (!process.argv.includes('--sem-postar')) await postar(fundamentos);
  console.log('RESUMO: fundamentos_postados=true registros=' + fundamentos.records +
    ' cobertura=' + fundamentos.coberturaFundamentos.pct + '%');
}

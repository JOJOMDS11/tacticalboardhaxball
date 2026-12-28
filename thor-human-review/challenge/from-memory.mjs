// Desafio diário de avaliação humana a partir da MEMÓRIA REAL do THOR.
//
// Fonte: replay-features.jsonl persistido pelo agente na VPS
// (/var/lib/jojo-hbr2-agent/replay-features.jsonl). Este módulo é somente
// leitura: nunca grava na memória, nunca usa arquivos .hbr2 de replays/,
// nunca inventa lance, jogador, frame ou evidência. Registro incompleto é
// rejeitado com motivo, não completado.
//
// Formato real observado na VPS (schemaVersion 2, 27/12/2026): registro com
// sourceReplayId, matchIndex, stadium {name,width:620,height:270},
// rosterSize {red:3,blue:3}, durationTicks, score, eventTotals,
// tacticalMetrics, referenceSequences, stateSamples e shotSamples.
// Cada stateSample tem tick, ball, carrierTeam, carrier, pressure, support,
// overload, width e players. O detector antigo só procurava contato brusco
// da bola assumindo equipes 'red'/'blue' e campo de 1100 de largura, e
// rejeitou as 44 partidas reais como semDecisao. Agora o ponto de decisão
// vem, nesta ordem, de evidência real registrada na memória:
//   1. shotSamples (finalizações registradas pelo agente);
//   2. referenceSequences (sequências de referência com tick/índice);
//   3. mudança de carrier / liberação da bola / mudança de posse
//      (carrier e carrierTeam das stateSamples);
//   4. contato brusco da bola (fallback, velocidade normalizada por tick).
// Equipes numéricas seguem a convenção do Haxball (1=red, 2=blue) quando o
// valor 2 aparece no registro; sem ele, vale a convenção legada (0=red,
// 1=blue) usada pelas fixtures antigas.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { replayKey } from '../adapters/players.mjs';

export const MEMORY_SOURCE = 'replay-features.jsonl';
// Coleção curada de time/seleção ingerida do .rar: fura a fila da memória
// antiga na seleção dos desafios, sem reprocessar replay nem apagar voto.
export const CURATED_COLLECTION_SOURCE = 'ingest-rar';
export const isCuratedRow = row => row?.source === CURATED_COLLECTION_SOURCE;
export const isCuratedExperience = e =>
  e?.provenance?.curated === true ||
  e?.provenance?.collectionSource === CURATED_COLLECTION_SOURCE ||
  e?.origin?.curated === true;
export const curatedTier = e => isCuratedExperience(e) ? 0 : 1;
// Uma jogada por lance, no tempo que ela precisar: a janela segue a posse
// desde o comeco dela (ate 15s antes da decisao) ate o desfecho (gol, posse
// controlada do adversario, bola morta ou reset), com TETO de 30s no total.
// Teto nao e obrigacao: jogada que resolve em 6s mostra 6s. Antes era janela
// fixa de +-30 amostras (10s) cortando no meio, sem desfecho.
export const PLAY_MAX_SECONDS = 30;
const PLAY_MAX_TICKS = PLAY_MAX_SECONDS * 60;
const WINDOW_BEFORE_MAX_TICKS = 15 * 60;
const MIN_WINDOW_SAMPLES = 20;
const MAX_WINDOW_SAMPLES = 201; // amostras exibidas; acima disso afina (interpolacao na tela)
const MIN_PLAYERS = 6; // Bazinga x3: 3 contra 3
const MAX_POINTS_PER_MATCH = 60; // teto determinístico: memória grande não explode

const sha = text => createHash('sha256').update(text).digest('hex');
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const finite = value => value !== null && value !== undefined && value !== '' &&
  Number.isFinite(+value);

// Esquema de equipes do registro: se qualquer team/carrierTeam vale 2, é a
// convenção do Haxball (1=vermelho, 2=azul, 0=espectador/sem posse).
function teamSchemeOf(row) {
  for (const sample of Array.isArray(row?.stateSamples) ? row.stateSamples : []) {
    if (String(sample?.carrierTeam) === '2') return 'haxball';
    for (const p of Array.isArray(sample?.players) ? sample.players : []) {
      if (String(Array.isArray(p) ? p[2] : p?.team) === '2') return 'haxball';
    }
  }
  for (const entry of [...(row?.shotSamples || []), ...(row?.referenceSequences || [])]) {
    if (String(entry?.team ?? entry?.carrierTeam ?? entry?.actorTeam) === '2') return 'haxball';
  }
  return 'legacy';
}
function teamOf(value, scheme) {
  const t = String(value ?? '').toLowerCase().trim();
  if (['red', 'r', 'vermelho', 'vermelha'].includes(t)) return 'red';
  if (['blue', 'b', 'azul'].includes(t)) return 'blue';
  if (scheme === 'haxball') {
    if (t === '1') return 'red';
    if (t === '2') return 'blue';
    return null;
  }
  if (t === '0') return 'red';
  if (t === '1') return 'blue';
  return null;
}
function coordOf(obj) {
  if (Array.isArray(obj) && finite(obj[0]) && finite(obj[1]))
    return { x: +obj[0], y: +obj[1] };
  if (obj && finite(obj.x) && finite(obj.y)) return { x: +obj.x, y: +obj.y };
  for (const key of ['pos', 'position', 'location']) {
    const inner = obj?.[key];
    if (inner && inner !== obj) {
      const found = coordOf(inner);
      if (found) return found;
    }
  }
  return null;
}
const ballOf = sample => coordOf(sample?.ball);
const tickOf = sample => {
  for (const key of ['tick', 'frame', 'time']) if (finite(sample?.[key])) return +sample[key];
  return null;
};

function playersOf(sample, scheme) {
  const raw = Array.isArray(sample?.players) ? sample.players : [];
  const slotByTeam = { red: 0, blue: 0 };
  const seen = new Set();
  const players = [];
  raw.forEach((p, index) => {
    const coord = coordOf(p);
    const team = teamOf(Array.isArray(p) ? p[2] : p?.team, scheme);
    if (!coord || !team) return;
    const name = typeof p?.name === 'string' && p.name.trim() ? p.name.trim() : null;
    let id = Array.isArray(p) ? p[3] : (p?.id ?? p?.playerId ?? name);
    // Sem id nem nome registrados, a identidade é o slot estável do jogador
    // dentro do time na amostra — chave de rastreio, nunca um nome inventado.
    if (id === null || id === undefined || String(id) === '')
      id = 'slot-' + team + '-' + slotByTeam[team];
    slotByTeam[team]++;
    const key = team + ':' + String(id);
    if (seen.has(key)) return;
    seen.add(key);
    players.push({ index, id: String(id), team, name, x: coord.x, y: coord.y });
  });
  return players;
}

// carrier real: id/nome do jogador, objeto {id,team,...} ou null sem posse.
function carrierOf(sample, players, scheme) {
  let raw = sample?.carrier ?? sample?.carrierId ?? sample?.possessionPlayerId ?? null;
  if (raw === null || raw === '' || raw === false) return null;
  if (scheme === 'haxball' && String(raw) === '0') return null;
  let hintTeam = null;
  if (typeof raw === 'object') {
    hintTeam = teamOf(raw.team, scheme);
    raw = raw.id ?? raw.playerId ?? raw.name ?? null;
    if (raw === null || raw === '') return null;
  }
  const byId = players.find(p => p.id === String(raw) && (!hintTeam || p.team === hintTeam));
  if (byId) return byId;
  const byName = players.find(p => p.name && p.name === String(raw));
  if (byName) return byName;
  // Índice dentro de players[] só quando não casa com nenhum id registrado.
  if (Number.isInteger(+raw) && +raw >= 0 && +raw < players.length &&
      !players.some(p => p.id === String(raw)))
    return players[+raw];
  return hintTeam ? { id: String(raw), team: hintTeam, name: null, x: null, y: null } : null;
}
function possessionOf(sample, scheme, carrier) {
  return teamOf(sample?.carrierTeam ?? sample?.possessionTeam ?? sample?.ballTeam, scheme) ||
    carrier?.team || null;
}

// Função combinada com o GPT/João: GK (goleiro), VL (volante/meio) e PV
// (pivô/atacante), por time. Mapeamento estável por identidade na partida
// inteira: posição média em relação ao próprio gol (vermelho defende à
// esquerda, azul à direita). Quem joga mais perto do próprio gol é GK, o do
// meio é VL, o mais avançado é PV. É função derivada da posição real, nunca
// nome inventado: sem nome registrado, o rótulo é "GK vermelho" etc.
export const ROLE_LABEL = { GK: 'GK', VL: 'VL', PV: 'PV' };
export const teamLabelPt = team => team === 'blue' ? 'azul' : 'vermelho';
function assignRoles(parsed) {
  const acc = new Map();
  for (const sample of parsed) for (const p of sample.players) {
    const key = p.team + ':' + p.id;
    const a = acc.get(key) || { team: p.team, id: p.id, name: p.name, sumX: 0, n: 0 };
    a.sumX += p.x; a.n++; if (!a.name && p.name) a.name = p.name;
    acc.set(key, a);
  }
  const roles = new Map();
  for (const team of ['red', 'blue']) {
    // Profundidade: maior = mais perto do próprio gol.
    const list = [...acc.values()].filter(a => a.team === team)
      .map(a => ({ ...a, depth: (team === 'red' ? -1 : 1) * (a.sumX / a.n) }))
      .sort((a, b) => b.depth - a.depth || String(a.id).localeCompare(String(b.id)));
    const names = list.length >= 3 ? ['GK', 'VL', 'PV'] : list.length === 2 ? ['GK', 'PV'] : ['GK'];
    list.forEach((a, i) => {
      const role = names[Math.min(i, names.length - 1)];
      roles.set(team + ':' + a.id, { role, label: role + ' ' + teamLabelPt(team), name: a.name });
    });
  }
  return roles;
}
function parseSamples(row, scheme) {
  const parsed = (Array.isArray(row?.stateSamples) ? row.stateSamples : []).map(sample => {
    const ball = ballOf(sample);
    const players = playersOf(sample, scheme);
    const carrier = carrierOf(sample, players, scheme);
    const carrierTeam = possessionOf(sample, scheme, carrier);
    const tick = tickOf(sample);
    const valid = Boolean(ball) && players.length >= MIN_PLAYERS;
    return { tick, ball, players, carrier, carrierTeam, valid };
  });
  const roles = assignRoles(parsed);
  for (const sample of parsed) {
    for (const p of sample.players) {
      const r = roles.get(p.team + ':' + p.id);
      p.role = r?.role || null;
      p.label = p.name ? p.name + ' (' + (r?.label || teamLabelPt(p.team)) + ')' : (r?.label || teamLabelPt(p.team));
    }
  }
  parsed.roles = roles;
  return parsed;
}
// Normalizada só da janela do lance escolhido (uma jogada, teto 30s), nunca da
// partida inteira: memória de 163 mil amostras não vira duas cópias.
function normOf(sample) {
  return {
    frame: sample.tick,
    ball: sample.ball,
    players: sample.players.map(p => ({ id: p.id, team: p.team, role: p.role, label: p.label, x: p.x, y: p.y })),
    carrierTeam: sample.carrierTeam,
    carrierId: sample.carrier ? String(sample.carrier.id) : null
  };
}

export function parseReplayFeatures(text) {
  const rows = [];
  let invalidLines = 0;
  for (const line of String(text ?? '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { rows.push(JSON.parse(line)); } catch { invalidLines++; }
  }
  return { rows, invalidLines };
}

function nearestIndexByTick(parsed, tick) {
  let best = -1, bestGap = Infinity;
  parsed.forEach((sample, index) => {
    if (sample.tick === null) return;
    const gap = Math.abs(sample.tick - tick);
    if (gap < bestGap) { bestGap = gap; best = index; }
  });
  return best;
}
// Índice da amostra a partir de uma entrada real (shotSample/referenceSequence).
function indexFromEntry(entry, parsed) {
  for (const key of ['sampleIndex', 'stateIndex', 'index', 'startIndex']) {
    if (Number.isInteger(entry?.[key]) && entry[key] >= 0 && entry[key] < parsed.length)
      return entry[key];
  }
  for (const key of ['tick', 'startTick', 'frame', 'startFrame', 'time']) {
    if (finite(entry?.[key])) return nearestIndexByTick(parsed, +entry[key]);
  }
  return -1;
}
function actorHintOf(entry, scheme) {
  if (!entry || typeof entry !== 'object') return {};
  const rawId = entry.playerId ?? entry.actorId ?? entry.shooterId ?? entry.carrierId ??
    (typeof entry.carrier === 'object' ? (entry.carrier?.id ?? entry.carrier?.playerId) : entry.carrier) ??
    entry.id;
  return {
    id: rawId === null || rawId === undefined || String(rawId) === '' ? null : String(rawId),
    team: teamOf(entry.team ?? entry.actorTeam ?? entry.carrierTeam, scheme)
  };
}
const kindOfEntry = entry => {
  const text = String(entry?.kind ?? entry?.type ?? entry?.label ?? entry?.motif ?? entry?.name ?? '')
    .toLowerCase();
  return /shot|chute|finaliz|shoot/.test(text) ? 'shot' : 'pass';
};

// Velocidade da bola (por tick) logo após a amostra idx, só com amostras reais.
function ballVelocityAfter(parsed, idx) {
  const start = parsed[idx];
  if (!start?.ball) return null;
  for (let j = idx + 1; j <= Math.min(parsed.length - 1, idx + 3); j++) {
    const end = parsed[j];
    if (!end?.ball) continue;
    const dt = start.tick !== null && end.tick !== null && end.tick > start.tick
      ? end.tick - start.tick : j - idx;
    return {
      x: (end.ball.x - start.ball.x) / dt,
      y: (end.ball.y - start.ball.y) / dt,
      speed: dist(start.ball, end.ball) / dt
    };
  }
  return null;
}
function classifyRelease(parsed, idx, halfWidth) {
  const ball = parsed[idx]?.ball;
  const velocity = ballVelocityAfter(parsed, idx);
  if (!ball || !velocity) return 'pass';
  const attackingThird = Math.abs(ball.x) > halfWidth / 3;
  const towardGoal = Math.sign(velocity.x) === Math.sign(ball.x) && ball.x !== 0;
  return attackingThird && towardGoal && Math.abs(velocity.x) > Math.abs(velocity.y) &&
    velocity.speed >= 1.2 ? 'shot' : 'pass';
}

const SOURCE_PRIORITY = { shotSamples: 0, referenceSequences: 1, carrierChange: 2,
  carrierRelease: 2, possessionChange: 3, ballContact: 4 };

// Pontos de decisão reais da partida, sem fabricar: evidência registrada
// (shotSamples/referenceSequences), mudança de carrier/posse e, por último,
// contato brusco da bola normalizado por tick.
function decisionPoints(row, parsed, scheme) {
  const halfWidth = finite(row?.stadium?.width) && +row.stadium.width > 0
    ? +row.stadium.width / 2 : 550;
  const raw = [];
  const add = (sampleIndex, kind, source, hint = {}) => {
    if (sampleIndex < 0 || sampleIndex >= parsed.length) return;
    raw.push({ sampleIndex, kind, source, hint });
  };

  for (const entry of Array.isArray(row?.shotSamples) ? row.shotSamples : [])
    add(indexFromEntry(entry, parsed), 'shot', 'shotSamples', actorHintOf(entry, scheme));
  for (const entry of Array.isArray(row?.referenceSequences) ? row.referenceSequences : [])
    add(indexFromEntry(entry, parsed), kindOfEntry(entry), 'referenceSequences',
      actorHintOf(entry, scheme));

  const carrierKey = sample => sample?.carrier
    ? sample.carrier.team + ':' + String(sample.carrier.id) : null;
  for (let i = 1; i < parsed.length; i++) {
    const prev = parsed[i - 1], cur = parsed[i];
    const prevKey = carrierKey(prev), curKey = carrierKey(cur);
    // Carrier precisa ter segurado a bola (2 amostras) ou soltado com força,
    // pra não virar decisão o ruído de "mais perto da bola" a cada amostra.
    const heldBefore = i >= 2 && carrierKey(parsed[i - 2]) === prevKey && prevKey !== null;
    const releaseSpeed = ballVelocityAfter(parsed, i - 1)?.speed ?? 0;
    if (prevKey && curKey && prevKey !== curKey && (heldBefore || releaseSpeed >= 1.2)) {
      add(i - 1, classifyRelease(parsed, i - 1, halfWidth), 'carrierChange',
        { id: String(prev.carrier.id), team: prev.carrier.team });
    } else if (prevKey && !curKey && (heldBefore || releaseSpeed >= 1.2)) {
      // Liberação: só conta se outro jogador assume logo em seguida ou a bola
      // sai com velocidade de passe/chute.
      let assumed = false;
      for (let j = i; j <= Math.min(parsed.length - 1, i + 6); j++) {
        const key = carrierKey(parsed[j]);
        if (key && key !== prevKey) { assumed = true; break; }
      }
      if (assumed || releaseSpeed >= 1.2)
        add(i - 1, classifyRelease(parsed, i - 1, halfWidth), 'carrierRelease',
          { id: String(prev.carrier.id), team: prev.carrier.team });
    } else if (!prevKey && !curKey && prev.carrierTeam &&
        prev.carrierTeam !== cur.carrierTeam) {
      // Troca direta de posse ou liberação (posse null) assumida pelo outro
      // time logo em seguida.
      let assumedByOther = Boolean(cur.carrierTeam);
      for (let j = i; !assumedByOther && j <= Math.min(parsed.length - 1, i + 6); j++) {
        if (parsed[j].carrierTeam && parsed[j].carrierTeam !== prev.carrierTeam)
          assumedByOther = true;
      }
      if (assumedByOther)
        add(i - 1, classifyRelease(parsed, i - 1, halfWidth), 'possessionChange',
          { team: prev.carrierTeam });
    }
  }

  for (let i = 2; i < parsed.length - 3; i++) {
    const ball = parsed[i].ball, before = parsed[i - 1].ball, after = parsed[i + 1].ball;
    if (!ball || !before || !after) continue;
    const dtIn = parsed[i].tick !== null && parsed[i - 1].tick !== null &&
      parsed[i].tick > parsed[i - 1].tick ? parsed[i].tick - parsed[i - 1].tick : 1;
    const dtOut = parsed[i + 1].tick !== null && parsed[i].tick !== null &&
      parsed[i + 1].tick > parsed[i].tick ? parsed[i + 1].tick - parsed[i].tick : 1;
    const incoming = { x: (ball.x - before.x) / dtIn, y: (ball.y - before.y) / dtIn };
    const outgoing = { x: (after.x - ball.x) / dtOut, y: (after.y - ball.y) / dtOut };
    const inSpeed = Math.hypot(incoming.x, incoming.y);
    const outSpeed = Math.hypot(outgoing.x, outgoing.y);
    const turn = Math.abs(Math.atan2(
      Math.sin(Math.atan2(outgoing.y, outgoing.x) - Math.atan2(incoming.y, incoming.x)),
      Math.cos(Math.atan2(outgoing.y, outgoing.x) - Math.atan2(incoming.y, incoming.x))));
    const abrupt = outSpeed >= 1.15 && (outSpeed >= inSpeed * 1.18 + 0.18 || turn >= 0.48);
    if (!abrupt) continue;
    add(i, classifyRelease(parsed, i, halfWidth), 'ballContact', {});
  }

  // Resolve ator e valida a amostra da decisão; funde pontos vizinhos
  // mantendo a evidência mais forte.
  const resolved = [];
  for (const point of raw) {
    const sample = parsed[point.sampleIndex];
    if (!sample?.valid) continue;
    let actor = null;
    if (point.hint.id)
      actor = sample.players.find(p => p.id === point.hint.id &&
        (!point.hint.team || p.team === point.hint.team)) || null;
    if (!actor && sample.carrier && finite(sample.carrier.x))
      actor = sample.players.find(p => p.id === String(sample.carrier.id) &&
        p.team === sample.carrier.team) || null;
    if (!actor) {
      const team = point.hint.team || sample.carrierTeam;
      const pool = team ? sample.players.filter(p => p.team === team) : sample.players;
      actor = pool.slice().sort((a, b) => dist(a, sample.ball) - dist(b, sample.ball))[0] || null;
      // Sem carrier registrado, o ator inferido precisa estar perto da bola.
      if (actor && point.source === 'ballContact' && dist(actor, sample.ball) > 40) continue;
    }
    if (!actor) continue;
    resolved.push({
      sampleIndex: point.sampleIndex, kind: point.kind, source: point.source,
      actorTeam: actor.team, actorId: String(actor.id), actorRole: actor.role || null, actorLabel: actor.label || null, tick: sample.tick
    });
  }
  resolved.sort((a, b) => a.sampleIndex - b.sampleIndex ||
    SOURCE_PRIORITY[a.source] - SOURCE_PRIORITY[b.source]);
  const merged = [];
  for (const point of resolved) {
    const last = merged[merged.length - 1];
    if (last && point.sampleIndex - last.sampleIndex < 4) {
      if (SOURCE_PRIORITY[point.source] < SOURCE_PRIORITY[last.source])
        merged[merged.length - 1] = point;
      continue;
    }
    merged.push(point);
  }
  if (merged.length <= MAX_POINTS_PER_MATCH) return merged;
  const picked = [];
  for (let k = 0; k < MAX_POINTS_PER_MATCH; k++)
    picked.push(merged[Math.floor(k * merged.length / MAX_POINTS_PER_MATCH)]);
  return picked;
}

// Extrai experiências elegíveis de UM registro e emite uma a uma. Quem
// chama decide reter ou descartar: no streaming, cada experiência é
// consumida e liberada antes da próxima linha ser lida.
function createExtractStats() {
  return {
    eligibleExperiences: 0, curatedExperiences: 0,
    rejected: { semOrigem: 0, semAmostras: 0, semDecisao: 0, janelaCurta: 0, semJogadores: 0 },
    decisionSources: {},
    format: { samplesWithBall: 0, samplesWithSixPlayers: 0,
      samplesWithCarrier: 0, samplesWithCarrierTeam: 0 }
  };
}

// Janela de UMA jogada em volta do ponto de decisao. Volta ate o inicio da
// posse do time do ator (teto 15s pra tras) e avanca ate o desfecho ou ate
// fechar 30s de janela total, o que vier primeiro. Devolve tambem o motivo
// do fim, pra tela/declaracao nunca fingirem desfecho que nao houve.
function playWindow(parsed, point) {
  const tickAt = i => parsed[i]?.tick ?? null;
  const spanTicks = (a, b) => {
    const ta = tickAt(a), tb = tickAt(b);
    // Sem tick registrado, amostra vale 10 ticks (positionsEvery da memoria).
    return ta !== null && tb !== null ? Math.abs(tb - ta) : Math.abs(b - a) * 10;
  };
  const jump = (a, b) => parsed[a]?.ball && parsed[b]?.ball &&
    dist(parsed[a].ball, parsed[b].ball) > 220; // reset/saida: bola teleporta
  const goalAt = i => parsed[i]?.ball && Math.abs(parsed[i].ball.x) >= 545 &&
    Math.abs(parsed[i].ball.y) <= 82;
  const team = point.actorTeam;
  // Pra tras: inicio da posse (posse adversaria sustentada ou reset barra).
  let start = point.sampleIndex, oppRun = 0;
  while (start > 0 && spanTicks(start - 1, point.sampleIndex) <= WINDOW_BEFORE_MAX_TICKS) {
    if (jump(start - 1, start) || goalAt(start - 1)) break;
    if (team && parsed[start - 1].carrierTeam && parsed[start - 1].carrierTeam !== team) {
      if (++oppRun >= 6) { start += oppRun - 1; break; } // 1s de posse deles: jogada comeca depois
    } else oppRun = 0;
    start--;
  }
  // Pra frente: ate o desfecho, sem passar do teto de 30s da janela inteira.
  let end = point.sampleIndex, endReason = 'fim_dos_dados';
  let oppTicks = 0, deadTicks = 0;
  for (let i = point.sampleIndex + 1; i < parsed.length; i++) {
    if (spanTicks(start, i) > PLAY_MAX_TICKS) { endReason = 'teto_30s'; break; }
    if (jump(i - 1, i)) { endReason = 'reset'; break; }
    end = i;
    if (goalAt(i)) { endReason = 'gol'; end = Math.min(parsed.length - 1, i + 3); break; }
    const ct = parsed[i].carrierTeam;
    if (team && ct && ct !== team) {
      if (++oppTicks >= 6) { endReason = 'posse_adversario'; break; }
    } else oppTicks = 0;
    const prev = parsed[i - 1], cur = parsed[i];
    const speed = prev?.ball && cur?.ball
      ? dist(prev.ball, cur.ball) / Math.max(1, spanTicks(i - 1, i)) : 9;
    if (!ct && speed < 0.4) {
      if (++deadTicks >= 12) { endReason = 'bola_morta'; break; }
    } else deadTicks = 0;
    if (i === parsed.length - 1) endReason = 'fim_dos_dados';
  }
  if (spanTicks(start, end) > PLAY_MAX_TICKS) {
    while (end > point.sampleIndex && spanTicks(start, end) > PLAY_MAX_TICKS) end--;
    endReason = 'teto_30s';
  }
  // Jogada curta demais pro minimo da tela: estende o contexto pra tras
  // (nunca inventa desfecho depois do fim).
  while (end - start + 1 < MIN_WINDOW_SAMPLES && start > 0 &&
      spanTicks(start - 1, end) <= PLAY_MAX_TICKS && !jump(start - 1, start)) start--;
  return { startIndex: start, endIndex: end, endReason,
    windowSeconds: Math.round(spanTicks(start, end) / 60 * 10) / 10 };
}

function extractRowExperiences(row, stats, emit) {
  const { rejected, decisionSources, format } = stats;
  const matchKey = replayKey(row);
  if (!matchKey) { rejected.semOrigem++; return; }
  const scheme = teamSchemeOf(row);
  const parsed = parseSamples(row, scheme);
  for (const sample of parsed) {
    if (sample.ball) format.samplesWithBall++;
    if (sample.players.length >= MIN_PLAYERS) format.samplesWithSixPlayers++;
    if (sample.carrier) format.samplesWithCarrier++;
    if (sample.carrierTeam) format.samplesWithCarrierTeam++;
  }
  if (parsed.length < MIN_WINDOW_SAMPLES) { rejected.semAmostras++; return; }
  const points = decisionPoints(row, parsed, scheme);
  if (!points.length) { rejected.semDecisao++; return; }
  for (const point of points) {
    const { startIndex, endIndex, endReason, windowSeconds } = playWindow(parsed, point);
    const windowParsed = parsed.slice(startIndex, endIndex + 1);
    // Afina amostras exibidas acima do teto mantendo inicio, decisao e fim;
    // decisionSampleOffset diz onde a decisao ficou na lista exibida.
    const validIdx = windowParsed.map((s, i) => s.valid ? i : -1).filter(i => i >= 0);
    let shownIdx = validIdx;
    if (validIdx.length > MAX_WINDOW_SAMPLES) {
      const stride = Math.ceil(validIdx.length / MAX_WINDOW_SAMPLES);
      const keep = new Set(validIdx.filter((_, k) => k % stride === 0));
      keep.add(validIdx[0]); keep.add(validIdx[validIdx.length - 1]);
      keep.add(point.sampleIndex - startIndex);
      shownIdx = validIdx.filter(i => keep.has(i));
    }
    const window = shownIdx.map(i => normOf(windowParsed[i]));
    const decisionSampleOffset = shownIdx.indexOf(point.sampleIndex - startIndex);
    // Janela real: amostras inválidas isoladas são descartadas, nunca
    // completadas; a amostra da decisão precisa estar presente e válida.
    if (!parsed[point.sampleIndex].valid || window.length < MIN_WINDOW_SAMPLES ||
        window.length < windowParsed.length * 0.7) {
      rejected.janelaCurta++; continue;
    }
    const byKey = new Map();
    for (const sample of windowParsed) {
      for (const p of sample.players) {
        const key = JSON.stringify([matchKey, p.team, p.id]);
        if (!byKey.has(key)) byKey.set(key, { key, team: p.team, name: p.name, role: p.role, label: p.label });
      }
    }
    const identityPlayers = [...byKey.values()];
    const perTeam = { red: 0, blue: 0 };
    for (const p of identityPlayers) perTeam[p.team]++;
    if (identityPlayers.length < MIN_PLAYERS || perTeam.red < 2 || perTeam.blue < 2) {
      rejected.semJogadores++; continue;
    }
    decisionSources[point.source] = (decisionSources[point.source] || 0) + 1;
    const playId = 'memoria-' + sha([matchKey, point.sampleIndex].join(':')).slice(0, 16);
    stats.eligibleExperiences++;
    if (isCuratedRow(row)) stats.curatedExperiences++;
    emit({
      playId,
      kind: point.kind,
      provenance: {
        source: MEMORY_SOURCE,
        sourceReplayId: row.sourceReplayId,
        matchIndex: row.matchIndex,
        matchKey,
        sampleIndex: point.sampleIndex,
        tick: point.tick,
        decisionSource: point.source,
        collectionSource: typeof row.source === 'string' ? row.source : null,
        curated: isCuratedRow(row),
        ingestedAt: typeof row.ingestedAt === 'string' ? row.ingestedAt : null,
        windowStartIndex: startIndex,
        windowEndIndex: endIndex, decisionSampleOffset,
        windowSeconds, windowEndReason: endReason, windowMaxSeconds: PLAY_MAX_SECONDS,
        actorTeam: point.actorTeam,
        actorId: point.actorId,
        actorRole: point.actorRole,
        actorLabel: point.actorLabel,
        stadium: typeof row.stadium?.name === 'string' ? row.stadium.name : null
      },
      play: {
        missionId: typeof row.missionId === 'string' && row.missionId ? row.missionId : 'hbr2-memoria',
        replayId: row.sourceReplayId,
        matchId: matchKey,
        playId,
        // Tick/frame só quando a memória registrou; nunca inventado.
        frameStart: window[0].frame,
        frameEnd: window[window.length - 1].frame,
        title: (point.kind === 'shot' ? 'Finalização' : 'Passe') +
          ' da memória do THOR · ' + matchKey + ' · amostra ' + point.sampleIndex,
        players: identityPlayers.map(p => ({
          playerKey: p.key, team: p.team,
          label: p.label, jersey: null, role: p.role
        })),
        samples: window,
        evidence: [{
          id: playId + ':origem', kind: 'memory_experience',
          source: MEMORY_SOURCE, provenance: 'replay_features_persisted',
          sourceReplayId: row.sourceReplayId, matchIndex: row.matchIndex,
          sampleIndex: point.sampleIndex, tick: point.tick,
          decisionSource: point.source, collectionSource: typeof row.source === 'string' ? row.source : null,
          curated: isCuratedRow(row),
          windowStartIndex: startIndex, windowEndIndex: endIndex, decisionSampleOffset,
          windowSeconds, windowEndReason: endReason, windowMaxSeconds: PLAY_MAX_SECONDS
        }],
        // Sem opinião registrada na memória: não inventar nota, melhor
        // opção nem porquê. A revelação pós-voto diz “ainda não sabe”.
        thor: {
          status: 'unknown', summary: null, rating: null,
          bestOption: null, reason: null, expectedEvidence: null,
          source: null,
          unknownReason: 'THOR ainda não sabe: não há opinião registrada dele para este lance na memória.'
        },
        origin: {
          kind: 'thor_memory', source: MEMORY_SOURCE,
          sourceReplayId: row.sourceReplayId, matchIndex: row.matchIndex,
          matchKey, sampleIndex: point.sampleIndex, tick: point.tick,
          decisionSource: point.source, collectionSource: typeof row.source === 'string' ? row.source : null,
          curated: isCuratedRow(row),
          windowStartIndex: startIndex, windowEndIndex: endIndex, decisionSampleOffset,
          windowSeconds, windowEndReason: endReason, windowMaxSeconds: PLAY_MAX_SECONDS
        }
      }
    });
  }
}

// Rejeita sem inventar: sem origem, sem amostras suficientes, sem jogadores
// identificáveis ou janela curta demais. Com onExperience, nada é retido.
export function extractExperiences(rows, onExperience = null) {
  const stats = createExtractStats();
  const experiences = [];
  const emit = onExperience || (experience => experiences.push(experience));
  for (const row of rows || []) extractRowExperiences(row, stats, emit);
  experiences.sort((a, b) => a.playId.localeCompare(b.playId));
  return { experiences, curatedExperiences: stats.curatedExperiences, rejected: stats.rejected,
    decisionSources: stats.decisionSources, format: stats.format };
}

// Streaming linha a linha do replay-features.jsonl: lê uma partida, emite
// as experiências dela e libera tudo antes da próxima. Nunca carrega o
// arquivo inteiro nem as 163 mil amostras na memória (OOM na VPS com heap
// de ~256 MB). Retorna só a auditoria agregada, sem a lista de experiências.
export async function streamMemoryAudit(filePath, { onExperience = null } = {}) {
  const stats = createExtractStats();
  const matches = new Set();
  let records = 0, invalidLines = 0, recordsWithOrigin = 0, stateSamples = 0;
  let curatedRecords = 0, curatedSamples = 0; const curatedMatches = new Set();
  const lines = createInterface({
    input: createReadStream(filePath, { encoding: 'utf8', highWaterMark: 64 * 1024 }),
    crlfDelay: Infinity
  });
  for await (const line of lines) {
    if (!line.trim()) continue;
    let row;
    try { row = JSON.parse(line); } catch { invalidLines++; continue; }
    records++;
    const key = replayKey(row);
    if (key) { matches.add(key); recordsWithOrigin++; }
    if (Array.isArray(row?.stateSamples)) stateSamples += row.stateSamples.length;
    if (isCuratedRow(row)) { curatedRecords++;
      if (key) curatedMatches.add(key);
      if (Array.isArray(row?.stateSamples)) curatedSamples += row.stateSamples.length; }
    extractRowExperiences(row, stats, onExperience || (() => {}));
    row = null; // libera a partida antes de ler a próxima linha
  }
  return {
    source: MEMORY_SOURCE,
    records,
    invalidLines,
    recordsWithOrigin,
    distinctMatches: matches.size,
    stateSamples,
    eligibleExperiences: stats.eligibleExperiences,
    curated: { records: curatedRecords, distinctMatches: curatedMatches.size,
      stateSamples: curatedSamples, eligibleExperiences: stats.curatedExperiences },
    rejected: stats.rejected,
    decisionSources: stats.decisionSources,
    format: stats.format
  };
}

export function auditMemory(rows, invalidLines = 0) {
  const matches = new Set();
  let samples = 0, rowsWithOrigin = 0;
  for (const row of rows || []) {
    const key = replayKey(row);
    if (key) { matches.add(key); rowsWithOrigin++; }
    if (Array.isArray(row?.stateSamples)) samples += row.stateSamples.length;
  }
  const { experiences, curatedExperiences, rejected, decisionSources, format } = extractExperiences(rows);
  const curatedRows = (rows || []).filter(isCuratedRow);
  return {
    source: MEMORY_SOURCE,
    records: (rows || []).length,
    invalidLines,
    recordsWithOrigin: rowsWithOrigin,
    distinctMatches: matches.size,
    stateSamples: samples,
    eligibleExperiences: experiences.length,
    curated: { records: curatedRows.length,
      distinctMatches: new Set(curatedRows.map(replayKey).filter(Boolean)).size,
      stateSamples: curatedRows.reduce((n, r) => n + (Array.isArray(r?.stateSamples) ? r.stateSamples.length : 0), 0),
      eligibleExperiences: curatedExperiences },
    rejected,
    decisionSources,
    format,
    experiences
  };
}

// Seleção determinística do dia, sem repetir experiência já usada em desafio
// anterior. Esgotou a memória elegível: retorna null, nunca recicla em silêncio.
// Avaliação humana é o sistema PRINCIPAL: 5 lances oficiais por dia
// (oficial-18h-1..5), cada um com todas as opções de avaliação. O slot
// legado 'oficial-18h' (1 lance/dia) segue aceito pra dias já gerados e
// conta como um dos lances do dia; 'teste' é o lance #00 separado.
export const DAILY_REVIEW_COUNT = 5;
export const OFFICIAL_REVIEW_SLOTS = Array.from({ length: DAILY_REVIEW_COUNT },
  (_, i) => 'oficial-18h-' + (i + 1));
export const CHALLENGE_SLOTS = ['teste', 'oficial-18h', ...OFFICIAL_REVIEW_SLOTS];
export const isOfficialReviewSlot = slot =>
  slot === 'oficial-18h' || OFFICIAL_REVIEW_SLOTS.includes(slot);
export const reviewItemIndex = slot => {
  const m = /^oficial-18h-(\d)$/.exec(String(slot || ''));
  return m ? Number(m[1]) : slot === 'oficial-18h' ? 1 : null;
};
// Foco principal fixo: chute/passe/física da bola. Foco secundário
// configurável pelo João (padrão: defesa/posicionamento do GK) só PRIORIZA a
// escolha do desafio/diário — não treina, não muda modelo ativo nem física.
export const PRIMARY_FOCUS = 'chute-passe-fisica-bola';
export const SECONDARY_FOCUSES = {
  'defesa-posicionamento-gk': 'Defesa e posicionamento do GK',
  'cobertura-vl': 'Cobertura e apoio do VL',
  'movimentacao-sem-bola': 'Movimentação sem bola',
  'finalizacao-pv': 'Finalização do PV',
  'nenhum': 'Sem foco secundário'
};
export const DEFAULT_SECONDARY_FOCUS = 'defesa-posicionamento-gk';
function focusTier(e, focus) {
  const role = e.provenance?.actorRole;
  switch (focus) {
    case 'defesa-posicionamento-gk': return role === 'GK' ? 0 : e.kind === 'shot' ? 1 : 2;
    case 'cobertura-vl': return role === 'VL' ? 0 : e.kind === 'pass' ? 1 : 2;
    case 'finalizacao-pv': return role === 'PV' && e.kind === 'shot' ? 0 : e.kind === 'shot' ? 1 : 2;
    case 'movimentacao-sem-bola': return e.kind === 'pass' ? 0 : 1;
    default: return 0;
  }
}
// Lance vizinho da mesma partida (<240 amostras) parece a mesma jogada:
// nunca entra no mesmo dia nem volta em dia posterior.
export const NEAR_DUPLICATE_SAMPLE_GAP = 240;
export function isNearDuplicateExperience(a, b) {
  const pa = a?.provenance || a?.origin || a, pb = b?.provenance || b?.origin || b;
  if (!pa?.matchKey || pa.matchKey !== pb?.matchKey) return false;
  if (!Number.isFinite(pa.sampleIndex) || !Number.isFinite(pb.sampleIndex)) return false;
  return Math.abs(pa.sampleIndex - pb.sampleIndex) < NEAR_DUPLICATE_SAMPLE_GAP;
}
export function selectDailyExperience(experiences, date, usedPlayIds = [], slot = 'oficial-18h', secondaryFocus = DEFAULT_SECONDARY_FOCUS, usedExperiences = []) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('Data inválida. Use AAAA-MM-DD.');
  const focus = SECONDARY_FOCUSES[secondaryFocus] ? secondaryFocus : DEFAULT_SECONDARY_FOCUS;
  const used = new Set(usedPlayIds);
  const fresh = (experiences || []).filter(e => !used.has(e.playId) &&
    !usedExperiences.some(u => isNearDuplicateExperience(e, u)));
  if (!fresh.length) return null;
  const bestCurated = Math.min(...fresh.map(curatedTier));
  const queued = fresh.filter(e => curatedTier(e) === bestCurated);
  const best = Math.min(...queued.map(e => focusTier(e, focus)));
  const pool = queued.filter(e => focusTier(e, focus) === best);
  const index = parseInt(sha('thor-desafio:' + date + ':' + slot + ':' + focus).slice(0, 8), 16) % pool.length;
  return pool[index];
}

// Os 5 lances do dia: experiências distintas, determinísticas por
// data+índice, foco secundário prioriza mas nunca repete nem recicla.
// Sem 5 elegíveis novas, devolve menos e quem chama avisa — nada inventado.
export function selectDailyExperiences(experiences, date, usedPlayIds = [],
  secondaryFocus = DEFAULT_SECONDARY_FOCUS, count = DAILY_REVIEW_COUNT, startIndex = 1,
  usedExperiences = []) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('Data inválida. Use AAAA-MM-DD.');
  const focus = SECONDARY_FOCUSES[secondaryFocus] ? secondaryFocus : DEFAULT_SECONDARY_FOCUS;
  const taken = new Set(usedPlayIds);
  const fresh = (experiences || []).filter(e => !taken.has(e.playId) &&
    !usedExperiences.some(u => isNearDuplicateExperience(e, u)));
  const picked = [];
  for (let i = 0; i < count; i++) {
    const index = startIndex + i;
    const pool = fresh.filter(e => !taken.has(e.playId) &&
      !picked.some(p => isNearDuplicateExperience(e, p)))
      .sort((a, b) => curatedTier(a) - curatedTier(b) || focusTier(a, focus) - focusTier(b, focus) ||
        sha('thor-avaliacao:' + date + ':' + index + ':' + focus + ':' + a.playId)
          .localeCompare(sha('thor-avaliacao:' + date + ':' + index + ':' + focus + ':' + b.playId)));
    if (!pool.length) break;
    picked.push(pool[0]); taken.add(pool[0].playId);
  }
  return picked;
}
// Coletor com teto pra geração em streaming na VPS (heap ~256 MB): retém só
// os melhores por (foco, hash do dia); a memória inteira nunca é carregada.
export function createDailyReviewCollector({ date, usedPlayIds = [], usedExperiences = [],
  secondaryFocus = DEFAULT_SECONDARY_FOCUS, cap = 300 } = {}) {
  const focus = SECONDARY_FOCUSES[secondaryFocus] ? secondaryFocus : DEFAULT_SECONDARY_FOCUS;
  const used = new Set(usedPlayIds);
  const kept = [];
  let total = 0, curatedTotal = 0;
  const rank = e => curatedTier(e) + ':' + focusTier(e, focus) + ':' +
    sha('thor-avaliacao-pool:' + date + ':' + focus + ':' + e.playId);
  return {
    addExperience(e) {
      if (used.has(e.playId)) return;
      if (usedExperiences.some(u => isNearDuplicateExperience(e, u))) return;
      total++; if (isCuratedExperience(e)) curatedTotal++;
      kept.push(e);
      if (kept.length > cap * 2) {
        kept.sort((a, b) => rank(a).localeCompare(rank(b)));
        kept.length = cap;
      }
    },
    finish() {
      kept.sort((a, b) => rank(a).localeCompare(rank(b)));
      // Diversidade: vizinhos da mesma partida não lotam o pool retido.
      const diverse = [];
      for (const e of kept) {
        if (diverse.some(d => isNearDuplicateExperience(e, d))) continue;
        diverse.push(e);
        if (diverse.length >= cap) break;
      }
      return { experiences: diverse, totalExperiences: total, curatedExperiences: curatedTotal,
        retainedCuratedExperiences: diverse.filter(isCuratedExperience).length,
        retainedExperiences: diverse.length };
    }
  };
}
function challengeOf(selected, { date, slot, generatedAt, focus }) {
  const itemIndex = reviewItemIndex(slot);
  return {
    date, slot, itemIndex, dailyTotal: DAILY_REVIEW_COUNT,
    scheduledTime: isOfficialReviewSlot(slot) ? '18:00' : null,
    timezone: 'America/Sao_Paulo',
    label: slot === 'teste' ? 'Desafio de teste #00'
      : 'Avaliação humana · lance ' + itemIndex + ' de ' + DAILY_REVIEW_COUNT + ' · oficial 18h',
    playId: selected.playId, kind: selected.kind,
    provenance: selected.provenance,
    generatedAt: generatedAt || new Date().toISOString(),
    generator: 'thor-daily-challenge-v1', primaryFocus: PRIMARY_FOCUS,
    priority: isCuratedExperience(selected) ? 'curated-ingest-first' : 'memory',
    secondaryFocus: focus, secondaryFocusLabel: SECONDARY_FOCUSES[focus],
    trainingStarted: false, modelTouched: false, memoryMutated: false
  };
}
// Conjunto oficial do dia: exatamente 5 lances distintos ou erro honesto.
export function buildDailyReviewSet({ rows, experiences, audit, invalidLines = 0, date,
  usedPlayIds = [], usedExperiences = [], generatedAt, secondaryFocus = DEFAULT_SECONDARY_FOCUS,
  count = DAILY_REVIEW_COUNT, startIndex = 1 } = {}) {
  const focus = SECONDARY_FOCUSES[secondaryFocus] ? secondaryFocus : DEFAULT_SECONDARY_FOCUS;
  const auditData = audit || auditMemory(rows, invalidLines);
  const pool = experiences || auditData.experiences || [];
  const picked = selectDailyExperiences(pool, date, usedPlayIds, focus, count, startIndex, usedExperiences);
  if (picked.length < count) return { ok: false, date, expected: count, found: picked.length,
    reason: 'Memória sem ' + count + ' experiências elegíveis novas pra avaliação humana de ' +
      date + ' (achou ' + picked.length + '); nada foi reciclado nem fabricado.',
    audit: { ...auditData, experiences: undefined },
    trainingStarted: false, modelTouched: false, memoryMutated: false };
  return { ok: true, date, dailyTotal: DAILY_REVIEW_COUNT,
    items: picked.map((selected, i) => {
      const slot = 'oficial-18h-' + (startIndex + i);
      return { slot, challenge: challengeOf(selected, { date, slot, generatedAt, focus }),
        play: selected.play };
    }),
    audit: { ...auditData, experiences: undefined },
    trainingStarted: false, modelTouched: false, memoryMutated: false };
}

export function buildDailyChallenge({ rows, experiences, audit, invalidLines = 0, date, slot = 'oficial-18h', usedPlayIds = [], usedExperiences = [], generatedAt, secondaryFocus = DEFAULT_SECONDARY_FOCUS }) {
  if (!CHALLENGE_SLOTS.includes(slot)) throw new Error('Slot inválido. Use teste ou oficial-18h-1..5.');
  const auditData = audit || auditMemory(rows, invalidLines);
  const focus = SECONDARY_FOCUSES[secondaryFocus] ? secondaryFocus : DEFAULT_SECONDARY_FOCUS;
  const selected = selectDailyExperience(experiences || auditData.experiences, date, usedPlayIds, slot, focus, usedExperiences);
  if (!selected) {
    return {
      ok: false, date, slot,
      reason: auditData.eligibleExperiences === 0
        ? 'Nenhuma experiência elegível na memória: faltam registros com origem (sourceReplayId+matchIndex), stateSamples com bola e 6 jogadores identificáveis e um ponto de decisão real (shotSamples, referenceSequences, mudança de carrier/posse ou contato brusco da bola).'
        : 'Todas as experiências elegíveis já viraram desafio em dias anteriores; nada foi reciclado nem sobrescrito.',
      audit: { ...auditData, experiences: undefined }
    };
  }
  return {
    ok: true, date, slot,
    challenge: challengeOf(selected, { date, slot, generatedAt, focus }),
    play: selected.play,
    audit: { ...auditData, experiences: undefined }
  };
}

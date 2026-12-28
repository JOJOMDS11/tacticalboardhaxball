// Conhecimento de mecânicas do Haxball pro THOR: extrapolation, fake shot,
// uso de cliente/OS, drible na parede e na trave.
//
// Honestidade primeiro:
// - Extrapolation é previsão NO CLIENTE de quem joga (geralmente 200 ms =
//   12 ticks a 60/s). Não muda a física nem o estado real da partida; muda
//   o que o jogador VÊ e, por isso, o tempo de reação dele e o quanto ele
//   confia no que vê (fake shot só engana por causa disso). O valor que
//   cada um usa NÃO fica gravado no replay: 200 é o típico declarado pelo
//   Jojo, não uma medida por jogador.
// - Fake shot (fake X): apertar o chute antes da bola chegar / sem contato
//   real. Na tela de quem tem extrapolation alta, a previsão mostra o chute
//   saindo; no estado real a bola não foi chutada. O replay guarda o estado
//   real (posições), não o input nem a tela de ninguém — então fake shot
//   NÃO é confirmável pelo replay. No máximo dá pra marcar CANDIDATO
//   indireto (defensor mordeu uma bola que não saiu), sempre como
//   candidato de confiança baixa, nunca como verdade nem treino.
// - Uso de cliente/OS: também não fica no replay. Não inferir, não acusar,
//   não treinar em cima disso. Fica registrado como não observável.
// - Parede e trave SÃO observáveis nas posições: rebote na parede lateral,
//   rebote na trave e drible usando a parede (mesmo portador antes/depois
//   do rebote) dá pra detectar com as amostras guardadas.
//
// Simulação: o "extra" entra como camada de PERCEPÇÃO — os agentes decidem
// olhando o estado previsto 200 ms à frente (com rebote de parede/trave na
// previsão), igual jogador com extra 200. A física autoritativa continua a
// mesma; previsão errada (fake shot, mudança de direção) engana a decisão,
// que é exatamente o efeito real do extra.

export const MECHANICS_VERSION = 'thor-mechanics-v1';
export const EXTRAPOLATION_TYPICAL_MS = 200;
export const TICKS_PER_SECOND = 60;
export const extrapolationTicks = (ms = EXTRAPOLATION_TYPICAL_MS) =>
  Math.max(0, Math.round(ms / 1000 * TICKS_PER_SECOND));

// Campo Bazinga x3 (mesmas constantes do motor da bifurcação).
export const FIELD = Object.freeze({ halfWidth: 550, halfHeight: 240,
  goalHalfHeight: 80, ballRadius: 6.25, playerRadius: 15,
  ballDamping: 0.99, playerDamping: 0.96, wallBounce: 0.4, postBounce: 0.46 });
export const POSTS = Object.freeze([
  { x: -FIELD.halfWidth, y: -FIELD.goalHalfHeight },
  { x: -FIELD.halfWidth, y: FIELD.goalHalfHeight },
  { x: FIELD.halfWidth, y: -FIELD.goalHalfHeight },
  { x: FIELD.halfWidth, y: FIELD.goalHalfHeight }]);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Prevê um disco `ticks` à frente com damping e rebote nas paredes laterais
// e na linha de fundo fora do gol (trave/parede), como a previsão do cliente
// faz. Não prevê chute, roubo nem mudança de comando: é extrapolação linear
// com rebote, igual à do jogo — por isso fake shot engana quem olha.
export function extrapolateDisc(disc, ticks, {
  radius = FIELD.ballRadius, damping = FIELD.ballDamping, bounce = true
} = {}) {
  let { x, y } = disc;
  let vx = disc.vx || 0, vy = disc.vy || 0;
  const maxY = FIELD.halfHeight - radius;
  const maxX = FIELD.halfWidth - radius;
  for (let t = 0; t < ticks; t++) {
    x += vx; y += vy;
    vx *= damping; vy *= damping;
    if (!bounce) continue;
    if (Math.abs(y) > maxY && Math.abs(x) < FIELD.halfWidth) {
      y = Math.sign(y) * maxY; vy *= -FIELD.wallBounce;
    }
    if (Math.abs(x) > maxX && Math.abs(y) >= FIELD.goalHalfHeight) {
      x = Math.sign(x) * maxX; vx *= -FIELD.postBounce;
    }
  }
  return { x, y, vx, vy };
}

// Estado como quem joga com extra enxerga: bola e jogadores previstos.
// O estado autoritativo não é tocado (cópia nova).
export function perceivedState(state, ms = EXTRAPOLATION_TYPICAL_MS) {
  const ticks = extrapolationTicks(ms);
  if (!ticks) return state;
  return {
    ...state,
    ball: extrapolateDisc(state.ball, ticks),
    players: state.players.map(p => ({ ...p,
      ...extrapolateDisc(p, ticks,
        { radius: FIELD.playerRadius, damping: FIELD.playerDamping }) }))
  };
}

const ballOf = s => s?.ball && Number.isFinite(s.ball.x) ? s.ball : null;
const frameOf = (s, i) => Number.isFinite(s?.frame) ? s.frame
  : Number.isFinite(s?.tick) ? s.tick : i;

// Detecta sinais observáveis nas amostras reais da janela do lance.
// Amostras: [{frame|tick, ball:{x,y}, players:[{id,team,x,y}], carrierId?,
// carrierTeam?}]. Retorna contagens + frames; fake shot e OS voltam como
// não observáveis (com candidato indireto rotulado, se houver).
export function detectMechanicsSignals(samples) {
  const rows = (Array.isArray(samples) ? samples : [])
    .map((s, i) => ({ s, i, frame: frameOf(s, i), ball: ballOf(s) }))
    .filter(r => r.ball);
  const signals = {
    version: MECHANICS_VERSION,
    extrapolation: { typicalMs: EXTRAPOLATION_TYPICAL_MS,
      ticks: extrapolationTicks(), observableInReplay: false,
      note: 'Extra típico de 200 ms é previsão no cliente de quem joga; ' +
        'o valor de cada jogador não fica no replay.' },
    fakeShot: { status: 'nao_observavel_no_replay', confirmed: false,
      candidate: null,
      note: 'Fake shot é input + tela de quem tem extra; o replay guarda ' +
        'só o estado real, sem input. Não dá pra confirmar pelo replay.' },
    osClient: { observableInReplay: false,
      note: 'Uso de cliente/OS não fica no replay; não inferir nem acusar.' },
    wallBounces: [], postBounces: [], wallDribbleCandidates: []
  };
  if (rows.length < 3) return signals;
  const vel = i => {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)];
    const dt = Math.max(1, b.frame - a.frame);
    return { vx: (b.ball.x - a.ball.x) / dt, vy: (b.ball.y - a.ball.y) / dt };
  };
  const carrierNear = (row, maxDist = 45) => {
    const players = row.s.players || [];
    const byId = row.s.carrierId
      ? players.find(p => String(p.id) === String(row.s.carrierId)) : null;
    const nearest = players.slice()
      .sort((a, b) => dist(a, row.ball) - dist(b, row.ball))[0];
    const p = byId || nearest;
    return p && dist(p, row.ball) <= maxDist ? p : null;
  };
  for (let i = 1; i < rows.length - 1; i++) {
    const row = rows[i], before = vel(i - 1), after = vel(i + 1);
    const speedBefore = Math.hypot(before.vx, before.vy);
    if (speedBefore < 0.8) continue;
    // Parede lateral: bola encostada em |y|~240 e vy inverte.
    if (Math.abs(row.ball.y) >= FIELD.halfHeight - FIELD.ballRadius - 6 &&
        Math.abs(row.ball.x) < FIELD.halfWidth &&
        before.vy !== 0 && Math.sign(after.vy) === -Math.sign(before.vy) &&
        Math.abs(after.vy) > 0.2) {
      signals.wallBounces.push({ frame: row.frame,
        side: row.ball.y > 0 ? 'baixo' : 'cima' });
      // Drible na parede (candidato): mesmo jogador com a bola antes e
      // depois do rebote, sem outro tocar no meio.
      const near = (from, to) => rows.slice(from, to + 1)
        .map(carrierNear).filter(Boolean);
      const pre = near(Math.max(0, i - 8), i - 1).at(-1);
      const post = near(i + 1, Math.min(rows.length - 1, i + 10))[0];
      if (pre && post && String(pre.id) === String(post.id) &&
          pre.team === post.team)
        signals.wallDribbleCandidates.push({ frame: row.frame,
          playerId: String(pre.id), team: pre.team,
          confidence: 'candidato' });
      continue;
    }
    // Trave: bola perto de uma trave e direção muda forte.
    const post = POSTS.find(p => dist(row.ball, p) <= 30);
    if (post) {
      const dot = (before.vx * after.vx + before.vy * after.vy) /
        (speedBefore * (Math.hypot(after.vx, after.vy) || 1));
      if (dot < 0.5) signals.postBounces.push({ frame: row.frame,
        post: { x: post.x, y: post.y } });
    }
  }
  // Candidato indireto de fake shot: defensor acelera pra cima da bola/gol
  // enquanto a bola praticamente não se mexe e o portador mantém a posse.
  // É só candidato (pode ser pressão normal); nunca confirma fake shot.
  for (let i = 2; i < rows.length - 2 && !signals.fakeShot.candidate; i++) {
    const row = rows[i];
    const carrier = carrierNear(row, FIELD.playerRadius + FIELD.ballRadius + 6);
    if (!carrier) continue;
    const ballMove = dist(rows[i - 2].ball, rows[i + 2].ball);
    if (ballMove > 14) continue;
    const opponents = (row.s.players || []).filter(p => p.team !== carrier.team);
    for (const opp of opponents) {
      const at = r => (r.s.players || [])
        .find(p => String(p.id) === String(opp.id) && p.team === opp.team);
      const a = at(rows[i - 2]), b = at(rows[i + 2]);
      if (!a || !b) continue;
      const closed = dist(a, rows[i - 2].ball) - dist(b, rows[i + 2].ball);
      if (closed >= 26 && dist(b, rows[i + 2].ball) <= 70) {
        signals.fakeShot.candidate = { frame: row.frame,
          carrierId: String(carrier.id), defenderId: String(opp.id),
          confidence: 'baixa', label: 'defensor_mordeu_sem_a_bola_sair' };
        break;
      }
    }
  }
  return signals;
}

// Frase normal pro resumo, só quando o sinal foi detectado de verdade.
export function mechanicsSpeech(signals) {
  if (!signals) return '';
  const parts = [];
  if (signals.wallDribbleCandidates?.length)
    parts.push('A parede entra na jogada: a bola bate e volta pro mesmo jogador, drible usando a parede');
  else if (signals.wallBounces?.length)
    parts.push('A bola usa a parede no lance, então quem lê o rebote chega antes');
  if (signals.postBounces?.length)
    parts.push('Tem bola na trave no lance, rebote que muda a jogada inteira');
  if (signals.fakeShot?.candidate)
    parts.push('Parece que o defensor mordeu um fake shot, mas isso o replay não prova: fake shot é input e tela de quem tem extra, aqui é só candidato');
  return parts.length ? parts.join('. ') + '.' : '';
}

export function mechanicsKnowledge() {
  return {
    version: MECHANICS_VERSION,
    extrapolation: {
      typicalMs: EXTRAPOLATION_TYPICAL_MS,
      ticks: extrapolationTicks(),
      meaning: 'Quem joga geralmente usa extra 200: enxerga o jogo ' +
        'previsto 200 ms (12 ticks) à frente. Reage antes no rebote de ' +
        'parede/trave e no passe de primeira, mas pode ser enganado por ' +
        'fake shot e mudança de direção, porque a previsão não sabe do ' +
        'input novo. Não muda a física nem o estado real.',
      simulation: 'Na simulação do THOR o extra entra como percepção: ' +
        'os agentes decidem olhando o estado previsto 200 ms à frente; ' +
        'a física autoritativa é a mesma.'
    },
    fakeShot: {
      meaning: 'Apertar o chute antes da bola chegar: na tela de quem ' +
        'tem extra alto parece que chutou, no estado real a bola não saiu. ' +
        'Serve pra fazer o defensor/GK morder e abrir o outro lado.',
      replay: 'Não confirmável pelo replay (sem input e sem a tela de ' +
        'ninguém); só candidato indireto de confiança baixa.'
    },
    osClient: {
      meaning: 'Uso de cliente/OS é escolha de quem joga fora da partida.',
      replay: 'Não observável no replay; não inferir, não acusar, não treinar.'
    },
    wallAndPost: {
      meaning: 'Parede e trave são parte do drible e do chute: tabela na ' +
        'parede pra passar do marcador, rebote da trave pra pegar a ' +
        'segunda bola. Quem tem extra 200 lê o rebote antes.',
      replay: 'Observável nas posições: rebote detectado nas amostras.'
    }
  };
}

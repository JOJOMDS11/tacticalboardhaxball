// Filtro Bazinga x3 no cabeçalho/início do replay (coletor TheHax).
//
// Problema que isto resolve: o TheHax tem ~1 milhão de replays e quase
// nenhum é Futsal x3 Bazinga. Antes, o coletor enfileirava TUDO e quem
// descartava era o ingest/worker depois — fila e quarentena enchiam de
// replay inútil (261 enfileirados, 145 em quarentena numa checagem).
//
// Agora o coletor abre o replay, lê só até o primeiro início de partida,
// confere o estádio por DIMENSÕES + FÍSICA (nunca só pelo nome, mesma
// regra do extrair.js/thor-map-filter) e:
//   - Bazinga x3  -> segue pra fila (quem prova 3x3 simultâneo continua
//                    sendo o ingest, como antes);
//   - outro mapa  -> descartado aqui, NÃO entra na fila, e o id fica
//                    marcado em vistos.json pra nunca baixar de novo;
//   - inconclusivo (sem node-haxball, timeout, sem início de partida)
//                 -> fail-open: enfileira como antes e conta separado,
//                    pra filtro quebrado nunca virar perda de dado.
//
// Trade-off declarado: replay que COMEÇA em outro mapa e troca pra
// Bazinga no meio é descartado no modo padrão (decisão no 1º estádio,
// que é o que torna o filtro barato). Pra varrer todos os inícios de
// partida do arquivo, rode com FILTRO_BAZINGA_VARRE_TUDO=1 — mais lento,
// porque simula o replay inteiro só procurando troca de mapa.
'use strict';

const FILTRO_VERSION = 'filtro-bazinga-cabecalho-v1';

// Mesma régua do extrair.js (produção): 620x270, fundo 550x240,
// bola r6.25/bCoef0.4/damping0.99/invMass1.5, jogador r15/bCoef0/
// accel0.11/kickingAccel0.083/kick5. Física provada = >=2 parâmetros
// presentes e TODOS batendo. Nome do mapa é só registro, nunca decide.
const perto = (v, e, t = 0.011) =>
  Number.isFinite(Number(v)) && Math.abs(Number(v) - e) <= t;

function ehX3(stadium, ballDisc, playerDisc) {
  if (!stadium || typeof stadium !== 'object') return false;
  if (!perto(stadium.width, 620, 0.01) || !perto(stadium.height, 270, 0.01)) return false;
  const bg = stadium.bg || {};
  if (bg.width != null && !perto(bg.width, 550, 0.01)) return false;
  if (bg.height != null && !perto(bg.height, 240, 0.01)) return false;
  const bp = stadium.ballPhysics || {}, pp = stadium.playerPhysics || {};
  const checks = [
    [bp.radius ?? ballDisc?.radius, 6.25], [bp.bCoef ?? ballDisc?.bCoef, 0.4],
    [bp.damping, 0.99], [bp.invMass, 1.5],
    [pp.radius ?? playerDisc?.radius, 15], [pp.bCoef, 0],
    [pp.acceleration, 0.11], [pp.kickingAcceleration, 0.083], [pp.kickStrength, 5],
  ].filter(([v]) => v != null);
  return checks.length >= 2 && checks.every(([v, e]) => perto(v, e, 0.0011));
}

function carregarReplay() {
  try { return require('node-haxball')().Replay; } catch { return null; }
}

// bytes: Buffer/Uint8Array do .hbr2 já baixado.
// Devolve { bazinga: true|false|null, motivo, estadios: [nomes vistos],
//           filtroVersion }. null = inconclusivo (fail-open no coletor).
// opcoes.Replay permite injetar mock em teste; opcoes.varreTudo e
// opcoes.timeoutMs têm padrão pelo ambiente.
function avaliarCabecalho(bytes, opcoes = {}) {
  const Replay = opcoes.Replay !== undefined ? opcoes.Replay : carregarReplay();
  const varreTudo = opcoes.varreTudo ?? process.env.FILTRO_BAZINGA_VARRE_TUDO === '1';
  const timeoutMs = opcoes.timeoutMs ?? (Number(process.env.FILTRO_BAZINGA_TIMEOUT_MS) || 20000);
  const base = { filtroVersion: FILTRO_VERSION, estadios: [] };

  if (!bytes || bytes.length < 12 ||
      Buffer.from(bytes.slice(0, 4)).toString() !== 'HBR2') {
    return Promise.resolve({ ...base, bazinga: false, motivo: 'nao_e_hbr2' });
  }
  if (!Replay) {
    return Promise.resolve({ ...base, bazinga: null, motivo: 'node_haxball_ausente' });
  }

  return new Promise(resolve => {
    const estadios = [];
    let decidido = false, viuInicio = false, r = null, timer = null;
    const decidir = (bazinga, motivo) => {
      if (decidido) return;
      decidido = true;
      clearTimeout(timer);
      try { r?.destroy(); } catch {}
      resolve({ ...base, estadios, bazinga, motivo });
    };
    const olharEstadio = () => {
      const st = r?.state?.stadium;
      if (!st) return;
      viuInicio = true;
      if (st.name && !estadios.includes(st.name)) estadios.push(st.name);
      // Discos do primeiro tick provam física quando o estádio omite
      // ballPhysics/playerPhysics (mesmo truque do extrair.js).
      let ballDisc = null, playerDisc = null;
      try {
        ballDisc = r.gameState?.physicsState?.discs?.[0] || null;
        playerDisc = r.state.players?.find(p => p.team?.id && p.disc)?.disc || null;
      } catch {}
      if (ehX3(st, ballDisc, playerDisc)) decidir(true, 'bazinga_x3');
      else if (!varreTudo) decidir(false, 'mapa_fora_do_bazinga_x3');
      // varreTudo: segue até um início Bazinga ou o fim do arquivo.
    };
    try {
      r = Replay.read(bytes, {
        onGameStart: olharEstadio,
        // Alguns replays já começam com a partida rolando, sem onGameStart
        // antes do primeiro tick: o primeiro tick também decide.
        onGameTick: () => { if (!viuInicio) olharEstadio(); },
      }, {
        requestAnimationFrame: cb => setImmediate(() => cb(performance.now())),
        cancelAnimationFrame: clearImmediate,
      });
    } catch (error) {
      return decidir(false, `replay_ilegivel: ${String(error.message || error).slice(0, 200)}`);
    }
    r.onEnd = () => decidir(
      viuInicio ? false : null,
      viuInicio ? 'mapa_fora_do_bazinga_x3' : 'sem_inicio_de_partida');
    timer = setTimeout(
      () => decidir(null, viuInicio ? 'timeout_varrendo' : 'timeout_sem_inicio'),
      timeoutMs);
    // Velocidade alta: só queremos o(s) início(s) de partida, não os frames.
    try { r.setSpeed(2000); } catch {}
  });
}

module.exports = { avaliarCabecalho, ehX3, FILTRO_VERSION };

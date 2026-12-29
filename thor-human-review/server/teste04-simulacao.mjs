// Teste das 04:00 DE VERDADE (jojos 29/12, auditoria KO): promessa
// "vou testar" so existe se esta simulacao roda na absorcao e o
// resultado cai no inbox do avaliador. Modulo PURO e deterministico:
// clona a cena guardada da bifurcacao (estado inicial + alvos A/B),
// roda os dois ramos numa fisica simples (bola/parede/trave com as
// constantes Bazinga x3, corrida pro alvo, azul simples pressionando/
// cobrindo) e mede gol / perda / posse por ramo. Nao e o motor do
// jogo nem azul inteligente: mede direcao, nao prova verdade — o
// texto do resultado declara isso. Sem cena completa, nao agenda e
// ninguem promete teste.
const num = v => Number.isFinite(Number(v)) && v != null ? Number(v) : null;
const pt = q => {
  if (Array.isArray(q) && num(q[0]) != null && num(q[1]) != null)
    return { x: Number(q[0]), y: Number(q[1]), vx: num(q[2]) || 0, vy: num(q[3]) || 0 };
  if (q && typeof q === 'object' && num(q.x) != null && num(q.y) != null)
    return { x: Number(q.x), y: Number(q.y), vx: num(q.vx) || 0, vy: num(q.vy) || 0 };
  return null;
};

// Constantes Bazinga x3 (mesmas do template do desafio, so leitura):
// campo 550x240, gol meia-altura 80, jogador r15, bola r6,25.
const CAMPO = { hx: 550, hy: 240, golHy: 80, golX: 557.5 };
const FIS = { bolaDamping: 0.99, bolaBCoef: 0.4, jogadorDamping: 0.96,
  jogadorAcc: 0.11, kickImpulse: 7.5, contato: 21.25 };
const CHUTA = new Set(['pass', 'passe', 'shoot', 'chute', 'wall', 'parede',
  'clear', 'recuo', 'cross', 'cruzamento', 'through', 'profundidade']);

// Cena simulavel = estado inicial completo + focal + alvos A/B.
// Faltando qualquer pedaco, retorna ok:false com o motivo — e a
// resposta do inbox NAO promete teste (auditoria KO).
export function cenaTeste04(item) {
  if (!item || typeof item !== 'object')
    return { ok: false, motivo: 'sem item da bifurcação guardado' };
  const ini = item.initialState || item.estadoInicial || {};
  const jogadores = (Array.isArray(ini.players) ? ini.players : [])
    .map(p => {
      const pos = pt(p);
      if (!pos || p.id == null) return null;
      const team = ['red', 'blue'].includes(p.team) ? p.team
        : /azul|blue/i.test(String(p.label || '')) ? 'blue'
        : /vermelho|red/i.test(String(p.label || '')) ? 'red' : null;
      if (!team) return null;
      return { id: p.id, team, role: String(p.role || '').toUpperCase() || null,
        label: p.label || null, ...pos };
    }).filter(Boolean);
  if (jogadores.length !== 6 ||
      jogadores.filter(p => p.team === 'red').length !== 3 ||
      jogadores.filter(p => p.team === 'blue').length !== 3)
    return { ok: false, motivo: 'estado inicial sem os 6 jogadores (3x3) com posição/time' };
  const focal = jogadores.find(p => String(p.id) === String(item.focalPlayerId));
  if (!focal) return { ok: false, motivo: 'jogador focal não está no estado inicial' };
  const bola = pt(ini.ball || ini.bola) || { x: focal.x, y: focal.y, vx: 0, vy: 0 };
  const opcoes = {};
  for (const lado of ['A', 'B']) {
    const o = (item.options || []).find(x => x?.id === lado);
    const alvo = pt(o?.target || o?.alvo);
    if (!o || !alvo) return { ok: false, motivo: 'opção ' + lado + ' sem alvo guardado' };
    opcoes[lado] = { label: o.label || lado, kind: String(o.kind || '').toLowerCase(),
      alvo };
  }
  if (Math.hypot(opcoes.A.alvo.x - opcoes.B.alvo.x,
      opcoes.A.alvo.y - opcoes.B.alvo.y) < 20 &&
      opcoes.A.kind === opcoes.B.kind)
    return { ok: false, motivo: 'ramos A/B praticamente iguais, teste não separa nada' };
  // Lado que o time do focal ataca: oposto ao GK do proprio time.
  const gkProprio = jogadores.find(p => p.team === focal.team && p.role === 'GK');
  const ataque = gkProprio && Math.abs(gkProprio.x) > 100
    ? (gkProprio.x < 0 ? 1 : -1)
    : (opcoes.A.alvo.x + opcoes.B.alvo.x >= 0 ? 1 : -1);
  return { ok: true, cena: { jogadores, bola, focalId: focal.id,
    focalTeam: focal.team, opcoes, ataque,
    itemId: item.itemId || null, category: item.category || null } };
}

const hashSeed = s => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const rngDe = seed => {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296; };
};

function correrPra(p, alvo, fator = 1) {
  const dx = alvo.x - p.x, dy = alvo.y - p.y, d = Math.hypot(dx, dy);
  const maxV = FIS.jogadorAcc / (1 - FIS.jogadorDamping) * fator;
  const quer = Math.min(maxV, Math.sqrt(Math.max(0, 2 * FIS.jogadorAcc * d)));
  const wx = d > 1 ? dx / d * quer : 0, wy = d > 1 ? dy / d * quer : 0;
  let ax = wx - p.vx, ay = wy - p.vy;
  const mud = Math.hypot(ax, ay), teto = FIS.jogadorAcc * fator;
  if (mud > teto) { ax *= teto / mud; ay *= teto / mud; }
  p.vx = (p.vx + ax) * FIS.jogadorDamping;
  p.vy = (p.vy + ay) * FIS.jogadorDamping;
  p.x = Math.max(-605, Math.min(605, p.x + p.vx));
  p.y = Math.max(-255, Math.min(255, p.y + p.vy));
}

// Um ramo, uma repeticao: focal executa a opcao; companheiros apoiam/
// cobrem; adversario mais perto pressiona a bola, GK adversario fecha
// o gol, o outro cobre entre bola e gol. Jitter deterministico por
// repeticao (tempo de reacao, angulo do chute, velocidade da pressao)
// pra medir distribuicao, nao um lance congelado.
function simularRamo(cena, lado, rep, ticks) {
  const rng = rngDe(hashSeed(String(cena.itemId) + '|' + lado + '|' + rep));
  const jogadores = cena.jogadores.map(p => ({ ...p }));
  const bola = { ...cena.bola };
  const focal = jogadores.find(p => String(p.id) === String(cena.focalId));
  const opcao = cena.opcoes[lado];
  const chuta = CHUTA.has(opcao.kind);
  const atrasoFocal = Math.floor(rng() * 7);
  const atrasoPressao = Math.floor(rng() * 11);
  const fatorPressao = 0.9 + rng() * 0.12;
  const erroAngulo = (rng() - 0.5) * 0.12;
  let chutou = false, ultimoToque = null, toquesFocal = 0, toquesAdv = 0;
  const adv = jogadores.filter(p => p.team !== cena.focalTeam);
  const comp = jogadores.filter(p => p.team === cena.focalTeam && p !== focal);
  for (let t = 0; t < ticks; t++) {
    // Focal: chuta pro alvo quando encosta (opcao de chute/passe) ou
    // corre pro alvo conduzindo (opcao de movimento).
    if (t >= atrasoFocal) {
      const dBola = Math.hypot(bola.x - focal.x, bola.y - focal.y);
      if (chuta && !chutou && dBola <= FIS.contato + 14) {
        const ang = Math.atan2(opcao.alvo.y - bola.y, opcao.alvo.x - bola.x) + erroAngulo;
        bola.vx = Math.cos(ang) * FIS.kickImpulse;
        bola.vy = Math.sin(ang) * FIS.kickImpulse;
        chutou = true; ultimoToque = cena.focalTeam; toquesFocal++;
      } else if (chuta && !chutou) correrPra(focal, bola);
      else correrPra(focal, opcao.alvo);
    }
    // Companheiro mais perto da bola (fora GK) vai nela receber/cobrir;
    // o outro da apoio atras da jogada. Sem isso passe pra tras sempre
    // "perdia" porque ninguem do time ia na bola.
    const compNaBola = comp.filter(p => p.role !== 'GK')
      .sort((a, b) => Math.hypot(a.x - bola.x, a.y - bola.y) -
        Math.hypot(b.x - bola.x, b.y - bola.y))[0];
    for (const p of comp) {
      if (p.role === 'GK')
        correrPra(p, { x: -cena.ataque * 520, y: Math.max(-70, Math.min(70, bola.y * 0.6)) }, 0.9);
      else if (p === compNaBola && chutou) correrPra(p, bola, 0.88);
      else correrPra(p, { x: (bola.x - cena.ataque * 180) / 1.4,
        y: p.y * 0.7 + bola.y * 0.3 }, 0.82);
    }
    const pressionador = [...adv].sort((a, b) =>
      Math.hypot(a.x - bola.x, a.y - bola.y) - Math.hypot(b.x - bola.x, b.y - bola.y))[0];
    for (const p of adv) {
      if (p.role === 'GK')
        correrPra(p, { x: cena.ataque * 520,
          y: Math.max(-75, Math.min(75, bola.y * 0.75)) }, 0.95);
      else if (p === pressionador && t >= atrasoPressao)
        correrPra(p, bola, fatorPressao);
      else correrPra(p, { x: (bola.x + cena.ataque * CAMPO.hx) / 2,
        y: bola.y * 0.55 }, 0.85);
    }
    // Bola: anda, amortece, parede/trave, gol.
    bola.x += bola.vx; bola.y += bola.vy;
    bola.vx *= FIS.bolaDamping; bola.vy *= FIS.bolaDamping;
    if (Math.abs(bola.y) > CAMPO.hy - 6.25) {
      bola.y = Math.sign(bola.y) * (CAMPO.hy - 6.25);
      bola.vy = -bola.vy * FIS.bolaBCoef;
    }
    if (Math.abs(bola.x) > CAMPO.hx - 6.25 && Math.abs(bola.y) >= CAMPO.golHy) {
      bola.x = Math.sign(bola.x) * (CAMPO.hx - 6.25);
      bola.vx = -bola.vx * FIS.bolaBCoef;
    }
    for (const poste of [{ x: -CAMPO.hx, y: CAMPO.golHy }, { x: -CAMPO.hx, y: -CAMPO.golHy },
        { x: CAMPO.hx, y: CAMPO.golHy }, { x: CAMPO.hx, y: -CAMPO.golHy }]) {
      const dx = bola.x - poste.x, dy = bola.y - poste.y, d = Math.hypot(dx, dy);
      if (d > 0 && d < 11.25) {
        bola.x = poste.x + dx / d * 11.25; bola.y = poste.y + dy / d * 11.25;
        const vn = (bola.vx * dx + bola.vy * dy) / d;
        if (vn < 0) { bola.vx -= 1.2 * vn * dx / d; bola.vy -= 1.2 * vn * dy / d; }
      }
    }
    if (Math.abs(bola.x) >= CAMPO.golX && Math.abs(bola.y) < CAMPO.golHy)
      return Math.sign(bola.x) === cena.ataque ? 'gol' : 'golContra';
    // Contato jogador-bola: empurra, transfere velocidade, registra posse.
    for (const p of jogadores) {
      const dx = bola.x - p.x, dy = bola.y - p.y, d = Math.hypot(dx, dy);
      if (d === 0 || d >= FIS.contato) continue;
      bola.x = p.x + dx / d * FIS.contato;
      bola.y = p.y + dy / d * FIS.contato;
      const vn = (bola.vx - p.vx) * dx / d + (bola.vy - p.vy) * dy / d;
      if (vn < 0) {
        bola.vx -= 1.4 * vn * dx / d; bola.vy -= 1.4 * vn * dy / d;
        bola.vx += p.vx * 0.35; bola.vy += p.vy * 0.35;
      }
      if (ultimoToque !== p.team) {
        ultimoToque = p.team;
        if (p.team === cena.focalTeam) toquesFocal++; else toquesAdv++;
      }
    }
  }
  // Sem gol: posse de quem tocou por ultimo e ta mais perto da bola;
  // ultimo toque adversario = perda; sem toque = disputa.
  const maisPerto = [...jogadores].sort((a, b) =>
    Math.hypot(a.x - bola.x, a.y - bola.y) - Math.hypot(b.x - bola.x, b.y - bola.y))[0];
  if (ultimoToque === cena.focalTeam && maisPerto.team === cena.focalTeam)
    return 'posse';
  if (ultimoToque && ultimoToque !== cena.focalTeam) return 'perda';
  return maisPerto.team === cena.focalTeam ? 'posse' : 'perda';
}

export function simularTeste04(item, { repeticoes = 40, ticks = 300 } = {}) {
  const { ok, cena, motivo } = cenaTeste04(item);
  if (!ok) return { ok: false, motivo, repeticoes: 0, ramos: null };
  const reps = Math.max(10, Math.min(100, Math.round(repeticoes) || 40));
  const ramos = {};
  for (const lado of ['A', 'B']) {
    const cont = { gol: 0, golContra: 0, posse: 0, perda: 0 };
    for (let r = 0; r < reps; r++) cont[simularRamo(cena, lado, r, ticks)]++;
    ramos[lado] = { label: cena.opcoes[lado].label, kind: cena.opcoes[lado].kind,
      ...cont,
      pct: Object.fromEntries(Object.entries(cont)
        .map(([k, v]) => [k, Math.round(v / reps * 100)])) };
  }
  // Leitura: gol pesa mais, depois posse; gol contra derruba.
  const nota = r => r.pct.gol * 2 + r.pct.posse - r.pct.golContra * 2 - r.pct.perda * 0.5;
  const diff = nota(ramos.A) - nota(ramos.B);
  return { ok: true, repeticoes: reps, ticks, ramos,
    vencedor: Math.abs(diff) < 8 ? 'empate' : diff > 0 ? 'A' : 'B',
    metodo: 'simulação simples das 04:00: cena clonada, física de bola/parede/trave Bazinga x3, focal executa o alvo, adversário simples pressiona/cobre; sem azul inteligente do jogo' };
}

const rotuloRamo = (lado, r) => lado + ' (' + String(r.label || lado).slice(0, 60) + ')';
// Texto do resultado pro inbox do PROPRIO avaliador: numeros dos dois
// ramos, quem ganhou na simulacao simples, se sustenta o lado dele e
// o limite do teste. Sem dado, declara que nao rodou (nunca inventa).
export function textoResultadoTeste04(resultado, { nome = '', choice = null,
  thorChoice = null } = {}) {
  if (!resultado?.ok)
    return 'O teste das 04:00 desse lance não rodou: ' +
      (resultado?.motivo || 'cena incompleta') +
      '. Não vou fingir resultado — ele fica só na reflexão.';
  const { ramos, repeticoes, vencedor } = resultado;
  const linha = lado => rotuloRamo(lado, ramos[lado]) + ': gol ' +
    ramos[lado].gol + '/' + repeticoes + ', posse mantida ' + ramos[lado].posse +
    ', perda ' + ramos[lado].perda +
    (ramos[lado].golContra ? ', gol contra ' + ramos[lado].golContra : '');
  const partes = [(nome && !/^avaliador-\d+$/.test(nome) ? nome + ', ' : '') +
    'rodei o teste que prometi desse lance na absorção das 04:00: clonei a cena guardada e rodei os dois ramos ' +
    repeticoes + ' vezes cada um na minha simulação simples de física (bola/parede/trave, adversário simples pressionando e cobrindo — não é o azul inteligente do jogo).',
    linha('A') + ' · ' + linha('B') + '.'];
  if (vencedor === 'empate')
    partes.push('Na simulação simples empatou: nenhum ramo separou o bastante pra eu mudar de ideia só com isso.');
  else {
    partes.push('Nessa simulação simples quem se saiu melhor foi o ramo ' + vencedor + '.');
    if (choice && ['A', 'B'].includes(choice))
      partes.push(choice === vencedor
        ? 'Isso sustenta teu lado (' + choice + ') mais que o meu — levo tua leitura mais a sério nesse tipo de lance.'
        : 'Isso sustenta meu lado (' + (thorChoice || vencedor) + ') mais que o teu (' + choice + '), mas com azul simples eu não trato como prova: se tu viste outra coisa no lance real, corrige aí.');
    else if (thorChoice)
      partes.push(thorChoice === vencedor
        ? 'Sustenta a escolha que eu tinha feito (' + thorChoice + '), sem virar certeza.'
        : 'Vai contra a escolha que eu tinha feito (' + thorChoice + '): ponto pra rever minha leitura nesse tipo de lance.');
  }
  partes.push('Amostra pequena e adversário simples: mede direção, não decide verdade.');
  return partes.join(' ');
}

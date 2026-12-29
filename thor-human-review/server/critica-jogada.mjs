// Crítica própria do THOR a uma jogada salva pelo jojos (29/12/2026).
// Ele refuta o LANCE desenhado, não a resposta nas caixinhas: lê resumo
// das ordens + frames da cena (pressão do azul, espaço, movimentação,
// desfecho) e a alternativa guardada dele. Regra local, sem LLM e sem
// inventar cena: número citado sai dos frames; sem frame, declara.
const NM = ['GK', 'VL', 'PV'];
const AZUL = ['GK azul', 'VL azul', 'PV azul'];
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const r0 = n => Math.round(n);

function metricas(passo) {
  const frames = Array.isArray(passo?.frames) ? passo.frames : [];
  if (!frames.length) return null;
  const ini = frames[0], fim = frames.at(-1);
  const azulPerto = f => f.d.map((p, i) => ({ i, d: dist(p, f.b) }))
    .sort((x, y) => x.d - y.d)[0];
  const pertoIni = azulPerto(ini), pertoFim = azulPerto(fim);
  const pertoMin = frames.map(azulPerto).sort((x, y) => x.d - y.d)[0];
  const desloc = (f0, f1, lado) => f0[lado].map((p, i) =>
    dist(p, f1[lado][i]));
  const verm = desloc(ini, fim, 'a'), azul = desloc(ini, fim, 'd');
  let saltoAzul = 0;
  for (let k = 1; k < frames.length; k++)
    for (let i = 0; i < 3; i++)
      saltoAzul = Math.max(saltoAzul,
        dist(frames[k - 1].d[i], frames[k].d[i]));
  return { ini, fim, pertoIni, pertoFim, pertoMin, verm, azul,
    saltoAzul, dxBola: fim.b[0] - ini.b[0],
    distBola: dist(ini.b, fim.b) };
}

// Devolve { postura: 'refuta'|'duvida'|'compra', texto } por lance
// completo. alternativa = resumo da solução guardada do THOR p/ lance.
export function criticaThorLance(jogada, passo) {
  const resumo = passo?.resumo || ('lance ' + (passo?.passo || '?'));
  const m = metricas(passo);
  const alt = jogada?.alternativaThor?.lances
    ?.find(l => l.passo === passo?.passo)?.resumo || '';
  const criticas = [], elogios = [];
  let duvida = false;
  const passeGK = /(VL|PV) passa → GK/.test(resumo);
  const passe = /passa/.test(resumo);
  const chute = /chuta/.test(resumo);
  const corre = /corre/.test(resumo);

  if (!m) {
    duvida = true;
    criticas.push('não entendi esse lance: ele veio sem frames da ' +
      'cena, então não vou fingir leitura — me mostra o passo a passo');
  } else {
    if (passeGK) {
      if (m.pertoIni.d > 70 && m.dxBola < -40)
        criticas.push('o passe pro GK não faz sentido ao meu ver: ' +
          'o azul mais perto tava a ' + r0(m.pertoIni.d) + ' da bola, ' +
          'sem pressão que obrigasse, e a bola recuou ' +
          r0(-m.dxBola) + ' no campo — tu entregaste campo e tempo ' +
          'de graça; eu manteria a posse no VL/PV e só recuaria com ' +
          'o azul colado');
      else if (m.pertoIni.d <= 70)
        elogios.push('o recuo pro GK eu compro: o ' +
          AZUL[m.pertoIni.i] + ' tava a ' + r0(m.pertoIni.d) +
          ' da bola, pressão de verdade, recuar era sair do sufoco');
      else {
        duvida = true;
        criticas.push('não entendi o passe pro GK aqui: não vejo ' +
          'pressão clara nos frames nem ganho de campo no recuo');
      }
    } else if (passe && m.pertoFim.d < 42 && passo.fim !== 'gol')
      criticas.push('refuto esse passe: ele termina com o ' +
        AZUL[m.pertoFim.i] + ' a ' + r0(m.pertoFim.d) + ' da bola, ' +
        'linha fechada — quem recebe já nasce marcado; eu tocaria ' +
        'pra quem tá fora da linha do azul ou seguraria um tempo');
    else if (passe && m.pertoFim.d > 90)
      elogios.push('o passe eu compro: termina com o azul mais ' +
        'perto a ' + r0(m.pertoFim.d) + ' da bola, recebedor com ' +
        'espaço de verdade pra decidir');

    if (chute && passo.fim !== 'gol')
      criticas.push('refuto o tempo desse chute: ele não vira gol e ' +
        'o ' + AZUL[m.pertoMin.i] + ' chegou a ' + r0(m.pertoMin.d) +
        ' da bola no lance — pra mim era passe ou um domínio a mais ' +
        'antes de apertar o x, não chute nessa janela');
    if (chute && passo.fim === 'gol' && m.pertoFim.d > 110)
      criticas.push('gol saiu, mas não compro como prova: no fim o ' +
        'azul mais perto tava a ' + r0(m.pertoFim.d) + ' da bola, ' +
        'longe demais — contra azul que fecha o ângulo esse chute ' +
        'não entra igual');

    const semBola = Math.max(...m.verm);
    if (semBola < 28 && (passe || chute)) {
      duvida = true;
      criticas.push('não entendi a movimentação desse lance: ' +
        'ninguém do vermelho se deslocou mais que ' + r0(semBola) +
        ' — sem corrida abrindo linha, a jogada depende só de quem ' +
        'tá com a bola e o azul lê fácil');
    } else if (corre && semBola > 90)
      elogios.push('a movimentação sem bola eu compro: teve corrida ' +
        'de ' + r0(semBola) + ' abrindo opção, é isso que desmonta ' +
        'a marcação');

    const azulParado = Math.max(...m.azul) < 8 && m.distBola > 150;
    if (m.saltoAzul > 75)
      criticas.push('a movimentação do azul não faz sentido aqui: ' +
        'ele salta ' + r0(m.saltoAzul) + ' entre amostras, irreal — ' +
        'esse lance não prova que a jogada funciona contra defesa ' +
        'de verdade');
    else if (azulParado)
      criticas.push('o azul ficou praticamente parado enquanto a ' +
        'bola andou ' + r0(m.distBola) + ': azul irreal, não trato ' +
        'esse lance como prova de nada');

    if (passo.fim === 'perdeu' && !criticas.length)
      criticas.push('o desfecho cobra a ideia: a jogada perdeu a ' +
        'bola nesse lance, então, do jeito que foi desenhada, eu ' +
        'não compro — mudaria o tempo da ação antes do azul chegar');
  }

  if (alt && alt.replace(/\s+/g, ' ').trim().toLowerCase() !==
      resumo.replace(/\s+/g, ' ').trim().toLowerCase())
    criticas.push('na minha alternativa pra esse lance eu iria de: ' +
      alt + ' — compara com a tua e me refuta se eu tiver errado');

  const postura = criticas.some(c => /^(refuto|o passe pro GK não|a movimentação do azul|o azul ficou|gol saiu)/.test(c))
    ? 'refuta' : duvida || criticas.length ? 'duvida' : 'compra';
  const abertura = postura === 'refuta'
    ? 'Refuto esse lance, jojos — não a tua explicação, a jogada ' +
      'desenhada mesmo.'
    : postura === 'duvida'
      ? 'Nesse lance eu fico com pulga atrás da orelha, jojos.'
      : 'Esse lance eu compro, jojos — e digo por quê.';
  const partes = [abertura, ...criticas, ...elogios];
  if (!criticas.length && !elogios.length)
    partes.push('li o lance inteiro (' + resumo + ') e não achei ' +
      'erro claro na cena; se tu viste algo que eu não vi, me corrige');
  return { postura, texto: partes.map(t => /[.!?…]$/.test(t) ? t : t + '.').join(' ') };
}
export { NM as _NM };

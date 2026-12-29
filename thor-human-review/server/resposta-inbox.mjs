// Resposta do THOR no inbox — bifurcacao e avaliacao humana.
// Modulo PURO (sem import): testavel sem VPS/store. So usa dado real
// passado pelo core (explicacao/stats do item, escolha/nota/comentario
// do PROPRIO avaliador, leitura registrada do THOR). Sem dado, declara
// sem dados — nunca inventa mecanismo, stat ou opiniao. Kun isolado:
// texto nasce so do recibo dele; nada de outro avaliador entra aqui.

const limpo = t => String(t || '').replace(/\s+/g, ' ').trim();
const corta = (t, n) => { const s = limpo(t); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const capitaliza = t => { const s = limpo(t);
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };
const quemTxt = nome => {
  const n = limpo(nome);
  return n && !/^avaliador-\d+$/.test(n) ? n + ', ' : '';
};

// Anexo PROVADO (jojos 29/12): resposta com anexo diz que viu e O QUE
// leu, so com dado guardado do trecho (tempo, amostras, bola inicio/
// fim, quem tava perto no fim). Print sem posicao = declara sem
// posicao, nunca inventa onde cada um tava. Aceita o anexo inteiro
// (frames/posicoes) e o resumo leve guardado no recibo depois que o
// pesado apaga na reflexao (resumo/bolaInicio/bolaFim/amostras).
const fmtSeg = v => Number(v).toFixed(1).replace('.', ',');
const fmtPt = q => q && Number.isFinite(Number(q.x)) && Number.isFinite(Number(q.y))
  ? '(' + Math.round(Number(q.x)) + ',' + Math.round(Number(q.y)) + ')' : null;
const nomeJogadorAnexo = q => {
  const papel = String(q?.role || '').toUpperCase();
  const cor = q?.team === 'blue' ? ' azul' : q?.team === 'red' ? ' vermelho' : '';
  return papel ? papel + cor : null;
};
export function provaAnexoInbox(momentos) {
  const lista = (Array.isArray(momentos) ? momentos : [])
    .filter(m => m && typeof m === 'object');
  if (!lista.length) return '';
  const frases = lista.slice(0, 2).map((m, i) => {
    const frames = Array.isArray(m.frames) ? m.frames.filter(f => f?.posicoes) : [];
    const amostras = frames.length || Number(m.amostras) || 0;
    const bolaIni = frames[0]?.posicoes?.bola || m.bolaInicio || m.posicoes?.bola || null;
    const bolaFim = frames.at(-1)?.posicoes?.bola || m.bolaFim || null;
    const jogadoresFim = frames.at(-1)?.posicoes?.jogadores ||
      m.posicoes?.jogadores || [];
    const tempo = m.inicio != null && m.fim != null
      ? 'trecho de ' + fmtSeg(m.inicio) + '–' + fmtSeg(m.fim) + 's'
      : m.segundo != null ? 'momento em ' + fmtSeg(m.segundo) + 's'
      : 'trecho sem tempo guardado';
    const partes = ['Vi teu anexo ' + (i + 1) + ' (' + tempo +
      (amostras ? ', ' + amostras + ' amostra' + (amostras === 1 ? '' : 's') +
        ' de posição' : '') + ')'];
    if (bolaIni && bolaFim && fmtPt(bolaIni) !== fmtPt(bolaFim)) {
      const dist = Math.round(Math.hypot(Number(bolaFim.x) - Number(bolaIni.x),
        Number(bolaFim.y) - Number(bolaIni.y)));
      partes.push('a bola saiu de ' + fmtPt(bolaIni) + ' e terminou em ' +
        fmtPt(bolaFim) + ' (' + dist + ' de distância no campo)');
    } else if (bolaIni) partes.push('a bola tava em ' + fmtPt(bolaIni));
    const perto = jogadoresFim
      .filter(q => nomeJogadorAnexo(q) && fmtPt(q) && bolaFim)
      .map(q => ({ nome: nomeJogadorAnexo(q), pos: fmtPt(q),
        d: Math.hypot(Number(q.x) - Number(bolaFim.x),
          Number(q.y) - Number(bolaFim.y)) }))
      .sort((a, b) => a.d - b.d).slice(0, 2);
    if (perto.length)
      partes.push('no fim quem tava mais perto da bola era ' +
        perto.map(q => q.nome + ' em ' + q.pos).join(' e '));
    else if (jogadoresFim.length)
      partes.push('guardei a posição de ' + jogadoresFim.length +
        ' jogador(es) no trecho');
    if (!bolaIni && !jogadoresFim.length && !amostras)
      partes.push(m.print
        ? 'vi o print, mas sem posições guardadas eu não vou inventar onde cada um tava'
        : 'sem posições guardadas nesse anexo, então não vou inventar o que não li');
    return partes[0] + (partes.length > 1 ? ': ' + partes.slice(1).join('; ') : '') + '.';
  });
  return frases.join(' ');
}

// Auditoria KO das promessas (jojos 29/12): "vou testar as 04:00" so
// sai se o teste esta AGENDADO de verdade (cena clonavel guardada e
// simulacao rodada na absorcao com resultado no inbox). Sem agendar,
// a frase vira reflexao/releitura — que e o que a absorcao faz mesmo.
const REFLEXAO_SEM_TESTE = 'Isso entra na reflexão das 04:00 pra eu ' +
  'reler esse lance com teu sinal do lado, sem prometer teste de ' +
  'física: não tenho os dois ramos dessa cena guardados pra rodar.';
// Sem teste agendado, mantem o TEMA da frase mas troca a promessa de
// testar por releitura na reflexao (que a absorcao faz de verdade).
const testeOuReflexao = (teste, agendado) => {
  if (!teste) return REFLEXAO_SEM_TESTE;
  if (agendado) return teste;
  const relido = String(teste)
    .replace(/^Na absorção das 04:00 vou testar\s+/i,
      'Na reflexão das 04:00 vou reler esse lance pensando em ')
    .replace(/^Na absorção das 04:00 vou (separar|marcar)\s+/i,
      'Na reflexão das 04:00 vou reler esse lance $1ndo ');
  return relido !== teste ? relido : REFLEXAO_SEM_TESTE;
};

// Stats reais da simulacao guardada (outcomeCounts/eventStats por ramo).
// So diferenca que importa (>=5pp), em linguagem de jogo, com n.
const ROTULO_DESFECHO = {
  goal: 'saiu gol', gol_do_time_com_a_bola: 'saiu gol',
  gol_contra: 'tomou gol', possession: 'manteve a posse',
  posse_mantida: 'manteve a posse até o fim',
  posse_controlada_adversario: 'adversário ficou com a posse',
  chute_sem_gol: 'finalizou e a defesa ficou com a bola',
  counterattackCount: 'gerou contra-ataque',
  recoveredPossessionCount: 'recuperou a posse',
  finalFocalPossessionCount: 'terminou com a posse',
};
export function statsReaisBifurcacao(branchStats, preferida) {
  const A = branchStats?.A, B = branchStats?.B;
  if (!A || !B || !['A', 'B'].includes(preferida)) return '';
  const outra = preferida === 'A' ? 'B' : 'A';
  const reps = Number(branchStats.repetitions) ||
    Math.max(...['A', 'B'].map(l => Object.values(
      branchStats[l]?.outcomeCounts || {}).reduce((a, v) => a + (Number(v) || 0), 0)), 0);
  if (!reps) return '';
  const pct = (lado, fonte, k) => {
    const v = branchStats[lado]?.[fonte]?.[k];
    return Number.isFinite(Number(v)) && v != null
      ? Math.round(Number(v) / reps * 100) : null;
  };
  const fatos = [];
  for (const fonte of ['outcomeCounts', 'eventStats']) {
    const chaves = new Set([...Object.keys(branchStats.A?.[fonte] || {}),
      ...Object.keys(branchStats.B?.[fonte] || {})]);
    for (const k of chaves) {
      if (!ROTULO_DESFECHO[k]) continue;
      const p = pct(preferida, fonte, k), o = pct(outra, fonte, k);
      if (p == null || o == null || Math.abs(p - o) < 5) continue;
      if (fatos.some(f => f.rotulo === ROTULO_DESFECHO[k])) continue;
      fatos.push({ rotulo: ROTULO_DESFECHO[k], diff: Math.abs(p - o),
        texto: ROTULO_DESFECHO[k] + ' em ' + p + '% em ' + preferida +
          ' contra ' + o + '% em ' + outra });
    }
  }
  const top = fatos.sort((a, b) => b.diff - a.diff).slice(0, 3);
  return top.length
    ? 'Nos meus números (' + reps + ' repetições guardadas): ' +
      top.map(f => f.texto).join(', ') + '.'
    : '';
}

const TESTE_CATEGORIA = {
  defensiva: 'separar sair na bola de proteger o gol quando o perigo vem pelo meio',
  sem_bola: 'separar opção de passe livre de opção marcada antes de julgar o sem-bola',
  com_bola: 'separar saída que quebra a linha de saída que só empurra o problema pra frente',
};

// Bifurcacao: explica escolha dele (mecanismo+stats), escolha do
// avaliador, tema do comentario, concorda%, aprendizado/teste 04:00.
export function respostaBifurcacaoInbox(d = {}) {
  const choice = ['A', 'B', 'nenhuma'].includes(d.choice) ? d.choice : null;
  const thor = ['A', 'B'].includes(d.thorChoice) ? d.thorChoice : null;
  if (!choice && !thor) return '';
  const lance = d.lance || {};
  const opcoes = lance.opcoes || {};
  const rotuloOpcao = l => opcoes[l]?.label
    ? l + ' (' + corta(opcoes[l].label, 70) + ')' : l;
  const cat = { com_bola: 'com a bola', sem_bola: 'sem bola',
    defensiva: 'defensivo' }[lance.category] || null;
  const focal = limpo(lance.focalLabel);
  const partes = [];

  // Abertura: lance concreto + os dois lados, sem molde.
  const contexto = 'nesse lance' + (cat ? ' ' + cat : '') +
    (focal ? ' do ' + focal : '');
  if (thor && choice === 'nenhuma')
    partes.push(quemTxt(d.nome) + contexto + ' eu fui de ' +
      rotuloOpcao(thor) + ' e tu marcaste que não dava pra escolher.');
  else if (thor && choice)
    partes.push(quemTxt(d.nome) + contexto + ' eu fui de ' +
      rotuloOpcao(thor) + ' e tu foste de ' + rotuloOpcao(choice) +
      (choice === thor ? ' — mesmo lado.' : ' — lados opostos.'));
  else if (thor)
    partes.push(quemTxt(d.nome) + contexto + ' eu fui de ' +
      rotuloOpcao(thor) + '.');
  else
    partes.push(quemTxt(d.nome) + contexto + ' tu foste de ' +
      rotuloOpcao(choice) + ' e eu não tenho minha escolha guardada ' +
      'desse lance — sem dados, não vou inventar uma agora.');

  // Por que ele escolheu: explicacao real do item (mecanismo), sem a
  // frase final repetida; conviccao so se guardada.
  const explicacao = corta(String(lance.explicacao || '')
    .replace(/\s*Por isso [AB] foi a melhor opção\.?\s*$/i, ''), 520);
  if (thor && explicacao)
    partes.push('Por que eu fui de ' + thor + ': ' +
      explicacao.charAt(0).toLowerCase() + explicacao.slice(1) +
      (/[.!?]$/.test(explicacao) ? '' : '.'));
  else if (thor && Number.isFinite(Number(lance.conviccaoPct)))
    partes.push('Minha convicção guardada em ' + thor + ' era ' +
      Math.round(Number(lance.conviccaoPct)) + '% — perto do meio, ' +
      'então trato como dúvida minha, não certeza.');
  const stats = statsReaisBifurcacao(lance.branchStats, thor);
  if (stats) partes.push(stats);

  // Sinal do avaliador: objetivo, as-duas-erro, confianca, jogadores.
  const sinais = [];
  if (d.bothHaveError) sinais.push('tu marcaste que as duas têm erro');
  if (d.objectiveLabel) sinais.push('teu objetivo era ' + d.objectiveLabel);
  if (d.confidenceLabel) sinais.push('confiança: ' + d.confidenceLabel);
  const jogadores = (Array.isArray(d.playerRatings) ? d.playerRatings : [])
    .filter(p => p && (p.stars || p.comment || p.mainError));
  if (jogadores.length)
    sinais.push('nos jogadores tu marcaste ' + jogadores.slice(0, 6)
      .map(p => (p.label || p.playerKey) +
        (p.stars ? ' ' + p.stars + '/5' : '') +
        (p.mainError ? ' (erro: ' + p.mainError + ')' : '')).join(', '));
  if (sinais.length)
    partes.push('Do teu lado: ' + sinais.join('; ') + '.');

  // Comentario: tema detectado (mecanismo+teste) ou citacao curta com
  // pergunta concreta da categoria. Sem comentario, nao finge que leu.
  const comentario = limpo(d.comentario);
  if (d.tema?.entendimento) partes.push(capitaliza(d.tema.entendimento));
  else if (comentario)
    partes.push('Teu comentário — “' + corta(comentario, 200) +
      '” — mexe justamente no ponto que separa ' +
      (thor ? rotuloOpcao(thor) : 'minha leitura') + ' de ' +
      (thor ? rotuloOpcao(thor === 'A' ? 'B' : 'A') : 'outra leitura') +
      ': ' + (TESTE_CATEGORIA[lance.category] ||
        'separar posição, tempo da decisão e execução') + '.');

  // Concorda%: concordancia dele, derivada do sinal real.
  let concorda = null, porque = '';
  if (thor && choice && choice !== 'nenhuma') {
    if (choice === thor && !d.bothHaveError) { concorda = 85; porque = 'mesmo lado, sem ressalva tua'; }
    else if (choice === thor) { concorda = 65; porque = 'mesmo lado, mas tu viste erro nas duas'; }
    else if (d.bothHaveError || d.objectiveLabel) { concorda = 50; porque = 'lado oposto, mas tua condição muda a leitura'; }
    else { concorda = 35; porque = 'lado oposto e eu ainda defendo meu mecanismo'; }
    if (d.confidenceLabel === 'Tô certo' && choice !== thor) concorda = 30;
    if (d.confidenceLabel === 'Não sei mesmo') concorda = Math.round((concorda + 50) / 2);
  } else if (choice === 'nenhuma') {
    concorda = 50;
    porque = 'tu não escolheste lado e minha convicção não fecha essa sozinha';
  }
  if (concorda != null)
    partes.push('Hoje eu concordo ' + concorda + '% contigo (' + porque +
      ') — concordância minha, não probabilidade de verdade.');

  const provaAnexo = provaAnexoInbox(d.momentos);
  if (provaAnexo) partes.push(provaAnexo);

  // Aprendizado/teste das 04:00: tema especifico ou categoria+opcoes.
  // Promessa de teste SO com teste agendado (cena clonavel); senao KO.
  if (d.tema?.teste) partes.push(testeOuReflexao(d.tema.teste,
    d.teste04Agendado === true));
  else if (thor && d.teste04Agendado === true)
    partes.push('O que eu levo daqui: na absorção das 04:00 vou testar ' +
      rotuloOpcao(thor) + ' contra ' + rotuloOpcao(thor === 'A' ? 'B' : 'A') +
      ' de novo, ' + (TESTE_CATEGORIA[lance.category] ||
        'separando posição, tempo e execução') +
      (choice && choice !== 'nenhuma' && choice !== thor
        ? ', com teu lado como hipótese rival — se ele ganhar nas repetições, mudo de ideia e te conto no inbox'
        : ', e te conto no inbox o resultado') + '.');
  else partes.push(REFLEXAO_SEM_TESTE);
  if (d.fechamento) partes.push(d.fechamento);
  return partes.join(' ');
}

const ASPECTO_LABEL = { passes: 'passes', finalizacao: 'finalização',
  posicionamento: 'posicionamento', movimentacao: 'movimentação',
  tatica: 'tática', cobertura: 'cobertura', oportunidades: 'oportunidades',
  decisao: 'decisão', resultado: 'resultado' };
const RATING_THOR = { boa: 'jogada boa', mais_ou_menos: 'jogada mais ou menos',
  ruim: 'jogada ruim' };

// Avaliacao humana: nota do lance, GK/VL/PV, leitura registrada do
// THOR (so depois do voto — inbox nunca e spoiler), concorda%,
// aprendizado/teste. Sem comentario nao finge que leu comentario.
export function respostaAvaliacaoInbox(d = {}) {
  const stars = Number.isInteger(d.stars) && d.stars >= 1 && d.stars <= 5
    ? d.stars : null;
  const jogadores = (Array.isArray(d.playerRatings) ? d.playerRatings : [])
    .filter(p => p && (p.stars || p.naoSeiAvaliar || limpo(p.comment)));
  const comentario = limpo(d.comentario);
  if (!stars && !jogadores.length && !comentario) return '';
  const partes = [];
  const thor = d.thor || {};
  const thorConhecido = thor.status === 'known' && RATING_THOR[thor.rating];

  partes.push(quemTxt(d.nome) + 'nesse lance tu deste ' +
    (stars ? stars + '/5' + (d.scaleLabel ? ' (' + d.scaleLabel + ')' : '')
      : 'tua avaliação') + '.' +
    (thorConhecido
      ? ' Minha leitura guardada, que só aparece depois do teu voto, era ' +
        RATING_THOR[thor.rating] +
        (limpo(thor.reason || thor.summary)
          ? ': ' + corta(thor.reason || thor.summary, 300) +
            (/[.!?]$/.test(limpo(thor.reason || thor.summary)) ? '' : '.')
          : '.')
      : ' Eu não tinha opinião registrada desse lance antes do teu voto — sem dados, então tua nota é o primeiro sinal de verdade aqui.'));

  if (jogadores.length) {
    const comNota = jogadores.filter(p => p.stars);
    partes.push('Nos jogadores: ' + jogadores.slice(0, 6).map(p =>
      (p.label || p.playerKey) + (p.stars ? ' ' + p.stars + '/5' : '') +
      (p.naoSeiAvaliar ? ' (não sei avaliar)' : '') +
      (limpo(p.comment) ? ' — “' + corta(p.comment, 90) + '”' : '')
    ).join('; ') + '.');
    if (comNota.length >= 2) {
      const pior = [...comNota].sort((a, b) => a.stars - b.stars)[0];
      const melhor = [...comNota].sort((a, b) => b.stars - a.stars)[0];
      if (melhor.stars - pior.stars >= 2)
        partes.push('O contraste que eu guardo é ' +
          (melhor.label || melhor.playerKey) + ' ' + melhor.stars +
          '/5 contra ' + (pior.label || pior.playerKey) + ' ' +
          pior.stars + '/5: a jogada não foi boa ou ruim por igual pra todo mundo.');
    }
  }
  const aspectos = Object.entries(d.aspects || {})
    .filter(([, v]) => ['boa', 'mais_ou_menos', 'ruim'].includes(v));
  if (aspectos.length)
    partes.push('Nos aspectos tu marcaste ' + aspectos
      .map(([k, v]) => (ASPECTO_LABEL[k] || k) + ' ' +
        ({ boa: 'bom', mais_ou_menos: 'mais ou menos', ruim: 'ruim' }[v]))
      .join(', ') + '.');

  if (d.tema?.entendimento) partes.push(capitaliza(d.tema.entendimento));
  else if (comentario)
    partes.push('Teu comentário — “' + corta(comentario, 200) +
      '” — entra como o porquê da nota, não só o número.');
  else
    partes.push('Sem comentário escrito, eu leio só nota e jogadores — ' +
      'não vou inventar o porquê por ti.');

  // Concorda%: nota tua x leitura guardada dele (bucket), ou duvida.
  let concorda = 50, porque = 'sem opinião minha prévia, fico na dúvida contigo';
  if (thorConhecido && stars) {
    const bucket = stars >= 4 ? 'boa' : stars === 3 ? 'mais_ou_menos' : 'ruim';
    const ordem = { ruim: 0, mais_ou_menos: 1, boa: 2 };
    const dist = Math.abs(ordem[bucket] - ordem[thor.rating]);
    concorda = dist === 0 ? 85 : dist === 1 ? 60 : 30;
    porque = dist === 0 ? 'tua nota e minha leitura caem no mesmo lugar'
      : dist === 1 ? 'estamos perto, mas o custo/acerto que cada um pesou difere'
      : 'tua nota vai contra minha leitura guardada';
  }
  partes.push('Hoje eu concordo ' + concorda + '% contigo (' + porque +
    ') — concordância minha, não probabilidade de verdade.');

  const provaAnexo = provaAnexoInbox(d.momentos);
  if (provaAnexo) partes.push(provaAnexo);

  if (d.tema?.teste) partes.push(testeOuReflexao(d.tema.teste,
    d.teste04Agendado === true));
  else {
    const pior = jogadores.filter(p => p.stars)
      .sort((a, b) => a.stars - b.stars)[0];
    const aspectoRuim = aspectos.find(([, v]) => v === 'ruim')?.[0];
    partes.push('O que eu levo daqui: na absorção das 04:00 vou reler ' +
      'esse lance ' + (pior
        ? 'olhando primeiro pro ' + (pior.label || pior.playerKey) +
          ' (' + pior.stars + '/5), que foi onde tua nota mais pesou'
        : aspectoRuim
          ? 'olhando primeiro pra ' + (ASPECTO_LABEL[aspectoRuim] || aspectoRuim) +
            ', o aspecto que tu marcaste ruim'
          : 'separando posição, tempo da decisão e execução') +
      ', e te conto no inbox se minha leitura mudar.');
  }
  if (d.fechamento) partes.push(d.fechamento);
  return partes.join(' ');
}

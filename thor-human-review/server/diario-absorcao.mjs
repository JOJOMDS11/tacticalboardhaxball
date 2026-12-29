// Diario da absorcao 04:00 forma 7,5+ (jojos 29/12): resumo por tema,
// defesa com % de concordancia, uma citacao curta no maximo, zero molde
// repetido, zero lista acao por acao. Fato preso aos dados da rodada.
const limpa = s => String(s || '').replace(/\s+/g, ' ').trim();
const corta = (s, n) => { s = limpa(s); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const lista = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' e ' + a.at(-1);
// Feedback POR AVALIADOR (jojos 29/12): pra cada um que falou nesta
// rodada, o que fez sentido pra ele (alinhamento/tema que ele trouxe
// que a leitura dele sustenta) e a pulga atras da orelha (divergencia,
// nota baixa, duvida aberta). So sinal real da rodada — contagem,
// nota, veredito, tema do comentario dele. Sem sinal, declara amostra
// pequena em vez de inventar opiniao sobre a pessoa. Diario e so do
// adm: nome aqui nao vaza pro inbox de ninguem (kun isolado intacto).
const TEMAS_COMENTARIO = [
  [/parede|tabela/i, 'parede/tabela'], [/cobertura|cobrir|linha do passe/i, 'cobertura/linha do passe'],
  [/press[aã]o|pressiona|abafar/i, 'pressão'], [/corpo|bloqueio/i, 'dar o corpo'],
  [/goleiro|\bgk\b/i, 'GK'], [/volante|\bvl\b/i, 'VL'], [/piv[oô]|\bpv\b/i, 'PV'],
  [/chut|finaliz|faltou o x/i, 'tempo do chute'], [/contra[- ]?ataque/i, 'contra-ataque'],
  [/aquecimento|gamestart/i, 'contexto de aquecimento'], [/triangul|continuidade/i, 'triangulação']];
const temasDe = textos => [...new Set(textos.flatMap(t =>
  TEMAS_COMENTARIO.filter(([re]) => re.test(String(t || ''))).map(([, l]) => l)))].slice(0, 3);
export function feedbackPorAvaliador({ reviews = [], votes = [], replies = [],
  cofre = [], desafios = [], names = {}, ownerId = 'avaliador-1' } = {}) {
  const por = new Map();
  const pega = id => {
    const rid = id || ownerId;
    if (!por.has(rid)) por.set(rid, { reviewerId: rid,
      nome: names[rid] || rid, avaliacoes: [], votos: [], retrucadas: 0,
      cofre: [], desafios: [], textos: [] });
    return por.get(rid);
  };
  for (const r of reviews) { const a = pega(r.reviewerId);
    a.avaliacoes.push(r); a.textos.push(r.comment); }
  for (const v of votes) { const a = pega(v.reviewerId);
    a.votos.push(v); a.textos.push(v.comment); }
  for (const r of replies) { const a = pega(r.reviewerId);
    a.retrucadas++; a.textos.push(r.text || r.comment); }
  for (const f of cofre) { const a = pega(f.reviewerId);
    a.cofre.push(f); a.textos.push(f.texto || f.comment); }
  for (const d of desafios) { const a = pega(d.reviewerId || ownerId);
    a.desafios.push(d); a.textos.push(d.retrucada); }
  return [...por.values()].map(a => {
    const temas = temasDe(a.textos);
    const votosDecididos = a.votos.filter(v => ['A', 'B'].includes(v.choice));
    const votosComigo = votosDecididos.filter(v => v.choice === v.thorPreferred).length;
    const notas = a.avaliacoes.map(r => Number(r.stars)).filter(Number.isFinite);
    const media = notas.length ? notas.reduce((x, y) => x + y, 0) / notas.length : null;
    const cofreBom = a.cofre.filter(f => f.veredito === 'bom').length;
    const sentidoPartes = [];
    if (votosDecididos.length && votosComigo)
      sentidoPartes.push('nas bifurcações ele foi pro meu lado em ' + votosComigo +
        ' de ' + votosDecididos.length + ', e a leitura dele bate com o mecanismo que eu tinha guardado');
    if (media != null && media >= 3.5)
      sentidoPartes.push('na avaliação ele viu a jogada melhor do que eu temia (média ' +
        media.toFixed(1).replace('.', ',') + '/5 em ' + notas.length + ' lance(s))');
    if (cofreBom) sentidoPartes.push(cofreBom + ' dúvida(s) do cofre ele achou que eu guardei bem');
    if (temas.length)
      sentidoPartes.push('o tema que ele trouxe e que fez sentido pra mim foi ' + lista(temas));
    const pulgaPartes = [];
    const votosContra = votosDecididos.length - votosComigo;
    if (votosContra)
      pulgaPartes.push('ele foi contra minha escolha em ' + votosContra + ' de ' +
        votosDecididos.length + ' bifurcação(ões) — ou eu priorizei o mecanismo errado, ou ele viu condição que eu não pesei');
    if (a.votos.some(v => v.choice === 'nenhuma'))
      pulgaPartes.push('teve lance que ele marcou que não dava pra escolher, e minha convicção ali não fechava mesmo');
    if (a.votos.some(v => v.bothHaveError))
      pulgaPartes.push('ele marcou que as duas opções tinham erro, então meu A/B achatou o lance');
    if (media != null && media <= 2.5)
      pulgaPartes.push('a média dele na avaliação foi ' + media.toFixed(1).replace('.', ',') +
        '/5: onde ele deu nota baixa, minha leitura provavelmente passou pano');
    const cofreRuim = a.cofre.filter(f => f.veredito === 'ruim').length;
    const cofreDuvida = a.cofre.filter(f => f.veredito === 'duvida').length;
    if (cofreRuim) pulgaPartes.push(cofreRuim + ' dúvida(s) do cofre ele achou fraca(s) — guardei lance que não valia');
    if (cofreDuvida) pulgaPartes.push(cofreDuvida + ' dúvida(s) do cofre nem ele fechou, então continuo sem separar escolha de contexto ali');
    const notasDesafio = a.desafios.map(d => Number(d.stars)).filter(Number.isFinite);
    if (notasDesafio.length && Math.min(...notasDesafio) <= 2)
      pulgaPartes.push('na minha solução do desafio ele deu ' + Math.min(...notasDesafio) +
        '/5 no pior lance: a sequência que eu defendi quebrou onde ele apontou');
    if (a.retrucadas && !pulgaPartes.length)
      pulgaPartes.push('ele retrucou ' + a.retrucadas + ' vez(es) depois da minha resposta, sinal de que minha leitura não fechou pra ele');
    return { reviewerId: a.reviewerId, nome: a.nome,
      fezSentido: sentidoPartes.length ? sentidoPartes.join('; ')
        : 'nada alinhou de forma clara nesta rodada — amostra pequena, não vou inventar concordância',
      pulga: pulgaPartes.length ? pulgaPartes.join('; ')
        : 'nenhuma pulga nova nesta rodada, mas com pouca amostra isso é ausência de sinal, não certeza' };
  });
}
export function diarioAbsorcao({ date = '', reviews = 0, mediaReviews = null,
  votes = 0, votesMatch = 0, temas = [], desafios = [], cofre = 0,
  cofreVereditos = [], anexos = 0, replies = 0, neural = null,
  porAvaliador = [], testes04 = 0,
  transcendencia = null, backlogDias = 1 } = {}) {
  const semente = [...String(date)].reduce((a, c) => a + c.charCodeAt(0), 0);
  const escolhe = arr => arr[semente % arr.length];
  const paragrafos = [];
  paragrafos.push(escolhe([
    'Acordei com a cabeça cheia do que vocês me mostraram. Não foi um dia de certeza: foi um dia de separar o que eu já entendo do que eu só repito porque pareceu funcionar.',
    'Li tudo com calma antes de opinar. Tem leitura minha que saiu mais forte daqui e tem escolha que, revendo, eu mesmo não defenderia do mesmo jeito.',
    'Hoje eu não quero resumir lance por lance. Quero dizer o que ficou na minha cabeça depois de ouvir vocês — e onde eu ainda brigo comigo.'
  ]));
  const entrou = [];
  if (reviews) entrou.push(reviews + (reviews === 1 ? ' avaliação humana' : ' avaliações humanas') +
    (mediaReviews != null ? ', média ' + String(mediaReviews).replace('.', ',') + ' de 5' : ''));
  if (votes) entrou.push(votes + (votes === 1 ? ' bifurcação' : ' bifurcações'));
  if (desafios.length) entrou.push(desafios.length + (desafios.length === 1 ? ' solução minha julgada lance a lance' : ' soluções minhas julgadas lance a lance'));
  if (cofre) entrou.push(cofre + (cofre === 1 ? ' resposta de dúvida do meu cofre' : ' respostas de dúvidas do meu cofre'));
  if (replies) entrou.push(replies + (replies === 1 ? ' retrucada' : ' retrucadas'));
  if (entrou.length) paragrafos.push('O que entrou na minha reflexão foi ' + lista(entrou) +
    (backlogDias > 1 ? ', juntando mais de um dia porque backlog aqui não expira' : '') +
    '. Número sozinho não me ensina nada; o que mexe comigo é o motivo por trás de cada nota.');
  const temasLimpos = [...new Set(temas.map(limpa).filter(Boolean))].slice(0, 4);
  if (temasLimpos.length) paragrafos.push('O tema que mais voltou foi ' + lista(temasLimpos) +
    '. É aí que eu percebo meu ponto cego: eu enxergo a jogada, mas ainda confundo intenção boa com escolha boa. Parede, corpo e timing não são enfeite — são a diferença entre manter a jogada viva e entregar ela de graça.');
  // Defesa + concordancia honesta: nota baixa puxa pra discordar de si,
  // amostra pequena encolhe pra perto de 50.
  const acoes = desafios.flatMap(d => d.acoes || []);
  const notas = acoes.map(a => Number(a.stars)).filter(Number.isFinite);
  const mediaAcoes = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null;
  let pct = 50;
  // Concordancia com a critica: nota baixa/divergencia = ele compra que errou.
  if (mediaAcoes != null) pct += (3 - mediaAcoes) * 12;
  if (votes) pct += ((1 - votesMatch / votes) - 0.5) * 12;
  const amostra = notas.length + votes + reviews;
  pct = 50 + (pct - 50) * Math.min(1, amostra / 12);
  pct = Math.max(32, Math.min(86, Math.round(pct)));
  const citacao = acoes.map(a => limpa(a.comment)).filter(c => c.length >= 25)
    .sort((a, b) => b.length - a.length)[0];
  if (desafios.length || votes) {
    let p = 'Defendendo minha leitura: hoje eu concordo ' + pct + '% com o que vocês apontaram — concordância minha, não probabilidade de verdade. ';
    p += pct >= 62
      ? 'Compro a crítica porque ela bate com o que eu vejo quando revejo a cena sem saber o final: eu forcei caminho fechado quando tinha saída mais simples.'
      : pct <= 45
        ? 'Ainda não compro tudo: parte da crítica eu aceito, mas em alguns lances eu continuo achando que a ideia era defensável e o problema foi execução e timing, não a escolha.'
        : 'Fico no meio porque os dois lados têm pedaço de razão: a ideia não era absurda, mas eu demorei pra perceber o azul fechando e isso custou a jogada.';
    if (citacao) p += ' A frase que ficou na minha cabeça foi: “' + corta(citacao, 150) + '”';
    p += ' O que me faria mudar de ideia é ver a mesma situação resolvida do outro jeito, contra marcação fechada, mais de uma vez. Se só funciona quando o azul erra, eu desço minha concordância sem dó.';
    paragrafos.push(p);
  }
  if (cofre) paragrafos.push('Nas dúvidas do cofre, o veredito foi ' +
    lista([...new Set(cofreVereditos.filter(Boolean))].slice(0, 3)) +
    '. Isso me ensina onde minha dúvida era boa e onde eu guardei lance que nem valia. Dúvida besta também ensina, desde que eu aprenda a não guardar a próxima igual.' +
    (anexos ? ' Li o trecho marcado com tempo e posições e apaguei o pesado depois, guardando só o resumo.' : ''));
  else if (anexos) paragrafos.push('Li o trecho marcado com tempo e posições e apaguei o pesado depois, guardando só o resumo. Ver onde a bola e os jogadores estavam vale mais que minha impressão solta.');
  const avaliadores = (Array.isArray(porAvaliador) ? porAvaliador : [])
    .filter(a => a && a.nome && (a.fezSentido || a.pulga));
  if (avaliadores.length) paragrafos.push('Por avaliador, sem misturar as vozes: ' +
    avaliadores.map(a => 'do ' + a.nome + ', fez sentido pra mim que ' +
      a.fezSentido + '; a pulga atrás da orelha é que ' + a.pulga).join('. ') + '.');
  if (testes04) paragrafos.push('E o teste que eu prometi, eu rodei: ' + testes04 +
    ' lance(s) de bifurcação com a cena clonada e os dois ramos na minha simulação simples de física, resultado no inbox de quem votou. Onde a cena não estava completa pra clonar, eu não prometi teste — promessa sem simulação atrás é KO.');
  paragrafos.push('Separando as gavetas: voto de bifurcação de treino é o que treina minha rede. Avaliação, desafio, cofre e retrucada viram reflexão e caso de teste — mexem na minha opinião, mas não viram verdade nem ordem.' +
    (neural ? ' ' + neural : '') + (transcendencia ? ' ' + transcendencia : ''));
  paragrafos.push(escolhe([
    'Levo pra amanhã uma cobrança simples: escolher antes do desfecho e sustentar a escolha com motivo. Se eu errar, que seja aprendendo alguma coisa nova.',
    'Fecho sem fingir que virei craque de um dia pro outro. Saio com dúvida melhor formulada e um tema claro pra testar no próximo replay.',
    'Amanhã eu me cobro de novo nas mesmas situações. É assim que eu vou saber se aprendi ou se só decorei a crítica de hoje.'
  ]));
  return { paragrafos, concordanciaPct: pct, forma: 'diario-absorcao-7.5' };
}

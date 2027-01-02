// thor-livre (jojos 02/01/2027 00:31): o THOR curiosó saí da página.
// A página do latest manda cena + jogada + historico da conversa pra cá;
// ESTE serviço le, escolhé a dúvida que ele quer fazer (a mais forte da
// cena que ainda não foi feita), escreve a pergunta em português simples
// sem coordenada e cria os botoes daquela dúvida. Tambem respondé a
// pergunta do jojos ("por que tu fez isso?") explicando a leitura dele.
//
// HONESTIDADE: isto NAO e modelo de linguagem nem mente neural ao vivo,
// e não paga API nenhuma. E geração local no servidor: geometria da cena
// + acoes da jogada + conceitos da resposta do jojos + historico, com
// escolha por força do achado (não ordem de pool) e fraseado variado por
// semente da cena/conversa. A mente qué absorve continua sendo a da
// madrugada (04:00), alimentada pelo salvamento com recibo qué a página
// faz na rotá autenticada existente (/api/thor-review/jogadas-salvas).
// Está função não grava nada e não conhece senha nenhuma.

const NM = ['GK', 'VL', 'PV'];
const hits = new Map();

function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
function perto(d) { return d < 70 ? 'colado' : d < 140 ? 'perto' : d < 240 ? 'a uma distância média' : 'longe'; }
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return Math.abs(h); }
function escolhe(arr, seed) { return arr[seed % arr.length]; }
function limpa(t, n) { return String(t || '').replace(/\s+/g, ' ').trim().slice(0, n || 400); }
// Portugues claro (jojos 02/01/2027 00:36): nunca coordenada no texto.
// Tira numero tipo 505,0 / (505,0) / 0410140 de qualquer texto ecoado.
function semCoordenada(t, n) {
  return limpa(String(t || '')
    .replace(/\(\s*-?\d+(?:[.,]\d+)?\s*[,;]\s*-?\d+(?:[.,]\d+)?\s*\)/g, '')
    .replace(/-?\d+[.,]\d+/g, '')
    .replace(/\b\d{5,}\b/g, ''), n);
}
function onde(p) {
  const v = p[1] > 60 ? 'na parte de baixo' : p[1] < -60 ? 'na parte de cima' : 'no meio';
  const h = p[0] < -150 ? ', mais pra esquerda' : p[0] > 150 ? ', mais pra direita' : '';
  return v + h;
}

function leCena(cena) {
  const a = cena.a, d = cena.d, b = cena.b;
  let dono = Number.isInteger(cena.own) ? cena.own : 0;
  if (!Number.isInteger(cena.own)) { let md = 1e9; a.forEach((p, i) => { const dd = dist(p, b); if (dd < md) { md = dd; dono = i; } }); }
  const azulDono = d.map((q, i) => ({ i, d: dist(a[dono], q) })).sort((x, y) => x.d - y.d);
  const companheiros = [0, 1, 2].filter(i => i !== dono).map(i => ({
    i, azulPerto: Math.min(...d.map(q => dist(a[i], q))),
    atrás: a[i][0] < a[dono][0] - 30, frente: a[i][0] > a[dono][0] + 30,
    lado: onde(a[i]),
  }));
  const livre = [...companheiros].sort((x, y) => y.azulPerto - x.azulPerto)[0];
  const marcado = [...companheiros].sort((x, y) => x.azulPerto - y.azulPerto)[0];
  const gkAzul = d[0];
  return {
    dono, azulDono, companheiros, livre, marcado, gkAzul,
    pressao: azulDono[0].d, segundoAzul: azulDono[1] ? azulDono[1].d : 999,
    parede: Math.abs(a[dono][1]) >= 170,
    gkForaCentro: Math.abs(gkAzul[1]) > 70,
    donoAtrás: a[dono][0] < -120, donoFrente: a[dono][0] > 120,
    cobertura: companheiros.some(c => c.atrás),
  };
}

function leitura(L, acoes) {
  let t = 'bola com o ' + NM[L.dono] + ', azul mais perto ' + perto(L.pressao) + ' dele';
  t += '; ' + NM[L.livre.i] + ' é o companheiro mais livre (' + L.livre.lado + ')';
  if (acoes && acoes.length) t += '; jogada: ' + acoes.map(x => semCoordenada(x, 60)).join(', ');
  return t;
}

// Candidatos nascem dos achados da cena, cada um com FORCA. Quem escolhe
// é a força do achado menos o que já foi perguntado -- não ha ordem fixa
// de pool prendendo ele.
function candidatos(L, acoes, seed) {
  const c = [];
  const add = (tipo, força, perguntas, ops) => c.push({ tipo, força, pergunta: escolhe(perguntas, seed + tipo.length), ops });
  const txtAcoes = (acoes || []).join(' ').toLowerCase();
  if (txtAcoes.includes('gk') && (txtAcoes.includes('passa') || txtAcoes.includes('passe')))
    add('passe-gk', 90, [
      'Tu voltou a bola pro GK. O que tu viu que te fez preferir recomeçar por ele em vez de sair pra frente?',
      'Passar pro GK aí: foi medo da pressão, ou tu quis atrair o azul pra abrir outro lado?'],
      ['Fugir da pressão do azul', 'Atrair o azul e abrir o outro lado', 'Ganhar tempo e respirar', 'O GK era o único livre']);
  if (txtAcoes.includes('parede'))
    add('parede', 85, [
      'Tu usou a parede nessa jogada. O qué a parede te deu que um passe direto não dava?',
      'Parede aí foi plano ou foi saída de emergência?'],
      ['Parede é o terceiro homem', 'Fugir da marcação do meio', 'Bola volta num ângulo melhor', 'Foi emergência mesmo']);
  if (txtAcoes.includes('chut'))
    add('chute', 88, [
      'Tu chutou ' + (L.gkForaCentro ? 'com o GK azul fora do centro' : 'mesmo com o GK azul bem posto') + '. O que tu leu nelé antes de bater?',
      'Esse chute: tu bateu porque a janela abriu ou porque não tinha passe melhor?'],
      ['Li o GK azul mal posto', 'A janela abriu e fechei rápido', 'Não tinha passe melhor', 'Chute pra pegar de surpresa']);
  if (L.pressao < 90)
    add('pressão', 95 - L.pressao / 4, [
      'O azul tá colado no ' + NM[L.dono] + ' com a bola. Se ele roubar aí, quem cobré atrás? Tu pensa nisso antes dé arriscar?',
      'Com o azul colado assim no ' + NM[L.dono] + ', qual é o teu plano se o primeiro toque escapar?'],
      ['Penso, cobertura primeiro', 'Arrisco, o lance vale', 'So arrisco com passe seguro', 'Nem penso, vou pra cima']);
  if (L.livre.azulPerto > 200)
    add('livre', 70 + Math.min(25, L.livre.azulPerto / 12), [
      'O ' + NM[L.livre.i] + ' tá bem livre ' + L.livre.lado + '. Tu saí por elé ou força outro caminho de proposito?',
      'Por que não usar o ' + NM[L.livre.i] + ' livre logo? Tá esperando o azul ir nele?'],
      ['Saio pelo ' + NM[L.livre.i] + ' livre', 'Espero o azul ir nele', 'Forço pelo meio mesmo assim', 'Volto e recomeço']);
  if (L.marcado.azulPerto < 80 && L.marcado.i !== L.livre.i)
    add('marcado', 72, [
      'O ' + NM[L.marcado.i] + ' tá com azul colado nele. Elé aí é isca pra puxar marcador ou tu queria ele livre?',
      'O azul não larga o ' + NM[L.marcado.i] + '. Isso te atrapalha ou tu usa isso a teu favor?'],
      ['Ele é isca, puxa o marcador', 'Queria ele livre, atrapalha', 'Uso a favor: abre o outro lado', 'Nem reparei nele']);
  if (!L.cobertura && L.dono !== 0)
    add('cobertura', 78, [
      'Ninguem tá atrás do ' + NM[L.dono] + ' pra cobrir. Se perder essa bola, é gol contra na certa. Valé o risco?',
      'Sem cobertura atrás, tu joga mais seguro ou continua forçando?'],
      ['Vale, o lance pede', 'Jogo mais seguro assim', 'Mando alguém voltar antes', 'Nem penso nisso']);
  if (L.gkForaCentro)
    add('gk-azul', 74, [
      'O GK azul tá fora do centro do gol. Tu ataca o canto aberto ou usa isso pra puxar ele mais?',
      'GK azul deslocado assim: chute no canto ou passe pra tirar ele de vez?'],
      ['Chuto no canto aberto', 'Puxo ele mais pra fora', 'Passo pra alguém finalizar', 'Espero ele voltar']);
  if (L.parede)
    add('perto-parede', 66, [
      'A bola tá perto da parede com o ' + NM[L.dono] + '. A paredé aí té ajuda ou te prende?',
      'Perto da parede o azul te encurrala fácil. Qual é a tua saída daí?'],
      ['Parede me ajuda, tabelo nela', 'Me prende, saio rápido', 'Uso pra proteger a bola', 'Volto pro meio']);
  if (L.donoAtrás && L.dono === 0)
    add('saída-gk', 76, [
      'Saída com o GK é o azul já subindo. Tu saí curto pelo companheiro ou estica logo pra frente?',
      'Com o GK com a bola e pressão vindo: o que te faz escolher um lado e não o outro?'],
      ['Saio curto pelo livre', 'Estico pra frente logo', 'Espero o azul se comprometer', 'Troco o lado primeiro']);
  if (L.segundoAzul < 150 && L.pressao < 150)
    add('dois-azuis', 82, [
      'Tem dois azuis perto do ' + NM[L.dono] + '. Issó quer dizer qué alguém teu ficou livre em outro lugar. Tu viu quem?',
      'Dois azuis em cima da bola: tu força aí mesmo ou vira o jogo pro lado vazio?'],
      ['Vi, viro pro lado vazio', 'Forço aí, eles se atrapalham', 'Volto a bola e recomeço', 'Não tinha visto']);
  if (!c.length)
    add('leitura', 50, [
      'Nessa cena, o que tu tá enxergando que eu talvez não esteja? Onde tá o lance pra ti?',
      'Se tu fossé o azul defendendo isso, o que tu mais temeria que eu fizesse?'],
      ['O lance tá no companheiro livre', 'O lance tá em atacar o GK azul', 'O lance tá em ter paciencia', 'O lance tá na parede']);
  return c.sort((x, y) => y.força - x.força);
}

function conceitos(t) {
  const s = ' ' + limpa(t, 800).toLowerCase() + ' ';
  const achou = [];
  const mapa = [
    ['volante', /volante|\bvl\b/], ['gk', /\bgk\b|goleiro/], ['medo', /medo|receio|errar|erro/],
    ['tempo', /tempo|esperar|esperando|respirar|calma/], ['parede', /parede/],
    ['cobertura', /cobertura|cobrir|atrás/], ['pressão', /pressão|pressão|colado|marcação|marcação/],
    ['passe', /pass|tocar|tabela/], ['chute', /chut|finaliz/], ['risco', /risco|arrisc/],
    ['abrir', /abrir|aberto|espaço|espaço|livre/], ['atrair', /atrair|puxar|isca/],
  ];
  for (const [nome, re] of mapa) if (re.test(s)) achou.push(nome);
  return achou;
}

function followUp(L, historico, seed) {
  const ultima = [...historico].reverse().find(h => h && h.de === 'jojos');
  const texto = limpa(ultima && ultima.texto, 300);
  const cs = conceitos(texto);
  const cit = texto ? 'Tu disse: "' + semCoordenada(texto, 160) + '". ' : '';
  if (cs.includes('tempo') || cs.includes('medo'))
    return { tipo: 'tempo-medo', pergunta: cit + 'Tu ganhou tempo aí. Esperando o que exatamente: companheiro abrir ou azul sair da frente?',
      ops: ['Companheiro abrir', 'Azul sair da frente', 'Os dois', 'Só respirar mesmo'] };
  if (cs.includes('cobertura') || cs.includes('volante'))
    return { tipo: 'cobertura', pergunta: cit + 'Sé o azul roubar mesmo com cobertura, tu prefere faltá tática, recuar todo mundo ou confiar no GK?',
      ops: ['Faltá tática', 'Recua todo mundo', 'Confio no GK', 'Depende dé onde roubar'] };
  if (cs.includes('parede'))
    return { tipo: 'parede-depois', pergunta: cit + 'E quando a bola voltá da parede, tu já sabé o próximo passó ou decide na hora que ela chega?',
      ops: ['Ja sei, é chute', 'Ja sei, é passe', 'Decido na hora', 'Depende do azul'] };
  if (cs.includes('atrair') || cs.includes('abrir'))
    return { tipo: 'atraíu', pergunta: cit + 'Sé o azul não caír na isca e ficar na dele, qual é o plano B dessa jogada?',
      ops: ['Forço mesmo assim', 'Viro o jogo', 'Volto e recomeço', 'Carrego ate ele vir'] };
  if (cs.includes('chute'))
    return { tipo: 'chute-depois', pergunta: cit + 'Sé o GK azul espalmar essé chute, quem tu quer chegando no rebote?',
      ops: ['O PV de frente', 'O VL de trás', 'Quem tiver livre', 'Ninguem, chuto pra matar'] };
  if (cs.includes('pressão') || cs.includes('risco'))
    return { tipo: 'pressão-depois', pergunta: cit + 'E sé o azul apertar aínda mais em vez de recuar, tu sustentá a ideia ou muda na hora?',
      ops: ['Sustento a ideia', 'Mudo na hora', 'Solto a bola rápido', 'Protejo e espero'] };
  const cand = candidatos(L, [], seed + 7);
  const jaFeitas = new Set(historico.filter(h => h && h.tipo).map(h => h.tipo));
  const prox = cand.find(x => !jaFeitas.has(x.tipo)) || cand[0];
  return { tipo: prox.tipo, pergunta: cit + 'Entendi. E aí, ' + prox.pergunta.charAt(0).toLowerCase() + prox.pergunta.slice(1), ops: prox.ops };
}

function explica(L, acoes, perguntaJojos) {
  const partes = [];
  partes.push('Fiz isso lendo a cena assim: ' + leitura(L, acoes) + '.');
  if (L.pressao < 110) partes.push('O azul tava ' + perto(L.pressao) + ' do ' + NM[L.dono] + ', então a primeira ideia era não perder a bola ali, porque atrás ' + (L.cobertura ? 'tinha cobertura mas o contra-ataque vinha rápido' : 'não tinha ninguém cobrindo') + '.');
  partes.push('O ' + NM[L.livre.i] + ' era quem tava mais livre, então o caminho natural era sair por ele ' + L.livre.lado + (L.gkForaCentro ? ', aínda mais com o GK azul fora do centro' : '') + '.');
  if (L.parede) partes.push('A parede entrava como terceiro homem pra bola voltar num ângulo melhor.');
  partes.push('Se tu faria diferente, me diz onde: é aí que eu mais aprendo.');
  return partes.join(' ');
}


// ---- expansão 00:33: Avaliação / Bifurcação / Cofre, tudo dele ----
// Mesma geração local no servidor, sem molde/categoria fixa. Estes modos
// ja respondem; ligar cada pagina/timer neles e o próximo passo declarado
// no plano, pra não quebrar os sistemas separados neste zip.
function textoBifurcação(L, voto, comentario) {
  const escolha = voto === 'B' ? 'B' : 'A';
  const outra = escolha === 'A' ? 'B' : 'A';
  const partes = [];
  partes.push('Nesse lance eu fui de ' + escolha + '. Lendo a cena: ' + leitura(L, []) + '.');
  if (L.pressao < 110) partes.push('Com o azul ' + perto(L.pressao) + ' do ' + NM[L.dono] + ', a opção ' + outra + ' me parecia arriscar a bola onde não tinha cobertura sobrando.');
  else partes.push('O ' + NM[L.livre.i] + ' livre ' + L.livre.lado + ' pesou na minha escolha: era o caminho com mais espaço pra jogada respirar.');
  if (comentario) partes.push('Tu escreveu: "' + semCoordenada(comentario, 200) + '". Isso me faz olhar de novo pra esse lance na absorção.');
  partes.push('Se tu foi de ' + outra + ', me conta o que tu viu que eu nao vi.');
  return partes.join(' ');
}
function escolhaAvaliação(candidatos) {
  return candidatos.map((cand, idx) => {
    let score = 0, motivos = [];
    try {
      const L = leCena(cand.cena);
      if (L.pressao < 90) { score += 40; motivos.push('azul colado no dono da bola'); }
      if (L.livre.azulPerto > 200) { score += 25; motivos.push(NM[L.livre.i] + ' muito livre, quero saber se usam ele'); }
      if (!L.cobertura) { score += 25; motivos.push('sem cobertura atrás'); }
      if (L.gkForaCentro) { score += 15; motivos.push('GK azul fora do centro'); }
      if (L.segundoAzul < 150) { score += 20; motivos.push('dois azuis perto da bola'); }
      if (!motivos.length) motivos.push('cena aberta, quero a leitura de vocês');
    } catch { motivos.push('cena sem leitura completa'); }
    return { id: cand.id != null ? cand.id : idx, duvida: score, motivo: 'Escolhi esse lance porque ' + motivos.join(', ') + '.' };
  }).sort((x, y) => y.duvida - x.duvida);
}

export async function handler(event) {
  const json = (code, obj) => ({ statusCode: code, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });
  if (event.httpMethod !== 'POST') return json(405, { erro: 'só POST' });
  const ip = (event.headers && (event.headers['x-forwarded-for'] || event.headers['client-ip'])) || 'sem-ip';
  const agora = Date.now();
  const lista = (hits.get(ip) || []).filter(t => agora - t < 60000);
  if (lista.length >= 30) return json(429, { erro: 'calma, muita pergunta junta' });
  lista.push(agora); hits.set(ip, lista);
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return json(400, { erro: 'json inválido' }); }
  if (body.modo === 'avaliacao-escolha') {
    const cand = Array.isArray(body.candidatos) ? body.candidatos.slice(0, 40)
      .filter(x => x && x.cena && Array.isArray(x.cena.a) && x.cena.a.length === 3 && Array.isArray(x.cena.d) && x.cena.d.length === 3 && Array.isArray(x.cena.b)) : [];
    if (!cand.length) return json(400, { erro: 'sem candidatos com cena' });
    return json(200, { fonte: 'thor-livre-servidor', modelo: 'geração-local-sem-api',
      ordem: escolhaAvaliação(cand) });
  }
  const cena = body.cena;
  if (!cena || !Array.isArray(cena.a) || cena.a.length !== 3 || !Array.isArray(cena.d) || cena.d.length !== 3 || !Array.isArray(cena.b))
    return json(400, { erro: 'cena inválida' });
  const nums = [...cena.a.flat(), ...cena.d.flat(), ...cena.b];
  if (!nums.every(n => Number.isFinite(n) && Math.abs(n) < 5000)) return json(400, { erro: 'cena inválida' });
  const historico = Array.isArray(body.historico) ? body.historico.slice(-12).map(h => ({
    de: h && h.de === 'jojos' ? 'jojos' : 'thor', texto: limpa(h && h.texto, 400), tipo: limpa(h && h.tipo, 40),
  })) : [];
  const acoes = Array.isArray(body.acoes) ? body.acoes.slice(0, 12).map(x => limpa(x, 80)) : [];
  const L = leCena(cena);
  const seed = hash(JSON.stringify(cena) + '|' + historico.length + '|' + (body.rodada || 0));
  if (body.modo === 'bifurcacao-texto') {
    return json(200, { fonte: 'thor-livre-servidor', modelo: 'geração-local-sem-api',
      leitura: leitura(L, acoes), texto: textoBifurcação(L, body.voto, body.comentario) });
  }
  if (body.modo === 'cofre-duvida') {
    const jaFeitas2 = new Set(historico.filter(h => h.tipo).map(h => h.tipo));
    const cand2 = candidatos(L, acoes, seed);
    const esc2 = cand2.find(x => !jaFeitas2.has(x.tipo)) || cand2[0];
    return json(200, { fonte: 'thor-livre-servidor', modelo: 'geração-local-sem-api',
      leitura: leitura(L, acoes), duvida: esc2.pergunta, ops: esc2.ops, tipo: esc2.tipo, semMolde: true });
  }
  const modo = body.modo === 'pergunta-jojos' ? 'pergunta-jojos'
    : historico.some(h => h.de === 'jojos') ? 'followup' : 'dúvida';
  if (modo === 'pergunta-jojos') {
    return json(200, {
      fonte: 'thor-livre-servidor', modelo: 'geração-local-sem-api',
      leitura: leitura(L, acoes),
      resposta: explica(L, acoes, body.pergunta),
      pergunta: 'Tu concorda com essa leitura ou faria diferente?',
      ops: ['Entendi, faz sentido', 'Não concordo', 'Issó eu não faria', 'Outro cenário'],
      tipo: 'explicação',
    });
  }
  if (modo === 'followup') {
    const f = followUp(L, historico, seed);
    return json(200, { fonte: 'thor-livre-servidor', modelo: 'geração-local-sem-api', leitura: leitura(L, acoes), pergunta: f.pergunta, ops: f.ops, tipo: f.tipo, ultima: true });
  }
  const jaFeitas = new Set(historico.filter(h => h.tipo).map(h => h.tipo));
  const cand = candidatos(L, acoes, seed);
  const escolha = cand.find(x => !jaFeitas.has(x.tipo)) || cand[0];
  return json(200, {
    fonte: 'thor-livre-servidor', modelo: 'geração-local-sem-api',
    leitura: leitura(L, acoes), pergunta: escolha.pergunta, ops: escolha.ops, tipo: escolha.tipo,
    alternativas: cand.slice(0, 4).map(x => x.tipo),
  });
}

// thor-livre (jojos 02/01/2027 00:31): o THOR curioso sai da página.
// A página do latest manda cena + jogada + historico da conversa pra cá;
// ESTE serviço le, escolhe a dúvida que ele quer fazer (a mais forte da
// cena que ainda não foi feita), escreve a pergunta em português simples
// sem coordenada e cria os botoes daquela dúvida. Tambem responde a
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
  let t = 'bola com o ' + NM[L.dono] + ', azul ' + perto(L.pressao) + ' dele';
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
  if (acoes && acoes.length >= 2)
    add('desenho-jogada', 97, [
      'Li tua jogada na ordem: ' + acoes.map(x => semCoordenada(x, 60)).join(', depois ') + '. Minha dúvida é a ordem: por que esse passo vem antes do outro, e não o contrário?',
      'Teu desenho é: ' + acoes.map(x => semCoordenada(x, 60)).join(', depois ') + '. Se o azul ler o primeiro passo, qual é teu plano B sem refazer tudo?'],
      ['A ordem atrai o azul primeiro', 'A ordem ganha tempo pro passe', 'Se lerem, viro o jogo', 'A ordem foi no instinto']);
  if (txtAcoes.includes('gk') && (txtAcoes.includes('passa') || txtAcoes.includes('passe')))
    add('passe-gk', 90, [
      'Tu voltou a bola pro GK. O que tu viu que te fez preferir recomeçar por ele em vez de sair pra frente?',
      'Passar pro GK aí: foi medo da pressão, ou tu quis atrair o azul pra abrir outro lado?'],
      ['Fugir da pressão do azul', 'Atrair o azul e abrir o outro lado', 'Ganhar tempo e respirar', 'O GK era o único livre']);
  if (txtAcoes.includes('parede'))
    add('parede', 85, [
      'Tu usou a parede nessa jogada. O que a parede te deu que um passe direto não dava?',
      'Parede aí foi plano ou foi saída de emergência?'],
      ['Parede é o terceiro homem', 'Fugir da marcação do meio', 'Bola volta num ângulo melhor', 'Foi emergência mesmo']);
  if (txtAcoes.includes('chut'))
    add('chute', 88, [
      'Tu chutou ' + (L.gkForaCentro ? 'com o GK azul fora do centro' : 'mesmo com o GK azul bem posto') + '. O que tu leu nele antes de bater?',
      'Esse chute: tu bateu porque a janela abriu ou porque não tinha passe melhor?'],
      ['Li o GK azul mal posto', 'A janela abriu e fechei rápido', 'Não tinha passe melhor', 'Chute pra pegar de surpresa']);
  if (L.pressao < 90)
    add('pressão', 95 - L.pressao / 4, [
      'O azul tá colado no ' + NM[L.dono] + ' com a bola. Se ele roubar aí, quem cobre atrás? Tu pensa nisso antes de arriscar?',
      'Com o azul colado assim no ' + NM[L.dono] + ', qual é o teu plano se o primeiro toque escapar?'],
      ['Penso, cobertura primeiro', 'Arrisco, o lance vale', 'Só arrisco com passe seguro', 'Nem penso, vou pra cima']);
  if (L.livre.azulPerto > 200)
    add('livre', 70 + Math.min(25, L.livre.azulPerto / 12), [
      'O ' + NM[L.livre.i] + ' tá bem livre ' + L.livre.lado + '. Tu sai por ele ou força outro caminho de proposito?',
      'Por que não usar o ' + NM[L.livre.i] + ' livre logo? Tá esperando o azul ir nele?'],
      ['Saio pelo ' + NM[L.livre.i] + ' livre', 'Espero o azul ir nele', 'Forço pelo meio mesmo assim', 'Volto e recomeço']);
  if (L.marcado.azulPerto < 80 && L.marcado.i !== L.livre.i)
    add('marcado', 72, [
      'O ' + NM[L.marcado.i] + ' tá com azul colado nele. Ele aí é isca pra puxar marcador ou tu queria ele livre?',
      'O azul não larga o ' + NM[L.marcado.i] + '. Isso te atrapalha ou tu usa isso a teu favor?'],
      ['Ele é isca, puxa o marcador', 'Queria ele livre, atrapalha', 'Uso a favor: abre o outro lado', 'Nem reparei nele']);
  if (!L.cobertura && L.dono !== 0)
    add('cobertura', 78, [
      'Ninguém tá atrás do ' + NM[L.dono] + ' pra cobrir. Se perder essa bola, é gol contra na certa. Vale o risco?',
      'Sem cobertura atrás, tu joga mais seguro ou continua forçando?'],
      ['Vale, o lance pede', 'Jogo mais seguro assim', 'Mando alguém voltar antes', 'Nem penso nisso']);
  if (L.gkForaCentro)
    add('gk-azul', 74, [
      'O GK azul tá fora do centro do gol. Tu ataca o canto aberto ou usa isso pra puxar ele mais?',
      'GK azul deslocado assim: chute no canto ou passe pra tirar ele de vez?'],
      ['Chuto no canto aberto', 'Puxo ele mais pra fora', 'Passo pra alguém finalizar', 'Espero ele voltar']);
  if (L.parede)
    add('perto-parede', 66, [
      'A bola tá perto da parede com o ' + NM[L.dono] + '. A parede aí te ajuda ou te prende?',
      'Perto da parede o azul te encurrala fácil. Qual é a tua saída daí?'],
      ['Parede me ajuda, tabelo nela', 'Me prende, saio rápido', 'Uso pra proteger a bola', 'Volto pro meio']);
  if (L.donoAtrás && L.dono === 0)
    add('saída-gk', 76, [
      'Saída com o GK é o azul já subindo. Tu sai curto pelo companheiro ou estica logo pra frente?',
      'Com o GK com a bola e pressão vindo: o que te faz escolher um lado e não o outro?'],
      ['Saio curto pelo livre', 'Estico pra frente logo', 'Espero o azul se comprometer', 'Troco o lado primeiro']);
  if (L.segundoAzul < 150 && L.pressao < 150)
    add('dois-azuis', 82, [
      'Tem dois azuis perto do ' + NM[L.dono] + '. Isso quer dizer que alguém teu ficou livre em outro lugar. Tu viu quem?',
      'Dois azuis em cima da bola: tu força aí mesmo ou vira o jogo pro lado vazio?'],
      ['Vi, viro pro lado vazio', 'Forço aí, eles se atrapalham', 'Volto a bola e recomeço', 'Não tinha visto']);
  if (!c.length)
    add('leitura', 50, [
      'Nessa cena, o que tu tá enxergando que eu talvez não esteja? Onde tá o lance pra ti?',
      'Se tu fosse o azul defendendo isso, o que tu mais temeria que eu fizesse?'],
      ['O lance tá no companheiro livre', 'O lance tá em atacar o GK azul', 'O lance tá em ter paciência', 'O lance tá na parede']);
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
    return { tipo: 'cobertura', pergunta: cit + 'Se o azul roubar mesmo com cobertura, tu prefere faltá tática, recuar todo mundo ou confiar no GK?',
      ops: ['Falta tática', 'Recua todo mundo', 'Confio no GK', 'Depende de onde roubar'] };
  if (cs.includes('parede'))
    return { tipo: 'parede-depois', pergunta: cit + 'E quando a bola voltar da parede, tu já sabe o próximo passo ou decide na hora que ela chega?',
      ops: ['Já sei, é chute', 'Já sei, é passe', 'Decido na hora', 'Depende do azul'] };
  if (cs.includes('atrair') || cs.includes('abrir'))
    return { tipo: 'atraíu', pergunta: cit + 'Se o azul não cair na isca e ficar na dele, qual é o plano B dessa jogada?',
      ops: ['Forço mesmo assim', 'Viro o jogo', 'Volto e recomeço', 'Carrego ate ele vir'] };
  if (cs.includes('chute'))
    return { tipo: 'chute-depois', pergunta: cit + 'Se o GK azul espalmar esse chute, quem tu quer chegando no rebote?',
      ops: ['O PV de frente', 'O VL de trás', 'Quem tiver livre', 'Ninguém, chuto pra matar'] };
  if (cs.includes('pressão') || cs.includes('risco'))
    return { tipo: 'pressão-depois', pergunta: cit + 'E sé o azul apertar ainda mais em vez de recuar, tu sustenta a ideia ou muda na hora?',
      ops: ['Sustento a ideia', 'Mudo na hora', 'Solto a bola rápido', 'Protejo e espero'] };
  const cand = candidatos(L, [], seed + 7);
  const jaFeitas = new Set(historico.filter(h => h && h.tipo).map(h => h.tipo));
  const prox = cand.find(x => !jaFeitas.has(x.tipo)) || cand[0];
  return { tipo: prox.tipo, pergunta: cit + 'Entendi. E aí, ' + prox.pergunta.charAt(0).toLowerCase() + prox.pergunta.slice(1), ops: prox.ops };
}

// fix0050: a pergunta do jojos manda no tema. Posicionamento do vermelho
// responde VERMELHO primeiro (azul so contexto curto); desenho ele narra
// o desenho atual. Nunca repetir frase nem falar de outro assunto.
function temaPergunta(q) {
  const t = limpa(q, 300).toLowerCase();
  if (/posicionamento|posi[cç][aã]o|vermelho|\bred\b/.test(t)) return 'posicionamento-vermelho';
  if (/desenho|entendeu|o que (tu )?viu|viu do meu/.test(t)) return 'desenho';
  if (/parede/.test(t)) return 'parede';
  if (/chut|finaliz/.test(t)) return 'chute';
  if (/pass|tabela|tocar/.test(t)) return 'passe';
  if (/gk azul|goleiro azul/.test(t)) return 'gk-azul';
  return 'geral';
}
function explicaPosicionamentoVermelho(L, cena) {
  const a = cena.a;
  const pares = [[0,1],[0,2],[1,2]].map(([i,j]) => ({ i, j, d: dist(a[i], a[j]) }));
  const colados = pares.filter(x => x.d < 90);
  const largura = Math.max(...a.map(p => p[1])) - Math.min(...a.map(p => p[1]));
  const profundidade = Math.max(...a.map(p => p[0])) - Math.min(...a.map(p => p[0]));
  const partes = ['Falando do vermelho primeiro: GK ' + onde(a[0]) + ', VL ' + onde(a[1]) + ' e PV ' + onde(a[2]) + '.'];
  if (colados.length) partes.push('Tem gente colada: ' + colados.map(x => NM[x.i] + ' e ' + NM[x.j]).join(', ') + ' — aí um passe só marca os dois, falta abrir espaço entre eles.');
  else partes.push('Ninguém tá colado em ninguém, o espaçamento entre os três tá respirando.');
  partes.push(largura > 180 ? 'Na largura eles ocupam bem o campo, tem linha de passe pros dois lados.'
    : 'Na largura eles tão estreitos, quase na mesma faixa — abrir um pra cima e outro pra baixo ajuda.');
  partes.push(profundidade > 180 ? 'Na profundidade também tá escalonado, não estão todos na mesma linha.'
    : 'Na profundidade eles tão quase na mesma linha, falta um ficar atrás pra cobertura e outro espetar na frente.');
  partes.push(L.dono === 0 ? 'O GK tá com a bola atrás de todo mundo, então a saída dele é quem manda no posicionamento.' : L.cobertura ? 'Atrás do dono da bola tem cobertura, se perder não fica vendido.'
    : 'Atrás do dono da bola não tem cobertura: se perder aí, fica vendido.');
  partes.push('O azul entra só nisso: ele tá ' + perto(L.pressao) + ' do ' + NM[L.dono] + ', então o vermelho mais livre pra sair é o ' + NM[L.livre.i] + ' ' + L.livre.lado + '.');
  const bom = !colados.length && largura > 140 && profundidade > 140;
  partes.push(bom ? 'No geral: posicionamento do vermelho tá bom. Tu concorda ou mexeria alguém?'
                   : 'No geral: dá pra melhorar o posicionamento do vermelho. Tu mexeria quem primeiro?');
  return partes.join(' ');
}
function explicaDesenho(L, acoes) {
  const partes = [];
  if (acoes && acoes.length) {
    partes.push('Vi teu desenho sim. Na ordem: ' + acoes.map(x => semCoordenada(x, 60)).join(', depois ') + '.');
    const txt = acoes.join(' ').toLowerCase();
    if (txt.includes('corre')) partes.push('O movimento sem bola é quem abre o espaço antes do passe chegar.');
    if (txt.includes('pass')) partes.push('O passe tira a bola da pressão e deixa quem recebe de frente pra decidir.');
    if (txt.includes('chut')) partes.push('O chute fecha a jogada enquanto o GK azul ainda tá se ajeitando.');
    if (txt.includes('parede')) partes.push('A parede entra como terceiro homem pra bola voltar em ângulo melhor.');
  } else {
    partes.push('Ainda não tem desenho marcado pra eu ler. Marca a jogada no campo que eu falo o que vi, passo a passo.');
  }
  partes.push('Entendi a ideia. Onde tu acha que eu posso ter lido errado?');
  return partes.join(' ');
}
function explica(L, acoes, perguntaJojos, cena) {
  const tema = temaPergunta(perguntaJojos);
  if (tema === 'posicionamento-vermelho' && cena) return explicaPosicionamentoVermelho(L, cena);
  if (tema === 'desenho') return explicaDesenho(L, acoes);
  const partes = [];
  partes.push('Fiz isso lendo a cena assim: ' + leitura(L, acoes) + '.');
  if (tema === 'parede') partes.push(L.parede || (acoes||[]).join(' ').toLowerCase().includes('parede')
    ? 'A parede entrava como terceiro homem: a bola bate e volta num ângulo que o azul não espera.'
    : 'Nessa cena a parede não era o caminho: o companheiro livre já dava a saída limpa.');
  else if (tema === 'chute') partes.push(L.gkForaCentro
    ? 'O chute fazia sentido porque o GK azul tava fora do centro, tinha canto aberto.'
    : 'O chute era a janela que tinha, mesmo com o GK azul bem posto.');
  else if (tema === 'passe') partes.push('O passe era pra tirar a bola de onde o azul tava ' + perto(L.pressao) + ' e botar no ' + NM[L.livre.i] + ', que tava mais livre ' + L.livre.lado + '.');
  else if (tema === 'gk-azul') partes.push(L.gkForaCentro
    ? 'O GK azul tava fora do centro do gol, então atacar o canto aberto era a leitura.'
    : 'O GK azul tava bem posto no centro, por isso a ideia era puxar ele antes de finalizar.');
  else {
    if (L.pressao < 110) partes.push('O azul tava ' + perto(L.pressao) + ' do ' + NM[L.dono] + ', então a primeira ideia era não perder a bola ali, porque atrás ' + (L.cobertura ? 'tinha cobertura, mas o contra-ataque vinha rápido' : 'não tinha ninguém cobrindo') + '.');
    partes.push('O ' + NM[L.livre.i] + ' era quem tava mais livre, então o caminho natural era sair por ele ' + L.livre.lado + '.');
  }
  partes.push('Se tu faria diferente, me diz onde: é aí que eu mais aprendo.');
  return partes.join(' ');
}
function opsDaExplicacao(tema) {
  if (tema === 'posicionamento-vermelho') return ['Tá bom assim', 'Abrir mais a largura', 'Falta cobertura atrás', 'Eu mexeria o VL'];
  if (tema === 'desenho') return ['Entendeu tudo', 'Leu errado um passo', 'Faltou ver o movimento', 'Outro desenho agora'];
  return ['Entendi, faz sentido', 'Não concordo', 'Isso eu não faria', 'Outro cenário'];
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


// ---- fix0200: le o desenho inteiro (ordem, quem pra quem, pra onde) ----
const AZ = ['GK azul', 'VL azul', 'PV azul'];
function lugar(x, y) {
  const v = y < -170 ? 'perto da parede de cima' : y > 170 ? 'perto da parede de baixo'
    : y < -60 ? 'na parte de cima' : y > 60 ? 'na parte de baixo' : 'no meio';
  const h = x < -150 ? ', mais pra esquerda' : x > 150 ? ', mais pra direita' : '';
  return v + h;
}
function distSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}
function lerDesenho(cena, brutos) {
  const pos = cena.a.map(p => p.slice()); let bola = cena.b.slice();
  const ok = n => Number.isInteger(n) && n >= 0 && n < 3;
  const passos = [], riscos = [], bons = [];
  for (const l of (Array.isArray(brutos) ? brutos.slice(0, 12) : [])) {
    if (!l || !ok(l.de) || !Number.isFinite(l.x) || !Number.isFinite(l.y)) continue;
    const alvo = [l.x, l.y], quem = NM[l.de];
    if (l.t === 'corre' || l.t === 'carrega') {
      const carrega = l.t === 'carrega';
      passos.push({ t: l.t, quem, texto: quem + (carrega ? ' leva a bola pra ' : ' corre sem bola pra ') + 'um ponto ' + lugar(l.x, l.y) });
      pos[l.de] = alvo; if (carrega) bola = alvo;
    } else if (l.t === 'passe') {
      let para = ok(l.para) && l.para !== l.de ? l.para : null;
      if (para === null) {
        const c = [0, 1, 2].filter(i => i !== l.de).map(i => [i, dist(pos[i], alvo)]).sort((a, b) => a[1] - b[1]);
        if (c[0][1] < 150) para = c[0][0];
      }
      const frente = l.x > bola[0] + 40 ? 'pra frente' : l.x < bola[0] - 40 ? 'pra trás' : 'de lado';
      const nome = para === null ? 'no espaço' : 'pro ' + NM[para];
      passos.push({ t: 'passe', quem, para: para === null ? '' : NM[para], frente,
        texto: quem + ' passou ' + nome + ' ' + frente + ', ' + lugar(l.x, l.y) });
      const meio = cena.d.map((q, i) => [i, distSeg(q, bola, alvo)]).sort((a, b) => a[1] - b[1])[0];
      const chega = cena.d.map(q => dist(q, alvo)).sort((a, b) => a - b)[0];
      if (meio[1] < 45) riscos.push({ tipo: 'linha', txt: 'o ' + AZ[meio[0]] + ' tá no caminho do passe ' + nome });
      else if (chega < 70) riscos.push({ tipo: 'chegada', txt: 'a bola ' + nome + ' chega com azul em cima' });
      else if (meio[1] > 90) bons.push('o passe ' + nome + ' sai com a linha limpa');
      bola = alvo; if (para !== null) pos[para] = alvo;
    } else if (l.t === 'chute') {
      const gk = distSeg(cena.d[0], bola, alvo);
      passos.push({ t: 'chute', quem, texto: quem + ' chuta ' + (l.y < -15 ? 'no canto de cima' : l.y > 15 ? 'no canto de baixo' : 'no meio do gol') });
      if (gk < 50) riscos.push({ tipo: 'chute', txt: 'o chute passa em cima de onde o GK azul tá agora' });
      else bons.push('o chute sai longe de onde o GK azul tá agora');
    }
  }
  return { passos, riscos, bons };
}
function duvidasDoDesenho(D) {
  return D.passos.map((p, i) => {
    const tipo = 'passo-' + (i + 1) + '-' + p.t, n = 'No passo ' + (i + 1) + ', ';
    if (p.t === 'passe') return { tipo, força: 99 - i,
      pergunta: n + p.texto + '. Esse passe ' + p.frente + ' era pra sair da pressão ou pra preparar o próximo?',
      ops: ['Sair da pressão', 'Preparar o próximo', 'Puxar o azul e abrir espaço', (p.para ? 'O ' + p.para + ' era o único livre' : 'Era pra alguém correr nela')] };
    if (p.t === 'corre') return { tipo, força: 94 - i,
      pergunta: n + p.texto + '. Essa corrida é pra receber ou só pra arrastar o marcador?',
      ops: ['É pra receber', 'É pra arrastar o azul', 'É cobertura', 'É pro rebote'] };
    if (p.t === 'carrega') return { tipo, força: 92 - i,
      pergunta: n + p.texto + '. Por que levar a bola em vez de soltar logo?',
      ops: ['Pra atrair o azul', 'Pra abrir ângulo', 'Pra esperar o companheiro', 'Não tinha passe ainda'] };
    return { tipo, força: 96 - i, pergunta: n + p.texto + '. Por que bater aí e não tocar mais uma?',
      ops: ['O canto tava aberto', 'Pra pegar de surpresa', 'Se tocasse o azul fechava', 'Pra buscar o rebote'] };
  });
}
// reserva da "outra duvida": leitura de posicao da propria cena
function duvidasDaCena(L, cena) {
  const azul = i => perto(Math.min(...cena.d.map(q => dist(cena.a[i], q))));
  const c = [0, 1, 2].filter(i => i !== L.dono).map(i => ({ tipo: 'posicao-' + NM[i], força: 40 - i,
    pergunta: 'O ' + NM[i] + ' tá ' + lugar(cena.a[i][0], cena.a[i][1]) + ', com o azul ' + azul(i) + '. O que tu quer dele nesse lance?',
    ops: ['Receber o passe', 'Arrastar marcador', 'Ficar de cobertura', 'Esperar o rebote'] }));
  c.push({ tipo: 'primeiro-passo', força: 35, pergunta: 'A bola tá com o ' + NM[L.dono] + ' ' + lugar(cena.a[L.dono][0], cena.a[L.dono][1]) + '. Qual é o primeiro passo que tu faria daí?',
    ops: ['Passar logo', 'Levar a bola', 'Mexer alguém sem bola antes', 'Chutar direto'] });
  c.push({ tipo: 'perda', força: 30, pergunta: 'Se der errado e o azul roubar do ' + NM[L.dono] + ', quem tu quer voltando primeiro?',
    ops: ['O GK segura', 'O VL volta', 'O PV aperta na frente', 'Depende de onde perder'] });
  return c;
}
const narra = D => D.passos.map((p, i) => (i + 1) + ') ' + p.texto).join('\n');
function opiniaoDoDesenho(L, D) {
  if (!D.passos.length) return { resposta: 'Ainda não vejo desenho teu no campo, então não entendi jogada nenhuma. Desenha os passos e aperta de novo.', pergunta: '', ops: [], tipo: 'sem-desenho' };
  const r = D.riscos[0];
  const ultimo = D.passos[D.passos.length - 1];
  const favor = D.bons[0] || (D.passos.some(p => p.t === 'corre') ? 'tem gente se mexendo sem bola pra abrir espaço'
    : D.passos.length > 1 ? 'um passo puxa o outro' : 'é simples e rápida');
  const cuidado = r ? r.txt : ultimo.t !== 'chute' ? 'o desenho para antes do chute'
    : !L.cobertura && L.dono !== 0 ? 'não sobrou ninguém atrás se der errado' : 'o azul se mexe, e eu li ele parado onde tá agora';
  const veredito = D.riscos.length >= 2 ? 'Entendi, mas acho arriscada.' : r ? 'Entendi. Boa ideia, com um risco.' : 'Entendi. Achei boa.';
  const ops = r && r.tipo === 'linha' ? ['Concordo, ajusto esse passe', 'Discordo, o passe passa', 'Discordo, o azul sai antes', 'Muda um passo só']
    : r && r.tipo === 'chegada' ? ['Concordo, chega apertado', 'Discordo, dá tempo de soltar', 'É isca de propósito', 'Muda um passo só']
    : r ? ['Concordo, mudo o chute', 'Discordo, o GK azul sai dali', 'É pra pegar o rebote', 'Muda um passo só']
    : ['Concordo', 'Discordo, tá arriscada', 'Tinha caminho melhor', 'Muda um passo só'];
  return { resposta: 'Vi assim:\n' + narra(D) + '\n\n' + veredito + ' A favor: ' + favor + '. Cuidado: ' + cuidado + '.',
    pergunta: 'O que tu diz?', ops, tipo: 'opiniao-jogada' };
}
function fecho(botao, D, L) {
  const b = semCoordenada(botao, 80), r = D.riscos[0];
  const cuidado = r ? r.txt : 'o azul não fica parado como eu li';
  let t;
  if (/discordo.*arriscad/i.test(b)) t = 'Tu acha mais arriscada do que eu vi. Vou pesar mais o que acontece se perder essa bola.';
  else if (/discordo|errad|não concordo|isso eu n|leu errado|faltou/i.test(b)) t = 'Então tu vê diferente de mim. Minha trava era que ' + cuidado + '; guardo que pra ti isso não segura a jogada.';
  else if (/concordo|certo|faz sentido|entendi|entendeu tudo|tá bom/i.test(b)) t = 'Fechado, batemos na mesma leitura. O ponto que eu levo: ' + cuidado + '.';
  else if (/muda|mexeria|abrir|falta|caminho melhor/i.test(b)) t = 'Boa, é ajuste e não jogada nova. Quando tu mudar o desenho eu leio de novo.';
  else t = '“' + b + '”. Peguei: é essa a intenção que eu vou ligar nessa cena quando aparecer parecida.';
  return t + ' Por mim essa conversa tá fechada.';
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
  if (body.modo === 'pensamento-criacao') {
    const temas=(Array.isArray(body.temas)?body.temas:[]).slice(0,2).map(x=>semCoordenada(x,40)).filter(Boolean);
    const temaTxt=temas.length?temas.join(' + '):'a jogada';
    const desenhoTxt3=acoes.length?acoes.map(x=>semCoordenada(x,60)).join(', depois '):'cena montada, plano ainda guardado';
    const risco=L.pressao<90?'azul colado no '+NM[L.dono]:(!L.cobertura&&L.dono!==0?'sem cobertura atrás':NM[L.marcado.i]+' marcado de perto');
    return json(200,{fonte:'thor-livre-servidor',modelo:'geração-local-sem-api',leitura:leitura(L,acoes),
      resposta:'Criei '+temaTxt+' porque quero testar minha maior dificuldade aí. Meu pensamento: bola com o '+NM[L.dono]+', azul '+perto(L.pressao)+' dele, e o '+NM[L.livre.i]+' livre '+L.livre.lado+'. Montei assim pra ver se saio da pressão sem perder a bola. Desenho: '+desenhoTxt3+'. Onde acho que posso errar: '+risco+'. Me ensina: meu pensamento tá certo?',
      pergunta:'Meu pensamento tá certo ou tu faria diferente?',
      ops:['Pensamento certo','Errado: sai pelo livre','Errado: segura mais','Errado: usa a parede'],tipo:'pensamento-criacao'});
  }
  const D = lerDesenho(cena, body.lances);
  const base = { fonte: 'thor-livre-servidor', modelo: 'geração-local-sem-api', versao: 'fix0200', leitura: leitura(L, acoes) };
  if (body.modo === 'opiniao-jogada') return json(200, { ...base, ...opiniaoDoDesenho(L, D) });
  if (body.modo === 'fecho') return json(200, { ...base, resposta: fecho(body.pergunta, D, L), ops: [], tipo: 'fecho' });
  if (body.modo === 'duvida-jogada') {
    const feitas = new Set((Array.isArray(body.feitas) ? body.feitas : []).map(x => limpa(x, 40)));
    const prox = [...duvidasDoDesenho(D), ...candidatos(L, acoes.length >= 2 ? [] : acoes, seed), ...duvidasDaCena(L, cena)]
      .sort((x, y) => y.força - x.força).find(x => !feitas.has(x.tipo));
    if (!prox) return json(200, { ...base, acabou: true, resposta: '', ops: [], tipo: '',
      pergunta: 'Já perguntei tudo que eu vi nessa jogada. Muda o desenho ou escreve tu o que quer discutir.' });
    return json(200, { ...base, resposta: '', pergunta: prox.pergunta, ops: prox.ops, tipo: prox.tipo });
  }
  const modo = body.modo === 'pergunta-jojos' ? 'pergunta-jojos'
    : historico.some(h => h.de === 'jojos') ? 'followup' : 'dúvida';
  if (modo === 'pergunta-jojos') {
    return json(200, {
      fonte: 'thor-livre-servidor', modelo: 'geração-local-sem-api',
      leitura: leitura(L, acoes),
      resposta: temaPergunta(body.pergunta) === 'desenho' && D.passos.length
        ? 'Vi assim:\n' + narra(D) + '\nLi errado em algum passo?' : explica(L, acoes, body.pergunta, cena),
      pergunta: 'Tu concorda com essa leitura ou faria diferente?',
      ops: opsDaExplicacao(temaPergunta(body.pergunta)),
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

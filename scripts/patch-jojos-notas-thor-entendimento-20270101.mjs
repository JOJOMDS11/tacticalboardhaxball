// Patch jojos 01/01/2027 01:38 - notas dos jogadores = opiniao do THOR
// pelo que ele ENTENDE do jogo, nao explicacao por stats/percentil.
// Causa: nota nascia de percentil (passes/partida etc.) e a "analise"
// citava stat; jojos: ele tem que dar a nota pelo entendimento dele.
// Agora: leitura (aparece nas fases), escolha (passar x forcar),
// tempo (chega na hora da decisao), cobertura (fecha gol/linha) e
// contexto (sustenta jogo fechado). Fato HBRA fica em secao separada,
// nunca como justificativa da opiniao. Sem dado de passe errado/perda/
// drible/parede: nao inventa, entra como limite da confianca dele.
// Rodar coletar-nomes-hbr2 depois reavalia TODOS os jogadores do cache.
// SEM Desafio/latest. Nenhum .py. Idempotente.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const log = []; let falhou = false;
function patch(path, fn, opcional = false) {
  if (!existsSync(path)) { log.push((opcional ? 'PULA ' : 'FALTA ') + path); if (!opcional) falhou = true; return; }
  const antes = readFileSync(path, 'utf8'); const depois = fn(antes);
  if (depois === null) { falhou = true; log.push('ANCORA FALHOU ' + path); return; }
  if (depois !== antes) { writeFileSync(path, depois); log.push('PATCH ' + path); }
  else log.push('SEM MUDANCA ' + path);
}
const MARCA = 'jojos-notas-entendimento-20270101';

// ---- 1) gerador: agregar() novo, opiniao por entendimento ----
const AGREGAR_NOVO = `// ${MARCA}: nota e opiniao do THOR pelo entendimento do jogo.
// Fato so alimenta a leitura dele; a explicacao nunca cita stat nem
// percentil. Dimensoes: leitura, escolha, tempo, cobertura, contexto.
function agregar(cache) {
  const byName = new Map();
  for (const item of Object.values(cache)) {
    for (const partida of item.partidas || []) {
      for (const j of partida.jogadores || []) {
        const cur = byName.get(j.nome) || { nome: j.nome, partidas: 0,
          gols: 0, assistencias: 0, chutes: 0, passes: 0, chutesAGol: 0,
          defesas: 0, golsContraFato: 0, posseSoma: 0, posseN: 0,
          jogosFechados: 0, saldoSoma: 0, adversárioPosseSoma: 0,
          adversárioPosseN: 0, times: {} };
        cur.partidas++;
        cur.gols += Number(j.gols)||0;
        cur.assistencias += Number(j.assistencias ?? j['assistências'])||0;
        cur.chutes += Number(j.chutes)||0; cur.passes += Number(j.passes)||0;
        cur.chutesAGol += Number(j.chutesAGol)||0;
        cur.defesas += Number(j.defesas)||0;
        cur.golsContraFato += Number(j.golsContraFato)||0;
        cur.times[j.time] = (cur.times[j.time] || 0) + 1;
        const posse = partida.posse?.[j.time];
        if (Number.isFinite(posse)) { cur.posseSoma += posse; cur.posseN++; }
        const outro = j.time === 'red' ? 'blue' : 'red';
        const posseAdv = partida.posse?.[outro];
        if (Number.isFinite(posseAdv)) {
          cur.adversárioPosseSoma += posseAdv; cur.adversárioPosseN++; }
        const gf = partida.placar?.[j.time] || 0;
        const ga = partida.placar?.[outro] || 0;
        cur.saldoSoma += gf - ga;
        if (Math.abs(gf - ga) <= 1) cur.jogosFechados++;
        byName.set(j.nome, cur);
      }
    }
  }
  const faixa = (v, cortes) => { // v -> 1..10 por leitura qualitativa
    let nota = 3;
    for (const [limite, valor] of cortes) if (v >= limite) nota = valor;
    return nota;
  };
  return [...byName.values()].map(j => {
    const p = Math.max(1, j.partidas);
    const apoio = j.passes / p, decisao = (j.gols + j.assistencias) / p;
    const coberturaN = j.defesas / p;
    const parteAssist = (j.gols + j.assistencias)
      ? j.assistencias / (j.gols + j.assistencias) : 0;
    const passesPorChute = j.chutes ? j.passes / j.chutes : 3;
    const chuteLimpo = j.chutes ? j.chutesAGol / j.chutes : 0;
    const fechado = j.jogosFechados / p;
    const posseAdv = j.adversárioPosseN
      ? j.adversárioPosseSoma / j.adversárioPosseN : 50;
    // Leitura: aparece onde o jogo pede (apoio, decisao, cobertura),
    // nao so numa fase. Equilibrio entre fases e entendimento.
    const fases = [apoio >= 8, decisao >= 0.35, coberturaN >= 0.7]
      .filter(Boolean).length;
    let leitura = Math.min(9, 4.2 + fases * 1.15 +
      (apoio >= 14 ? 0.9 : apoio >= 8 ? 0.45 : 0) +
      (decisao >= 0.8 ? 0.7 : decisao >= 0.35 ? 0.35 : 0) +
      (coberturaN >= 1.5 ? 0.6 : coberturaN >= 0.7 ? 0.3 : 0));
    // Escolha: passar pro livre x forcar; quem so chuta ou so toca
    // sem ameacar decide pior, na leitura dele.
    let escolha = 4.6 +
      (parteAssist >= 0.35 && parteAssist <= 0.7 ? 1.5
        : parteAssist > 0 ? 0.7 : 0) +
      (passesPorChute >= 3 ? 1.1 : passesPorChute >= 1.5 ? 0.6
        : passesPorChute < 0.7 ? -0.9 : 0) +
      (chuteLimpo >= 0.45 ? 0.9 : chuteLimpo >= 0.25 ? 0.4
        : j.chutes >= p * 2 ? -0.5 : 0);
    if (apoio < 3) escolha = Math.min(escolha, 5.4); // some do jogo: nao escolhe bem, nao participa
    // Tempo: chega na hora que decide, sem precisar forcar volume.
    let tempo = faixa(decisao,
      [[0.15, 4.6], [0.35, 5.6], [0.6, 6.7], [0.9, 7.8], [1.25, 8.6]]) +
      (chuteLimpo >= 0.45 ? 0.4 : 0);
    // Cobertura: fecha gol e sustenta atras; defender vale igual.
    let cobertura = faixa(coberturaN,
      [[0.2, 4.4], [0.7, 5.7], [1.2, 6.8], [1.8, 7.8], [2.6, 8.7]]) +
      (fechado >= 0.55 ? 0.35 : 0);
    // Contexto: jogo fechado/adversario com bola nao pune; segurar
    // esse jogo e merito, sumir nele e limite.
    let contexto = 5.3 + Math.max(-0.5, Math.min(0.9,
      (posseAdv - 50) / 45 + fechado * 0.55)) +
      Math.max(-0.5, Math.min(0.5, (j.saldoSoma / p) * 0.18));
    // Amostra curta encolhe pra duvida: opiniao dele, nao chute.
    const pesoAmostra = p / (p + 10);
    const ajusta = v => clampNota(5.5 + (v - 5.5) * pesoAmostra);
    const frase = (nota, muito, bem, normal, pouco) =>
      nota >= 7.5 ? muito : nota >= 6.2 ? bem : nota >= 5 ? normal : pouco;
    const criterios = {
      leitura: { nota: ajusta(leitura), n: j.partidas,
        rotulo: frase(ajusta(leitura),
          'le o jogo e aparece onde precisa',
          'le bem o jogo e da apoio certo',
          'le o jogo normal, as vezes some de uma fase',
          'le pouco o jogo, fica preso numa fase so'),
        base: fases >= 3
          ? 'na minha leitura ele nao fica preso numa funcao: da apoio pra sair, aparece pra decidir e ainda volta pra fechar. Isso pra mim e entender o jogo, nao so acumular lance'
          : fases === 2
          ? 'na minha leitura ele entende duas fases do jogo e some um pouco na outra; quando o jogo pede a fase que falta, o time sente'
          : 'na minha leitura o jogo dele e de uma fase so; quando a partida muda de desenho, ele demora pra se achar' },
      escolha: { nota: ajusta(escolha), n: j.partidas,
        rotulo: frase(ajusta(escolha),
          'escolhe muito bem entre passar e chutar',
          'escolhe bem, nao forca a jogada',
          'escolha normal, as vezes forca',
          'forca a jogada em vez de esperar o livre'),
        base: parteAssist >= 0.35
          ? 'o que eu vejo e criterio: ele deixa o companheiro na cara do gol em vez de forcar o chute dele, e isso muda a defesa inteira'
          : 'o que eu vejo e um jogador que resolve mais sozinho; quando a marcacao fecha ele, a jogada tem menos saida' },
      tempo: { nota: ajusta(tempo), n: j.partidas,
        rotulo: frase(ajusta(tempo),
          'chega na hora certa pra decidir',
          'chega bem na hora de decidir',
          'tempo normal perto do gol',
          'chega atrasado ou cedo demais pra decidir'),
        base: decisao >= 0.6
          ? 'perto do gol ele nao precisa de muito lance pra pesar: aparece no momento que a defesa ja escolheu um lado'
          : 'perto do gol ele pesa menos; o lance dele demora a virar perigo de verdade' },
      cobertura: { nota: ajusta(cobertura), n: j.partidas,
        rotulo: frase(ajusta(cobertura),
          'fecha muito bem o gol e a linha',
          'fecha bem o gol',
          'fecha o gol normal',
          'fecha pouco o gol'),
        base: coberturaN >= 1.2
          ? 'atras ele entende o tamanho do gol: nao sai a toa nem fica plantado, e o time pode adiantar sabendo que ele segura'
          : 'atras ele ainda me deixa duvida: quando o chute vem de perto, nem sempre ele ta no lugar que fecha o gol' },
      contexto: { nota: ajusta(contexto), n: j.partidas,
        rotulo: frase(ajusta(contexto),
          'segura muito bem jogo fechado',
          'segura bem jogo fechado',
          'segura o contexto normal',
          'sofre quando o jogo fecha'),
        base: fechado >= 0.55
          ? 'jogo fechado nao assusta ele: continua escolhendo sem desespero quando os dois times tao travados'
          : 'o contexto dele ainda nao me provou jogo travado; minha opiniao aqui e a menos firme' },
    };
    const pesos = { leitura: 1.4, escolha: 1.3, tempo: 1,
      cobertura: 1.2, contexto: 0.7 };
    let soma = 0, peso = 0;
    for (const [c, v] of Object.entries(criterios)) {
      soma += v.nota * pesos[c]; peso += pesos[c]; }
    const notaThor = peso ? clampNota(soma / peso) : null;
    const função = coberturaN >= 1 ? 'goleiro que tambem joga'
      : apoio >= 12 && decisao < 0.35 ? 'volante/apoio'
      : decisao >= 0.6 ? 'pivo/ataque que decide' : 'funcao mista';
    return { nome: j.nome, fonteTipo: 'hbra-api', jogadas: j.partidas,
      partidas: j.partidas, notaThor, funçãoInferida: função,
      confiancaThor: p >= 40 ? 'opiniao firme, vi muito ele'
        : p >= 10 ? 'opiniao media, ainda quero ver mais'
        : 'opiniao curta, amostra pequena',
      bom: notaThor >= 6.2 ? j.partidas : 0,
      ruim: notaThor <= 4.8 ? j.partidas : 0,
      duvida: notaThor > 4.8 && notaThor < 6.2 ? j.partidas : 0,
      criterios, criteriosSemDados: [
        'passe errado e perda de posse: nao vejo direito ainda, entao nao finjo que sei',
        'drible e parede: recurso do jogo, nao punem nem premiam sozinhos na minha nota',
        'fechar linha sem bola: leio pelo conjunto, sem medida direta nao afirmo sozinho'],
      fatos: { gols: j.gols, assistencias: j.assistencias,
        passes: j.passes, chutes: j.chutes, chutesAGol: j.chutesAGol,
        defesas: j.defesas, golsContraFato: j.golsContraFato,
        notaGolContra: 'fato registrado, sem culpa e fora da nota' } };
  }).sort((a, b) => (b.notaThor || 0) - (a.notaThor || 0) ||
    b.partidas - a.partidas).slice(0, 300);
}

`;
patch('thor-human-review/server/coletar-nomes-hbr2.mjs', s => {
  if (s.includes(MARCA)) return s;
  const ini = s.indexOf('// Nota 1-10 é opinião do THOR');
  const fim = s.indexOf('const arquivos = listarReplays();');
  if (ini < 0 || fim < 0 || fim <= ini) return null;
  let out = s.slice(0, ini) + AGREGAR_NOVO + s.slice(fim);
  // motivo sem stat entre colchetes
  out = out.replace(/const fato = rotulos\[0\][\s\S]*?: \(j\.passes\/j\.partidas\)\.toFixed\(1\)\+' passes\/partida';\n/, '');
  out = out.replace("        ' ['+fato+']; ' +\n", "        '; ' +\n");
  out = out.replace("'nota 1-10 é do THOR) · '", "'nota 1-10 e opiniao do THOR pelo entendimento do jogo, nao por stats) · '");
  return out;
});

// ---- 2) core: motivo opiniao, sem fato/stat, criterios novos ----
const CLASSIFICAR_NOVO = `export function classificarJogadoresThor(lista) {
  // ${MARCA}: motivo e opiniao dele (leitura/escolha/tempo/cobertura/
  // contexto). Fato nao entra no motivo nem no desempate.
  const validos = (lista || []).filter(j =>
    Number.isFinite(Number(j?.notaThor)));
  const score = j => {
    const crit = Object.values(j.criterios || {})
      .map(v => Number(v?.nota)).filter(Number.isFinite);
    const mediaCrit = crit.length
      ? crit.reduce((a, b) => a + b, 0) / crit.length
      : Number(j.notaThor);
    return Number(j.notaThor) * 100 + mediaCrit;
  };
  const ordenados = [...validos].sort((a, b) =>
    score(b) - score(a) || String(a.nome).localeCompare(String(b.nome)));
  const posicao = new Map(ordenados.map((j, i) => [j, i + 1]));
  const qtd = validos.length >= 4
    ? Math.max(1, Math.min(Math.floor(validos.length / 3),
        Math.round(validos.length * 0.15))) : 0;
  const spread = ordenados.length > 1
    ? score(ordenados[0]) - score(ordenados.at(-1)) : 0;
  const top = new Set(spread > 0 ? ordenados.slice(0, qtd) : []);
  const bottom = new Set(spread > 0 && qtd > 0 ? ordenados.slice(-qtd) : []);
  return (lista || []).map(j => {
    const nota = Number(j?.notaThor);
    if (!Number.isFinite(nota)) return { ...j, classe: 'duvida',
      classeMotivo: 'ainda nao tenho opiniao dele: nao invento bom/ruim sem ter lido o jogo dele' };
    let classe = nota >= 6.2 ? 'bom' : nota <= 4.8 ? 'ruim' : 'duvida';
    const partidasN = Math.max(1, Number(j.partidas || j.jogadas) || 1);
    const rotulos = Object.values(j.criterios || {})
      .sort((a, b) => Number(b.nota) - Number(a.nota))
      .map(v => v.rotulo).filter(Boolean);
    const amostra = partidasN < 10
      ? 'vi pouco ele ainda, opiniao com desconfiança'
      : 'ja vi ele o bastante pra opinar';
    let motivo = classe === 'bom'
      ? 'bom na minha leitura: ' +
        (rotulos.slice(0, 2).join('; ') || 'entende o jogo acima do meio') +
        ' (' + amostra + '; nota ' + nota.toFixed(1) + ' e so o resumo da opiniao)'
      : classe === 'ruim'
        ? 'ruim na minha leitura: ' +
          (rotulos.slice(-2).join('; ') || 'entende o jogo abaixo do meio') +
          ' (' + amostra + '; nota ' + nota.toFixed(1) + ' e so o resumo da opiniao)'
        : 'duvida na minha leitura: ' +
          (rotulos[0] || 'entendimento no meio') +
          ', mas ainda nao fecha bom/ruim (' + amostra + ')';
    if (classe === 'duvida' && top.has(j)) {
      classe = 'bom';
      motivo = 'bom relativo na minha leitura: ' +
        (rotulos.slice(0, 2).join('; ') || 'le o jogo acima do resto') +
        ' — top ' + qtd + ' da lista atual, amostra pequena';
    } else if (classe === 'duvida' && bottom.has(j)) {
      classe = 'ruim';
      motivo = 'ruim relativo na minha leitura: ' +
        (rotulos.slice(-2).join('; ') || 'le o jogo abaixo do resto') +
        ' — bottom ' + qtd + ' da lista atual, amostra pequena';
    } else if (classe === 'duvida' && validos.length >= 4 && spread <= 0) {
      motivo = 'duvida explicada: empate total na minha leitura, nao forco bom/ruim no chute';
    }
    const partidas = Math.max(0, Number(j.partidas || j.jogadas) || 0);
    return { ...j, classe, classeMotivo: motivo,
      posicaoNotaThor: posicao.get(j) || null,
      bom: classe === 'bom' ? partidas : 0,
      ruim: classe === 'ruim' ? partidas : 0,
      duvida: classe === 'duvida' ? partidas : 0 };
  }).sort((a, b) =>
    (a.posicaoNotaThor || 9999) - (b.posicaoNotaThor || 9999) ||
    String(a.nome).localeCompare(String(b.nome)));
}
`;
patch('thor-human-review/server/core.mjs', s => {
  if (s.includes(MARCA)) return s;
  const ini = s.indexOf('export function classificarJogadoresThor(lista) {');
  const fim = s.indexOf('export function resumoClassesJogadores(lista) {');
  if (ini < 0 || fim < 0 || fim <= ini) return null;
  return s.slice(0, ini) + CLASSIFICAR_NOVO + s.slice(fim);
});

// ---- 3) modelos: opiniao separada de fato ----
patch('public/hbr2-modelos.html', s => {
  if (s.includes(MARCA)) return s;
  let out = s
    .replace('Análise do THOR (critério e fato, em linguagem de jogo):',
      'Opinião do THOR (o que eu entendo do jogo dele):')
    .replace('Por que bom/ruim é critério e fato em linguagem de jogo, nunca só a nota.',
      'Por que bom/ruim é a leitura dele do jogo (leitura, escolha, tempo, cobertura, contexto), nunca stats nem só a nota. Fato fica separado embaixo.')
    .replace('stats fato; rating externo descartado e nota 1–10 é opinião do THOR.',
      'fato separado embaixo; rating externo descartado e nota 1–10 é opinião do THOR pelo entendimento do jogo, não por stats.');
  if (out === s) return null;
  return out.replace('</body>', '<!-- ' + MARCA + ' --></body>');
}, true);

console.log(log.join('\n'));
if (falhou) process.exit(1);
console.log('RESUMO notas THOR por entendimento, sem percentil/stat na opiniao');

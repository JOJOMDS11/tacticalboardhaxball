// THOR mente free (sem preset) — jojos 02/01/2027.
// Sem IA ao vivo: a cabeca pontua alternativas reais da cena, a duvida e a
// incerteza entre as duas melhores, e a fala sai crua em lingua de jogo.
// Nada de frase pronta, coordenada, ID ou JSON na cara do avaliador.
export const MENTE_FREE = 'free1236';

const PRESET_BOTOES = new Set([
  'concordo', 'discordo', 'concordo em parte', 'discordo, tá arriscada',
  'discordo, ta arriscada', 'tinha caminho melhor', 'muda um passo só',
  'muda um passo so', 'parcialmente', 'não entendi', 'nao entendi',
  'bom', 'ruim', 'dúvida mesmo', 'duvida mesmo', 'as duas têm erro',
  'as duas tem erro', 'não dá pra escolher', 'nao da pra escolher'
]);

// Frases de molde conhecidas: saem, o fato que estava junto fica.
const FRASES_MOLDE = [
  /anotei( essa| esse| aqui)?[.!]?/gi,
  /obrigado pelo feedback[.!]?/gi,
  /vou refletir sobre isso( na absorção| de madrugada)?[.!]?/gi,
  /lido no servidor pela posição e pelo desenho\.?\s*não é ia ao vivo\.?/gi,
  /não é ia ao vivo\.?/gi,
  /entendi\. achei boa\.?/gi,
  /o que tu diz\?/gi
];

export function filtroExpressivo(texto) {
  if (typeof texto !== 'string') return texto;
  let t = texto;
  // hash / ID longo
  t = t.replace(/\b[0-9a-f]{16,}\b/gi, '').replace(/\b(id|hash)[:\s]*[0-9a-f-]{8,}\b/gi, '');
  // coordenada crua: (605, 90), 605,90, x=605 y=90, GK 6059, VL 590
  t = t.replace(/\(\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*\)/g, '');
  t = t.replace(/\b[xy]\s*=\s*-?\d+(\.\d+)?/gi, '');
  t = t.replace(/\b(GK|VL|PV)\s+(azul\s+|vermelho\s+)?-?\d{2,}\b/g, '$1');
  t = t.replace(/\b-?\d{3,}\s*,\s*-?\d{2,}\b/g, '');
  // JSON cru vazado
  t = t.replace(/\{[^{}]*"(id|hash|posicao|position|x|y)"[^{}]*\}/gi, '');
  for (const re of FRASES_MOLDE) t = t.replace(re, '');
  return t.replace(/[ \t]{2,}/g, ' ').replace(/\s+([.,;:!?])/g, '$1')
    .replace(/^\s*[.,;:]\s*/gm, '').trim();
}

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
function posicao(p) {
  if (!p || typeof p !== 'object') return null;
  const x = num(p.x ?? p.posicao?.x ?? p.position?.x);
  const y = num(p.y ?? p.posicao?.y ?? p.position?.y);
  return x === null || y === null ? null : { x, y };
}
function papel(p, i) {
  const r = String(p?.papel || p?.role || p?.posicaoNome || '').toUpperCase();
  if (['GK', 'VL', 'PV'].includes(r)) return r;
  return ['GK', 'VL', 'PV'][i % 3];
}
function onde(p, bola) {
  if (!p) return '';
  const lado = bola && p.x > bola.x + 60 ? 'mais pra frente'
    : bola && p.x < bola.x - 60 ? 'mais pra trás' : 'na mesma altura da bola';
  const altura = p.y < 90 ? 'perto da parede de cima'
    : p.y > 180 ? 'perto da parede de baixo' : 'pelo meio';
  return `${altura}, ${lado}`;
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Alternativas reais da cena, pontuadas pela cabeca (linha de passe,
// pressao, cobertura, parede, desenho). Sem cena, nao inventa: devolve [].
export function alternativasDaCena(cena = {}) {
  const jogadores = Array.isArray(cena.jogadores) ? cena.jogadores
    : Array.isArray(cena.players) ? cena.players : [];
  const bola = posicao(cena.bola || cena.ball) || { x: 310, y: 135 };
  const nossos = [], azuis = [];
  jogadores.forEach((p, i) => {
    const xy = posicao(p); if (!xy) return;
    const item = { papel: papel(p, i), xy, nome: p.nome || p.name || null };
    (String(p.time || p.team || '').toLowerCase().includes('azul') || p.azul ? azuis : nossos).push(item);
  });
  const passos0 = Array.isArray(cena.passos) ? cena.passos
    : Array.isArray(cena.steps) ? cena.steps : [];
  if (!jogadores.length && !passos0.length && !cena.bola && !cena.ball) return [];
  const dono = nossos.length
    ? nossos.reduce((a, b) => (dist(a.xy, bola) <= dist(b.xy, bola) ? a : b)) : null;
  const pressao = azuis.length ? Math.min(...azuis.map(a => dist(a.xy, bola))) : 999;
  const opcoes = [];
  for (const alvo of nossos.filter(n => n !== dono)) {
    const marcador = azuis.length ? Math.min(...azuis.map(a => dist(a.xy, alvo.xy))) : 999;
    const livre = marcador > 90;
    const linha = azuis.some(a => {
      const d = Math.abs((alvo.xy.y - bola.y) * a.xy.x - (alvo.xy.x - bola.x) * a.xy.y
        + alvo.xy.x * bola.y - alvo.xy.y * bola.x) / Math.max(1, dist(bola, alvo.xy));
      return d < 26 && dist(a.xy, bola) < dist(bola, alvo.xy);
    });
    opcoes.push({
      id: `passar-${alvo.papel.toLowerCase()}`,
      rotulo: `passar pro ${alvo.papel} ${livre ? 'livre' : 'marcado'} ${onde(alvo.xy, bola)}`,
      nota: 50 + (livre ? 22 : -14) - (linha ? 20 : 0)
        + Math.max(-12, Math.min(12, (alvo.xy.x - bola.x) / 18)),
      motivo: linha ? 'a linha desse passe passa perto de azul'
        : livre ? 'ele tá livre pra receber' : 'ele recebe com azul colado'
    });
  }
  const parede = Math.min(bola.y, 270 - bola.y);
  opcoes.push({
    id: 'parede', rotulo: `usar a parede ${bola.y < 135 ? 'de cima' : 'de baixo'}`,
    nota: 46 + (parede < 55 ? 18 : -6) + (pressao < 70 ? 10 : 0),
    motivo: parede < 55 ? 'a parede tá perto e devolve a bola no espaço'
      : 'a parede tá longe, o passe volta torto'
  });
  opcoes.push({
    id: 'segurar', rotulo: pressao < 70 ? 'segurar e esperar o azul passar' : 'segurar e esperar abrir',
    nota: 44 + (pressao > 110 ? 14 : pressao < 55 ? -16 : 0),
    motivo: pressao < 55 ? 'tem azul em cima, segurar é pedir pra perder'
      : 'sem pressão, dá pra esperar o companheiro abrir'
  });
  if (bola.x > 430) opcoes.push({
    id: 'chutar', rotulo: 'chutar agora', nota: 48 + (bola.x - 430) / 8 - (pressao < 60 ? 14 : 0),
    motivo: pressao < 60 ? 'o chute sai com azul na frente' : 'tá perto do gol e com espaço'
  });
  const passos = Array.isArray(cena.passos) ? cena.passos
    : Array.isArray(cena.steps) ? cena.steps : [];
  if (passos.length) opcoes.push({
    id: 'desenho', rotulo: 'a jogada do desenho', nota: 52,
    motivo: passos.length > 1 ? 'o desenho mexe gente sem bola antes do passe'
      : 'o desenho para cedo, não vejo o fim'
  });
  return opcoes.sort((a, b) => b.nota - a.nota)
    .map(o => ({ ...o, nota: Math.round(o.nota * 10) / 10 }));
}

export function pensamento(cena = {}, { sistema = 'latest', pergunta = '' } = {}) {
  const alt = alternativasDaCena(cena);
  const leitura = (Array.isArray(cena.leitura) ? cena.leitura : [])
    .map(s => filtroExpressivo(String(s))).filter(Boolean);
  if (!alt.length) {
    return {
      mente: MENTE_FREE, sistema, pensamento:
        'Não li cena nenhuma aqui, então não invento opinião. Desenha ou abre a jogada que eu leio o mapa.',
      alternativas: [], incerteza: 1, botoes: [], nenhumaDessas: true, comentarioAberto: true
    };
  }
  const [a, b] = alt;
  const gap = b ? Math.abs(a.nota - b.nota) : 30;
  const incerteza = Math.max(0, Math.min(1, 1 - gap / 30));
  const trava = cena.azulSeMexe === false ? 'o azul se mexe e eu li ele parado'
    : !cena.temChute && sistema === 'latest' ? 'o desenho para antes do chute'
    : incerteza > 0.66 ? 'as duas saídas me puxam quase igual' : null;
  const partes = [];
  if (leitura.length) partes.push('Vi assim: ' + leitura.join(' '));
  if (pergunta) partes.push(`Tu perguntou: “${filtroExpressivo(pergunta)}”`);
  partes.push(b
    ? `Entre ${a.rotulo} e ${b.rotulo}, prefiro ${a.rotulo} — ${a.motivo}. Mas ${b.rotulo} me puxa: ${b.motivo}.`
    : `Só vejo uma saída de verdade: ${a.rotulo} — ${a.motivo}.`);
  if (trava) partes.push(`O que me trava: ${trava}.`);
  return {
    mente: MENTE_FREE, sistema, pensamento: filtroExpressivo(partes.join(' ')),
    alternativas: alt.slice(0, 4), incerteza: Math.round(incerteza * 100) / 100,
    botoes: alt.slice(0, 3).map(o => ({ id: o.id, rotulo: o.rotulo })),
    nenhumaDessas: true, comentarioAberto: true
  };
}

// Diario cru: so fato e mudanca que entraram, sem emocao inventada.
export function diarioCru(fatos = {}) {
  const linhas = [];
  const conta = (rotulo, v) => { if (typeof v === 'number' && v > 0) linhas.push(`${rotulo}: ${v}.`); };
  conta('Avaliações que li', fatos.avaliacoes);
  conta('Votos de bifurcação que li', fatos.bifurcacoes ?? fatos.votos);
  conta('Dúvidas do cofre que li', fatos.cofre ?? fatos.duvidas);
  conta('Replays novos na memória', fatos.replaysNovos ?? fatos.replays);
  conta('Retrucadas que li', fatos.retrucadas);
  for (const o of (Array.isArray(fatos.opinioes) ? fatos.opinioes : []).slice(0, 8)) {
    const t = filtroExpressivo(String(o?.texto || o || ''));
    if (t) linhas.push(t.endsWith('.') ? t : t + '.');
  }
  for (const m of (Array.isArray(fatos.mudancas) ? fatos.mudancas : []).slice(0, 8)) {
    const t = filtroExpressivo(String(m?.texto || m || ''));
    if (t) linhas.push('Mudou em mim: ' + (t.endsWith('.') ? t : t + '.'));
  }
  if (typeof fatos.concordancia === 'number')
    linhas.push(`Concordei com os avaliadores em ${Math.round(fatos.concordancia)}% do que deu pra comparar.`);
  return linhas.length ? linhas.join('\n')
    : 'Sem fato novo pra contar hoje. Não invento diário.';
}

// Inbox cru: reconstrói do lance/escolha que vieram, sem frase de molde.
export function inboxCru(msg = {}) {
  const cena = msg.cena || msg.scene || {};
  const p = pensamento(cena, { sistema: msg.sistema || 'inbox' });
  const escolha = filtroExpressivo(String(msg.escolha || msg.voto || ''));
  const cabeca = escolha ? `Tu foste de ${escolha}. ` : '';
  return filtroExpressivo(cabeca + p.pensamento);
}

const ehPreset = rotulo => PRESET_BOTOES.has(String(rotulo || '').trim().toLowerCase());

// Filtro da API: tira preset/coordenada/ID de qualquer resposta, em todos
// os sistemas, sem mexer em numero, voto, nota ou recibo.
export function filtrarRespostaApi(caminho = '', dados) {
  if (Array.isArray(dados)) {
    const rotulos = dados.map(d => (typeof d === 'string' ? d : d?.rotulo || d?.label || d?.texto));
    if (rotulos.length && rotulos.every(r => r && ehPreset(r))) {
      // Grupo so de preset vira botao da mente + nenhuma dessas.
      return [{ id: 'mente', rotulo: 'o que a cabeça dele comparou nesta jogada' },
        { id: 'nenhuma-dessas', rotulo: 'Nenhuma dessas' }];
    }
    return dados.map(d => filtrarRespostaApi(caminho, d));
  }
  if (dados && typeof dados === 'object') {
    const saida = {};
    for (const [k, v] of Object.entries(dados)) {
      if (/^(id|hash|posicao|position|x|y)$/i.test(k) && typeof v !== 'object') { saida[k] = v; continue; }
      saida[k] = filtrarRespostaApi(caminho, v);
    }
    if (Array.isArray(saida.botoes) && !saida.botoes.some(b => /nenhuma/i.test(b?.rotulo || b || '')))
      saida.botoes = [...saida.botoes, { id: 'nenhuma-dessas', rotulo: 'Nenhuma dessas' }];
    return saida;
  }
  if (typeof dados === 'string') return filtroExpressivo(dados);
  return dados;
}

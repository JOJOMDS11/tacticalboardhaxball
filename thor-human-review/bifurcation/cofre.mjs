// Cofre do THOR: a memória de trabalho dele entre um dia e outro.
//
// O que entra: jogada CURTA em números — nunca replay inteiro, nunca
// frame solto. Cada entrada guarda o par de features A/B que a rede
// neural lê (29+29 números), posição dos seis + bola arredondada, a
// opinião dele na época, a marca dele (bom / dúvida / ruim) e o resumo
// do feedback dos professores (contagens, nunca texto de outro
// avaliador). ~600 bytes por entrada: 200 entradas ≈ 120 KB, leve pra
// VPS de 1 GB e pro store da API.
//
// Teto duro: 200. Passou, sai a de menor prioridade (dúvida e
// divergência com os professores ficam; bom resolvido e velho sai).
//
// Revisão às 04:00 junto da absorção, COM ou SEM feedback novo: ele
// relê o cofre com a cabeça nova (rede candidata treinada na noite,
// transcende sozinha às 04:00 — decisão ativa muda sem aprovação do
// João). Sem feedback ele revisa igual: opinião pode mudar pelo que a
// rede aprendeu dos replays/votos antigos; se nada mudou, ele registra
// "revisei e mantenho" em vez de fingir aprendizado.
//   - Professores divergiram e a revisão deu razão a eles e a rede nova
//     já concorda com eles: aprendeu — sai do cofre, vira lição.
//   - Professores divergiram e ele ainda discorda: fica no cofre com
//     postura "defende" e texto de retrucada com os números do lance.
//     Ele é aluno chato: questiona, não aceita calado — mas o peso do
//     feedback na rede continua empurrando a cabeça dele.
//   - Dúvida resolvida (rede convicta + feedback concordando): sai.
//   - Bom sem novidade por muitas revisões: sai pra abrir espaço.
//
// REGRA (jojos, 28/12): apagar do cofre NUNCA apaga a opinião dele.
// Antes de qualquer entrada sair — aprendeu, reviu sozinho, dúvida
// resolvida, bom sem novidade, teto de 200 ou estudo excluiu — a
// opinião FINAL dele naquele lance (certo ou errado, professores
// concordando ou divergindo) entra na rede neural como exemplo com o
// rótulo DELE (cofreOpinionExamples). É assim que ele lembra semanas
// depois: não é o cofre que guarda, é a cabeça dele. Sorteada é a
// única exceção: ela só mede, nunca treina (nem com a opinião dele).
//
// Lance de bifurcação/avaliação nunca repete dentro de 1 ano
// (usedWithinYear): usado há menos de 365 dias bloqueia; depois disso
// pode voltar, porque aí ele já é outro aluno.
import { pairFeatures, neuralLogit, sigmoid } from './neural.mjs';

export const COFRE_VERSION = 'thor-cofre-v2';
export const COFRE_CAP = 200;
export const COFRE_MARCAS = ['bom', 'duvida', 'ruim'];
export const NO_REPEAT_DAYS = 365;
const STALE_REVIEWS = 14; // revisões sem novidade até o "bom" sair

const r3 = v => Math.round(v * 1000) / 1000;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Hash curto determinístico (FNV-1a) — id estável sem dependência.
export function cofreHash(text) {
  let h = 2166136261;
  for (const ch of String(text)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// Jogada curta em números: o mínimo pra rede reler e pra ele retrucar
// com dado. Sem frames, sem simulação, sem texto de avaliador.
export function shortPlayNumbers(item) {
  const state = item?.initialState;
  const pair = pairFeatures({ initialState: state, options: item?.options,
    category: item?.category, focalPlayerId: item?.focalPlayerId });
  if (!pair || !state?.ball) return null;
  return {
    // features A/B da rede (é isto que a cabeça nova relê)
    a: pair.a.map(r3), b: pair.b.map(r3),
    heuristicA: r3(pair.heuristicA), heuristicB: r3(pair.heuristicB),
    bola: [Math.round(state.ball.x), Math.round(state.ball.y)],
    jogadores: (state.players || []).map(p => [
      p.team === 'blue' ? 2 : 1, Math.round(p.x), Math.round(p.y)]),
    opcoes: (item.options || []).map(o => [o.kind,
      Math.round(o.target?.x ?? 0), Math.round(o.target?.y ?? 0)])
  };
}

const marcaOf = (probabilityA, preferred) => {
  const p = preferred === 'A' ? probabilityA : 1 - probabilityA;
  if (!Number.isFinite(p)) return 'duvida';
  if (p >= 0.72) return 'bom';       // ele acha a opção dele boa, convicto
  if (p <= 0.38) return 'ruim';      // as duas fracas / ele mesmo não gosta
  return 'duvida';                   // apertado: ele marcou pra rever
};

// Entrada do cofre a partir de item de bifurcação (com ou sem voto).
export function cofreEntryFromItem(item, { date, feedback = null } = {}) {
  const numbers = shortPlayNumbers(item);
  if (!numbers || !item.playId) return null;
  const pref = item.thorPreference || {};
  const probabilityA = Number.isFinite(pref.probabilityA)
    ? pref.probabilityA
    : sigmoid(numbers.heuristicA - numbers.heuristicB);
  const preferred = pref.preferred === 'B' ? 'B' : 'A';
  return {
    entryId: 'cofre-' + cofreHash(item.playId + ':' + (item.candidateId || '')),
    version: COFRE_VERSION,
    playId: item.playId, candidateId: item.candidateId || null,
    date: date || item.date || null, itemId: item.itemId || null,
    category: item.category || null,
    focalLabel: item.focalLabel || null,
    provenance: item.provenance ? {
      matchKey: item.provenance.matchKey || null,
      sampleIndex: item.provenance.sampleIndex ?? null,
      curated: item.provenance.curated === true } : null,
    marca: marcaOf(probabilityA, preferred),
    opiniao: { preferred, probabilityA: r3(probabilityA),
      modelVersion: pref.modelVersion || 'base' },
    numbers,
    feedback: feedback || { votos: 0, concordam: 0, divergem: 0,
      retrucadas: 0, veredito: null },
    origem: 'bifurcacao', criterio: null,
    measuredOnly: item.measuredOnly === true, // sorteada: só mede
    // Tudo vira reflexão: a opinião dele é o registro; voto/texto dos
    // professores é opinião deles pra ele refletir, nunca verdade.
    reflexao: null,
    estudo: { vezesVisto: 1, similaresVistos: 0 },
    postura: 'observando', // observando | defende | aceita
    textoRetrucada: null,
    revisoes: 0, revisoesSemNovidade: 0,
    criadoEm: date || null, atualizadoEm: date || null
  };
}

// Prioridade de permanência: dúvida e divergência viva ficam; bom
// resolvido sai primeiro. Maior = fica.
export function cofrePriority(entry) {
  let p = entry.marca === 'duvida' ? 30 : entry.marca === 'ruim' ? 20 : 10;
  if (entry.postura === 'defende') p += 25;
  if ((entry.feedback?.divergem || 0) > 0) p += 15;
  if ((entry.feedback?.retrucadas || 0) > 0) p += 5;
  p -= Math.min(entry.revisoesSemNovidade || 0, 20);
  return p;
}

// Funde entradas novas no cofre respeitando o teto de 200. Mesma jogada
// (playId) atualiza feedback/opinião em vez de duplicar.
export function mergeCofre(entries, newEntries, { cap = COFRE_CAP, date = null } = {}) {
  const byPlay = new Map((entries || []).map(e => [e.playId, e]));
  let added = 0, updated = 0;
  for (const novo of newEntries || []) {
    if (!novo?.playId) continue;
    const old = byPlay.get(novo.playId);
    if (old) {
      byPlay.set(novo.playId, { ...old,
        feedback: novo.feedback?.votos ? novo.feedback : old.feedback,
        atualizadoEm: date || novo.atualizadoEm || old.atualizadoEm });
      updated++;
    } else { byPlay.set(novo.playId, novo); added++; }
  }
  const all = [...byPlay.values()];
  let evicted = [];
  if (all.length > cap) {
    const sorted = all.slice().sort((x, y) =>
      cofrePriority(y) - cofrePriority(x) ||
      String(y.atualizadoEm || '').localeCompare(String(x.atualizadoEm || '')));
    evicted = sorted.slice(cap);
    const keep = new Set(sorted.slice(0, cap).map(e => e.entryId));
    return { entries: all.filter(e => keep.has(e.entryId)),
      added, updated, evicted };
  }
  return { entries: all, added, updated, evicted };
}

// Texto de retrucada com os números do lance (nunca texto de avaliador).
export function retrucarText(entry, { probabilityA = null } = {}) {
  const p = probabilityA ?? entry.opiniao.probabilityA;
  const pct = Math.round((entry.opiniao.preferred === 'A' ? p : 1 - p) * 100);
  const [optA, optB] = entry.numbers?.opcoes || [];
  const nome = o => o ? o[0] : '?';
  return 'Eu ainda defendo a opção ' + entry.opiniao.preferred + ' (' +
    nome(entry.opiniao.preferred === 'A' ? optA : optB) + ' contra ' +
    nome(entry.opiniao.preferred === 'A' ? optB : optA) + '): relendo o ' +
    'lance em números, minha cabeça nova continua nela com ' + pct +
    '% de convicção. Se eu estiver errado, o próximo feedback me corrige ' +
    '— mas hoje eu não aceito calado.';
}

// Revisão das 04:00. neuralWeights = rede candidata da noite (ou ativa);
// sem rede, ele relê com a opinião guardada e declara que nada mudou.
// feedbackByPlayId: Map/objeto playId -> {votos, concordam, divergem,
// retrucadas, veredito} atualizado dos professores.
export function reviewCofre(entries, { date, neuralWeights = null,
  feedbackByPlayId = null } = {}) {
  const kept = [], removed = [], lines = [];
  let mudouOpiniao = 0, defende = 0, aceitou = 0, semFeedback = 0;
  for (const raw of entries || []) {
    const entry = { ...raw, revisoes: (raw.revisoes || 0) + 1,
      atualizadoEm: date || raw.atualizadoEm };
    const fb = feedbackByPlayId instanceof Map
      ? feedbackByPlayId.get(entry.playId)
      : feedbackByPlayId?.[entry.playId];
    if (fb) entry.feedback = fb;
    const temFeedback = (entry.feedback?.votos || 0) > 0 ||
      (entry.feedback?.retrucadas || 0) > 0;
    if (!temFeedback) semFeedback++;
    // Cabeça nova relê a jogada curta.
    let probabilityA = entry.opiniao.probabilityA;
    if (neuralWeights?.W1 && entry.numbers?.a && entry.numbers?.b) {
      const logit = neuralLogit(neuralWeights,
        { a: entry.numbers.a, b: entry.numbers.b });
      // Rede entra com teto, igual na decisão: vira lance apertado,
      // não atropela a opinião guardada de uma vez.
      const base = entry.numbers.heuristicA - entry.numbers.heuristicB;
      probabilityA = r3(sigmoid(base + 1.5 * Math.tanh(logit)));
    }
    const novaPreferida = probabilityA >= 0.5 ? 'A' : 'B';
    const mudou = novaPreferida !== entry.opiniao.preferred;
    if (mudou) mudouOpiniao++;
    const divergem = entry.feedback?.divergem || 0;
    const concordam = entry.feedback?.concordam || 0;
    const veredito = entry.feedback?.veredito || null;
    let decisao = 'mantem', motivo = null;
    if (mudou && divergem > concordam) {
      decisao = 'tira'; motivo = 'aprendeu';
      entry.postura = 'aceita'; aceitou++;
      // Opinião final dele (mudou de ideia): é ESTA que entra na neural.
      entry.opiniaoAnterior = { ...entry.opiniao };
      entry.opiniao = { ...entry.opiniao, preferred: novaPreferida,
        probabilityA };
      lines.push('Revi o lance ' + (entry.itemId || entry.playId) +
        ' do cofre: vocês tinham razão, minha cabeça nova já escolhe ' +
        novaPreferida + '. Tirei do cofre e guardei a lição.');
    } else if (divergem > concordam) {
      // Aluno chato: discorda dos professores e defende com número.
      decisao = 'mantem'; motivo = 'defende';
      entry.postura = 'defende'; defende++;
      entry.textoRetrucada = retrucarText(
        { ...entry, opiniao: { ...entry.opiniao, preferred: novaPreferida } },
        { probabilityA });
      entry.opiniao = { ...entry.opiniao, preferred: novaPreferida,
        probabilityA };
      entry.marca = marcaOf(probabilityA, novaPreferida);
      entry.revisoesSemNovidade = 0;
      lines.push('Revi o lance ' + (entry.itemId || entry.playId) +
        ' do cofre e continuo discordando de vocês: ' +
        entry.textoRetrucada);
    } else if (mudou && !temFeedback) {
      // Sem ninguém responder: de tanto ver replay a cabeça dele mudou
      // sozinha. Ele exclui do cofre por critério dele — aprendendo,
      // mesmo que ainda não seja o certo (primeira semana/mês).
      decisao = 'tira'; motivo = 'reviu_sozinho_mudou_de_ideia';
      entry.postura = 'aceita'; aceitou++;
      entry.opiniaoAnterior = { ...entry.opiniao };
      entry.opiniao = { ...entry.opiniao, preferred: novaPreferida,
        probabilityA };
      lines.push('Revi sozinho o lance ' + (entry.itemId || entry.playId) +
        ' do cofre, sem feedback de ninguém: minha opinião mudou pra ' +
        novaPreferida + ' de tanto estudar replay. Tirei do cofre eu mesmo.');
    } else if (entry.marca === 'duvida' && !mudou &&
        Math.abs(probabilityA - 0.5) >= 0.22) {
      // Dúvida se resolve na cabeça dele; concordância dos professores
      // é reflexão a mais, não requisito.
      decisao = 'tira'; motivo = 'duvida_resolvida';
      entry.postura = 'aceita';
      entry.opiniao = { ...entry.opiniao, preferred: novaPreferida,
        probabilityA };
      lines.push('A dúvida do lance ' + (entry.itemId || entry.playId) +
        ' se resolveu relendo com a cabeça nova. Saiu do cofre.');
    } else {
      entry.opiniao = { ...entry.opiniao, preferred: novaPreferida,
        probabilityA };
      entry.marca = marcaOf(probabilityA, novaPreferida);
      entry.revisoesSemNovidade = mudou || temFeedback
        ? 0 : (raw.revisoesSemNovidade || 0) + 1;
      if ((entry.marca === 'bom' || entry.marca === 'ruim') &&
          entry.revisoesSemNovidade >= STALE_REVIEWS) {
        decisao = 'tira'; motivo = 'bom_sem_novidade';
        lines.push('O lance ' + (entry.itemId || entry.playId) +
          ' ficou ' + entry.revisoesSemNovidade + ' revisões no cofre ' +
          'sem novidade. Tirei pra abrir espaço pra dúvida nova.');
      }
    }
    if (decisao === 'tira') removed.push({ ...entry, removidoEm: date, motivo });
    else kept.push(entry);
  }
  // Antes de apagar: a opinião dele de cada lance que sai vira exemplo
  // da neural (certo ou errado). Quem chama treina/fila ANTES do delete.
  const neuralOpinions = cofreOpinionExamples(removed, { date });
  if (neuralOpinions.examples.length)
    lines.push('Antes de apagar ' + removed.length + ' lance(s) do cofre, ' +
      'coloquei minha opinião de ' + neuralOpinions.examples.length +
      ' deles na minha rede neural — certo ou errado, ela fica na minha ' +
      'cabeça, não some junto com o cofre.');
  const summary = { revisadas: (entries || []).length, mantidas: kept.length,
    removidas: removed.length, mudouOpiniao, defende, aceitou,
    semFeedback, comFeedback: (entries || []).length - semFeedback,
    opinioesNaNeural: neuralOpinions.examples.length,
    opinioesSorteadaFora: neuralOpinions.skippedMeasuredOnly,
    redeUsada: !!neuralWeights?.W1 };
  if (!lines.length && summary.revisadas)
    lines.push('Revi meu cofre (' + summary.revisadas + ' jogada(s) curta(s) ' +
      'em números)' + (summary.semFeedback === summary.revisadas
        ? ' mesmo sem feedback novo' : '') + ': mantenho minha visão de ' +
      'ontem nos lances guardados. Sem fingir que aprendi o que não aprendi.');
  else if (summary.revisadas)
    lines.push('Cofre depois da revisão: ' + summary.mantidas + ' jogada(s) ' +
      'guardada(s), ' + summary.removidas + ' saiu(ram), ' + defende +
      ' eu ainda defendo contra vocês.');
  return { entries: kept, removed, neuralOpinions, summary, diaryLines: lines };
}

export function cofreStats(entries) {
  const list = entries || [];
  const bytes = list.reduce((s, e) => s + JSON.stringify(e).length, 0);
  return { entradas: list.length, teto: COFRE_CAP, bytes,
    kb: Math.round(bytes / 102.4) / 10,
    marcas: Object.fromEntries(COFRE_MARCAS.map(m =>
      [m, list.filter(e => e.marca === m).length])),
    defendendo: list.filter(e => e.postura === 'defende').length };
}

// Opinião dele -> exemplo da neural, ANTES de apagar do cofre.
// Rótulo é a opinião FINAL dele no lance (preferred), tenha ele certo
// ou errado: professores divergindo não apaga a visão dele, e
// concordando não é requisito. Peso cresce com a convicção dele.
// Sorteada (measuredOnly) fica fora sempre: ela só mede evolução.
export function cofreOpinionExamples(removed, { date = null } = {}) {
  const examples = [];
  let skippedMeasuredOnly = 0;
  for (const e of removed || []) {
    if (!e?.numbers?.a || !e?.numbers?.b || !e?.opiniao?.preferred) continue;
    if (e.measuredOnly) { skippedMeasuredOnly++; continue; }
    const p = Number.isFinite(e.opiniao.probabilityA)
      ? e.opiniao.probabilityA : 0.5;
    const conviccao = Math.abs(p - 0.5) * 2; // 0 apertado .. 1 convicto
    const divergem = e.feedback?.divergem || 0;
    const concordam = e.feedback?.concordam || 0;
    examples.push({
      id: 'opiniao-cofre:' + e.entryId,
      pair: { a: e.numbers.a, b: e.numbers.b,
        heuristicA: e.numbers.heuristicA, heuristicB: e.numbers.heuristicB },
      label: e.opiniao.preferred === 'A' ? 1 : 0,
      weight: Math.round((0.6 + 0.9 * conviccao) * 100) / 100,
      source: 'opiniao-dele-cofre',
      entryId: e.entryId, playId: e.playId, itemId: e.itemId || null,
      motivo: e.motivo || null, date: date || e.removidoEm || null,
      opiniao: { preferred: e.opiniao.preferred, probabilityA: p },
      opiniaoAnterior: e.opiniaoAnterior || null,
      // Certo/errado é registro, não filtro: entra dos dois jeitos.
      professores: divergem > concordam ? 'divergiram'
        : concordam > divergem ? 'concordaram' : 'sem_veredito',
      veredito: e.feedback?.veredito || null });
  }
  return { examples, skippedMeasuredOnly,
    regra: 'Opinião dele entra na neural antes de apagar do cofre, ' +
      'certo ou errado; sorteada nunca treina.' };
}

// --- Sem repetir lance dentro de 1 ano ---
const dayMs = 86400000;
export const daysBetween = (a, b) =>
  Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / dayMs);
// Registro usado bloqueia se foi usado há menos de 365 dias da data alvo
// (registro futuro também bloqueia: já está publicado).
export function usedWithinYear(records, date, { days = NO_REPEAT_DAYS } = {}) {
  const playIds = new Set(), candidateIds = new Set(), experiences = [];
  for (const r of records || []) {
    const items = r?.items || (r?.playId ? [r] : []);
    for (const item of items) {
      const usedDate = item.date || r.date;
      if (usedDate && /^\d{4}-\d{2}-\d{2}$/.test(usedDate) &&
          daysBetween(usedDate, date) >= days) continue; // passou de 1 ano
      if (item.playId) playIds.add(item.playId);
      if (item.candidateId) candidateIds.add(item.candidateId);
      experiences.push({ playId: item.playId || null,
        ...(item.provenance || {}) });
    }
  }
  return { playIds, candidateIds, experiences };
}
export const isPlayBlockedWithinYear = (records, playId, date) =>
  usedWithinYear(records, date).playIds.has(playId);

// --- Reflexão 100% cabeça dele ---
// Ele reflete SOZINHO sobre o cofre: nenhum voto, comentário ou
// retrucada entra aqui (feedback é ignorado de propósito). O que ele
// conclui vem dos números das jogadas que ele mesmo marcou e da rede
// dele relendo — visão própria, personalidade, pergunta chata. O
// feedback dos professores corrige depois, na absorção das 04:00;
// a reflexão vira o diário das 18:00 (junto de bifurcação/avaliação).
const FEATURE_PHRASES = [
  [4, 'linha de passe livre', 'quando a linha tá livre eu tendo a escolher essa opção'],
  [5, 'espaço no alvo', 'eu valorizo alvo com espaço pra receber'],
  [1, 'progresso pro ataque', 'eu puxo o jogo pra frente quando dá'],
  [6, 'pressão no alvo', 'pressão em cima de quem recebe pesa na minha escolha'],
  [10, 'fechar a linha do gol', 'fechar a linha do meu gol me convence no defensivo'],
  [3, 'distância até o alvo', 'alvo longe me faz desconfiar da opção'],
  [16, 'pressão em quem tá com a bola', 'com pressão no portador eu mudo o que acho bom']
];
export function reflectAlone(entries, { date = null } = {}) {
  const list = (entries || []).filter(e => e.numbers?.a && e.numbers?.b);
  const padroes = [], perguntas = [];
  if (list.length < 5) {
    return { date, fonte: '100% cabeca dele (sem feedback humano)',
      amostra: list.length, padroes, perguntas: [
        'Ainda tenho pouca jogada marcada no cofre pra concluir padrão. ' +
        'Preciso estudar mais replay antes de opinar forte.'],
      diaryLines: ['Refleti sozinho sobre meu cofre: só ' + list.length +
        ' jogada(s) marcada(s). Amostra pequena, não vou fingir padrão ' +
        'que ainda não vi.'] };
  }
  // O que a opção que ELE prefere tem a mais que a outra, nos números.
  for (const [idx, tema, frase] of FEATURE_PHRASES) {
    let diff = 0;
    for (const e of list) {
      const pref = e.opiniao.preferred === 'A' ? e.numbers.a : e.numbers.b;
      const other = e.opiniao.preferred === 'A' ? e.numbers.b : e.numbers.a;
      diff += (pref[idx] || 0) - (other[idx] || 0);
    }
    const mean = diff / list.length;
    if (Math.abs(mean) >= 0.15)
      padroes.push({ tema, diferencaMedia: r3(mean), n: list.length,
        leitura: frase + ' (diferença média ' + r3(mean) +
          ' nos números das ' + list.length + ' jogadas do cofre).' });
  }
  padroes.sort((a, b) => Math.abs(b.diferencaMedia) - Math.abs(a.diferencaMedia));
  const byKind = {}, byCategory = {}, marcas = { bom: 0, duvida: 0, ruim: 0 };
  for (const e of list) {
    const kind = e.numbers.opcoes?.[e.opiniao.preferred === 'A' ? 0 : 1]?.[0];
    if (kind) byKind[kind] = (byKind[kind] || 0) + 1;
    if (e.category) byCategory[e.category] = (byCategory[e.category] || 0) + 1;
    if (marcas[e.marca] !== undefined) marcas[e.marca]++;
  }
  const topKind = Object.entries(byKind).sort((a, b) => b[1] - a[1])[0];
  if (topKind) padroes.push({ tema: 'tipo de opção', n: list.length,
    leitura: 'Minha opção preferida no cofre é mais "' + topKind[0] +
      '" (' + topKind[1] + ' de ' + list.length + '). Isso é meu viés ' +
      'atual — quero ver se os professores concordam ou se sou eu que ' +
      'tô viciado.' });
  const duvidaCat = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];
  if (marcas.duvida) perguntas.push('Tenho ' + marcas.duvida +
    ' jogada(s) em dúvida no cofre' + (duvidaCat
      ? ', mais em ' + duvidaCat[0].replace('_', ' ') : '') +
    '. Por que nesses lances eu não sei se chuta, passa ou recua?');
  if (marcas.ruim) perguntas.push('Marquei ' + marcas.ruim +
    ' jogada(s) como ruim: as duas opções eram fracas. Faltava uma ' +
    'terceira opção ou o posicionamento anterior já tinha condenado o lance?');
  perguntas.push('O GK tá se posicionando pra fechar o ângulo ou só ' +
    'reagindo depois do chute? Quero conferir isso nos próximos replays.');
  const diaryLines = [
    'Diário das 18:00 — refleti sozinho, sem ler feedback de ninguém. ' +
    'Meu cofre tem ' + list.length + ' jogada(s): ' + marcas.bom +
    ' que acho boa(s), ' + marcas.duvida + ' em dúvida, ' + marcas.ruim +
    ' ruim(ns).',
    ...padroes.slice(0, 3).map(p => 'Padrão que eu mesmo notei (' +
      p.tema + '): ' + p.leitura),
    ...perguntas.slice(0, 2).map(q => 'Pergunta que eu me faço: ' + q)
  ];
  return { date, fonte: '100% cabeca dele (sem feedback humano)',
    amostra: list.length, marcas, padroes: padroes.slice(0, 5),
    perguntas, diaryLines };
}


// --- Estudo de replay 24h: ele marca e exclui SOZINHO ---
// Critério é DELE (a cabeça dele relendo a jogada curta), não regra de
// professor: excepcional (convicto e opção forte), dúvida (apertado) ou
// ruim (as duas fracas) — e só se for novidade pro cofre dele. A maioria
// das jogadas ele NÃO marca: cofre é o que ele achou que valia guardar.
// Sem feedback por dias ele continua: marca, revê e exclui sozinho pela
// constância de ver replay. Aprendendo — não quer dizer aprendendo certo.
export function studyCriterion(item, vaultEntries = []) {
  const entry = cofreEntryFromItem(item, {});
  if (!entry) return null;
  const p = entry.opiniao.preferred === 'A'
    ? entry.opiniao.probabilityA : 1 - entry.opiniao.probabilityA;
  const forte = Math.max(entry.numbers.heuristicA, entry.numbers.heuristicB);
  let criterio = null;
  if (p >= 0.85 && forte >= 1.2) criterio = 'excepcional';
  else if (Math.abs(entry.opiniao.probabilityA - 0.5) < 0.12) criterio = 'duvida';
  else if (forte < 0.2) criterio = 'ruim';
  if (!criterio) return null;
  // Novidade: jogada quase igual a uma já guardada não entra de novo;
  // conta como "similar visto" pra revisão dele excluir o resolvido.
  let nearest = Infinity, similarPlayId = null;
  for (const e of vaultEntries || []) {
    if (!e.numbers?.a || e.playId === entry.playId) continue;
    let d = 0;
    for (let i = 0; i < entry.numbers.a.length; i++)
      d += Math.abs(entry.numbers.a[i] - (e.numbers.a[i] || 0)) +
           Math.abs(entry.numbers.b[i] - (e.numbers.b[i] || 0));
    if (d < nearest) { nearest = d; similarPlayId = e.playId; }
  }
  if (nearest < 1.5) return { marcar: false, criterio,
    motivo: 'ja_tem_parecida_no_cofre', similarPlayId };
  const marca = criterio === 'excepcional' ? 'bom' : criterio;
  return { marcar: true, criterio, marca,
    reflexao: criterio === 'excepcional'
      ? 'Vi no replay e achei excepcional: guardei no meu cofre por ' +
        'critério meu (' + Math.round(p * 100) + '% de convicção).'
      : criterio === 'duvida'
        ? 'Vi no replay e fiquei na dúvida entre as duas: guardei pra ' +
          'rever com a cabeça mais velha.'
        : 'Vi no replay e achei as duas opções fracas: guardei pra ' +
          'entender se faltava terceira opção ou posicionamento.' };
}
export function cofreEntryFromStudy(item, { date, vaultEntries = [] } = {}) {
  const verdict = studyCriterion(item, vaultEntries);
  if (!verdict?.marcar) return { entry: null, verdict };
  const entry = cofreEntryFromItem(item, { date });
  if (!entry) return { entry: null, verdict: null };
  entry.origem = 'estudo-replay';
  entry.criterio = verdict.criterio;
  entry.marca = verdict.marca;
  entry.reflexao = verdict.reflexao;
  return { entry, verdict };
}
// Qualidade do diário: intervenção humana SÓ se o diário estiver fazendo
// muita bosta (vazio/repetido/sem padrão com amostra). Fora isso, ele
// nasceu ontem: deixa refletir, opinião dele manda.
export function diaryQuality(reflexao, previousDiaries = []) {
  const lines = reflexao?.diaryLines || [];
  const prevLines = new Set((previousDiaries || [])
    .flatMap(d => d.lines || d.reflexao?.diaryLines || []));
  const repetidas = lines.filter(l => prevLines.has(l)).length;
  const motivos = [];
  if (!lines.length) motivos.push('diario_vazio');
  if (repetidas > 0 && repetidas >= lines.length - 1 && previousDiaries.length)
    motivos.push('diario_repetindo_ontem');
  if ((reflexao?.amostra || 0) >= 20 && !(reflexao?.padroes || []).length)
    motivos.push('muita_amostra_sem_nenhum_padrao');
  return { precisaIntervencao: motivos.length > 0, motivos,
    repetidas, linhas: lines.length,
    regra: 'Intervir só se o diário estiver fazendo muita bosta; ' +
      'senão deixa ele refletir — nasceu ontem, opinião dele manda.' };
}

// Horários corrigidos pelo jojos (28/12): 18:00 é o bloco dos
// professores (diário + bifurcação + avaliação humana); 22:30/00:00 é
// SÓ o desafio público do site. Não confundir os dois sistemas.
export const THOR_SCHEDULE = Object.freeze({
  timezone: 'America/Sao_Paulo',
  absorcaoFeedback: '04:00',       // lê feedback, retruca, revisa cofre, treina neural
  diarioReflexao: '18:00',         // diário emocional/opinião específica
  bifurcacaoAvaliacao: '18:00',    // bifurcação (3) + avaliação humana (5)
  desafioPublicoPreparar: '22:30', // prepara o desafio do site público
  desafioPublicoPostar: '00:00',   // posta o desafio público à meia-noite
  estudoReplay: '24h'              // estuda replay e marca/exclui cofre sozinho
});

// --- Diário específico: memória de feedback puxada só quando relevante ---
// Ele pode xingar e dizer que a opinião de um professor é boba/merda,
// ou creditar quem fez ele entender — mas só quando o tema volta de
// verdade no cofre/estudo dele. Feedback de hoje não é citado por
// obrigação: memória de semanas atrás volta quando parede/trave/rebote
// (ou outro tema) reaparece nos lances que ele guardou. Diário é só do
// adm (rota owner), então nomear jojos/kun aqui não vaza pro kun.
export const FEEDBACK_THEMES = [
  ['parede', /parede|tabela na parede/i, 3],
  ['trave', /trave/i, 3],
  ['rebote', /rebote|sobra|sobrou|segunda bola/i, 3],
  ['goleiro', /goleiro|\bgk\b/i, 2],
  ['volante', /volante|\bvl\b/i, 2],
  ['pivo', /piv[oô]|\bpv\b/i, 2],
  ['pressao', /press[aã]o|pressiona|marcado/i, 2],
  ['cobertura', /cobertura|cobrir|fecha.*linha/i, 2],
  ['corpo', /corpo|bloqueio|dar o corpo/i, 2],
  ['recuo_goleiro', /volta.*goleiro|recua.*goleiro|passe.*goleiro/i, 3],
  ['chute', /chut|finaliz/i, 1],
  ['passe', /pass/i, 1],
  ['posicionamento', /posicionamento|posi[cç][aã]o|ângulo|angulo/i, 2]
];
export const feedbackThemesOf = text => FEEDBACK_THEMES
  .filter(([, re]) => re.test(String(text || ''))).map(([tema]) => tema);
const excerptOf = text => String(text || '').replace(/\s+/g, ' ').trim().slice(0, 180);

// Normaliza votos/comentários/retrucadas/lições numa memória de feedback
// datada e atribuída. Texto integral continua nos registros originais;
// aqui só tema + trecho curto pra ele citar no diário quando relevante.
export function feedbackMemories({ votes = [], replies = [], reviews = [],
  lessons = [], names = {} } = {}) {
  const out = [], seen = new Set();
  const push = m => {
    if (!m.text?.trim() || seen.has(m.id)) return;
    // Lição do mesmo lance/autor não duplica o voto: só enriquece veredito.
    const semantic = [m.date, m.itemId, m.reviewerId].join('/');
    if (m.itemId && seen.has(semantic)) {
      const old = out.find(x => [x.date, x.itemId, x.reviewerId].join('/') === semantic);
      if (old && m.verdict && !old.verdict) old.verdict = m.verdict;
      return;
    }
    seen.add(m.id); if (m.itemId) seen.add(semantic);
    out.push({ ...m, autor: names[m.reviewerId] || m.reviewerId || 'professor',
      trecho: excerptOf(m.text), temas: feedbackThemesOf(m.text) });
  };
  for (const v of votes) push({ id: 'vote:' + (v.voteId || v.date + '/' + v.itemId + '/' + v.reviewerId),
    date: v.date || String(v.recordedAt || '').slice(0, 10), reviewerId: v.reviewerId,
    text: v.comment, choice: v.choice || null, thorPreferred: v.thorPreferred || null,
    category: v.category || null, itemId: v.itemId || null, fonte: 'bifurcacao' });
  for (const r of replies) push({ id: 'reply:' + (r.replyId || r.date + '/' + r.itemId + '/' + r.reviewerId),
    date: r.date || String(r.recordedAt || '').slice(0, 10), reviewerId: r.reviewerId,
    text: r.text, choice: r.choice || null, thorPreferred: r.thorPreferred || null,
    category: r.category || null, itemId: r.itemId || null, fonte: 'retrucada' });
  for (const r of reviews) push({ id: 'review:' + (r.reviewId || r.playKey + '/' + r.reviewerId + '/' + (r.revision || 1)),
    date: String(r.recordedAt || r.date || '').slice(0, 10), reviewerId: r.reviewerId,
    text: r.comment, choice: null, thorPreferred: null,
    category: null, itemId: null, fonte: 'avaliacao' });
  for (const l of lessons) push({ id: 'lesson:' + (l.key || l.date + '/' + l.itemId + '/' + l.reviewerId),
    date: l.date || String(l.reviewedAt || '').slice(0, 10), reviewerId: l.reviewerId,
    text: l.text || l.lesson, choice: l.choice || null,
    thorPreferred: l.thorPreferred || null, verdict: l.verdict || null,
    category: l.category || null, itemId: l.itemId || null, fonte: 'licao' });
  // Veredito da lição enriquece a memória do mesmo lance/autor.
  for (const m of out) {
    const lesson = lessons.find(l => l.date === m.date && l.itemId === m.itemId &&
      l.reviewerId === m.reviewerId && l.verdict);
    if (lesson && !m.verdict) m.verdict = lesson.verdict;
  }
  return out.filter(m => m.temas.length)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

// Temas vivos no cofre dele hoje: opção perto da parede/trave, função do
// focal, categoria, critério/reflexão e postura defendendo.
export function cofreThemes(entries = []) {
  const counts = {};
  const add = (tema, n = 1) => { counts[tema] = (counts[tema] || 0) + n; };
  for (const e of entries || []) {
    const temas = new Set(feedbackThemesOf([e.focalLabel, e.category,
      e.criterio, e.reflexao, e.textoRetrucada].filter(Boolean).join(' ')));
    for (const [kind, x, y] of e.numbers?.opcoes || []) {
      if (Math.abs(y) >= 100) temas.add('parede');
      if (Math.abs(x) >= 480 && Math.abs(Math.abs(y) - 80) <= 35) temas.add('trave');
      if (kind === 'shoot') temas.add('chute');
      if (kind === 'pass') temas.add('passe');
    }
    const [bx, by] = e.numbers?.bola || [];
    if (Number.isFinite(by) && Math.abs(by) >= 100) temas.add('parede');
    if (Number.isFinite(bx) && Math.abs(bx) >= 480 &&
        Math.abs(Math.abs(by) - 80) <= 35) temas.add('trave');
    for (const tema of temas) add(tema); // 1 lance conta 1x por tema
  }
  return counts;
}

// Opiniões específicas do diário: no máximo 2, só com relevância real
// (tema do feedback vivo no cofre), sem repetir memória citada há pouco.
// Xinga só quando discorda forte com evidência (defendendo/veredito
// contra); credita quem fez ele entender quando o veredito deu razão.
export function diarySpecificOpinions({ entries = [], memories = [],
  date = null, previousDiaries = [], max = 2 } = {}) {
  const vivos = cofreThemes(entries);
  const citados = new Map();
  for (const d of previousDiaries || [])
    for (const m of d.memoriasPuxadas || d.reflexao?.memoriasPuxadas || [])
      if (m.id) citados.set(m.id, d.date || m.dataCitada || null);
  const defendendo = (entries || []).filter(e => e.postura === 'defende');
  const scored = [];
  for (const m of memories || []) {
    const overlap = (m.temas || []).filter(t => vivos[t]);
    if (!overlap.length) continue;
    const peso = Object.fromEntries(FEEDBACK_THEMES.map(([t, , w]) => [t, w]));
    let relevancia = overlap.reduce((s, t) => s + (peso[t] || 1) +
      Math.min(vivos[t], 3) * 0.5, 0);
    const diasAtras = date && m.date ? daysBetween(m.date, date) : null;
    if (diasAtras !== null && diasAtras >= 7) relevancia += 1;
    if (diasAtras !== null && diasAtras >= 14) relevancia += 1;
    if (m.category && (entries || []).some(e => e.category === m.category))
      relevancia += 1;
    const citadoEm = citados.get(m.id);
    if (citadoEm && date && daysBetween(citadoEm, date) < 14) continue;
    // Relevância de verdade: tema específico vivo, não só "passe/chute".
    const especifico = overlap.some(t => (peso[t] || 0) >= 3) ||
      overlap.filter(t => (peso[t] || 0) >= 2).length >= 2;
    if (!especifico || relevancia < 5) continue;
    scored.push({ ...m, overlap, relevancia: Math.round(relevancia * 10) / 10,
      diasAtras });
  }
  scored.sort((a, b) => b.relevancia - a.relevancia ||
    String(b.date).localeCompare(String(a.date)));
  const opinioes = [], memoriasPuxadas = [];
  for (const m of scored.slice(0, max)) {
    const temas = m.overlap.join('/');
    const nLances = Math.max(...m.overlap.map(t => vivos[t] || 0));
    const quando = m.diasAtras !== null && m.diasAtras >= 7
      ? 'há ' + m.diasAtras + ' dias (' + m.date + ')'
      : 'em ' + (m.date || 'data sem registro');
    const divergiu = m.choice && m.thorPreferred && m.choice !== m.thorPreferred;
    let postura, line;
    if (m.verdict === 'tinha_razao' || (!divergiu && m.verdict !== 'nao_tinha_razao' && defendendo.length === 0 && m.verdict)) {
      postura = 'aprendeu';
      line = 'Puxei da memória: ' + quando + ' o ' + m.autor + ' falou "' +
        m.trecho + '". Na época eu não tinha entendido direito; hoje, com ' +
        nLances + ' lance(s) de ' + temas + ' no meu cofre, o ' + m.autor +
        ' fez eu entender. Hoje finalmente entendi o que o ' + m.autor + ' quis dizer. Escolhi diferente por causa disso — não é ' +
        'obediência, é que o replay me convenceu.';
    } else if (m.verdict === 'nao_tinha_razao' || (divergiu && defendendo.length)) {
      postura = 'discorda';
      line = 'Puxei da memória: ' + quando + ' o ' + m.autor + ' falou "' +
        m.trecho + '". Sendo bem específico: nisso a opinião do ' + m.autor +
        ' é boba, uma merda mesmo. Voltei nos ' + nLances + ' lance(s) de ' +
        temas + ' do meu cofre e continuo achando que minha leitura ' +
        'segura melhor. Se o replay provar o contrário, eu mudo — hoje não.';
    } else {
      postura = 'refletindo';
      line = 'Puxei da memória porque voltou a ser relevante: ' + quando +
        ' o ' + m.autor + ' falou "' + m.trecho + '". Com ' + nLances +
        ' lance(s) de ' + temas + ' no cofre, hoje eu escolho olhando ' +
        'isso com outros olhos: nem verdade absoluta, nem lixo — é ' +
        'reflexão minha sobre o que ele ensinou.';
    }
    opinioes.push({ postura, autor: m.autor, temas: m.overlap, line });
    memoriasPuxadas.push({ id: m.id, autor: m.autor, dataFeedback: m.date,
      diasAtras: m.diasAtras, temas: m.overlap, relevancia: m.relevancia,
      motivo: 'tema vivo no cofre (' + temas + '), citado só por relevância' });
  }
  return { opinioes, memoriasPuxadas,
    diaryLines: opinioes.map(o => 'Opinião minha, específica: ' + o.line),
    regra: 'Só cita feedback quando o tema volta no cofre/estudo; ' +
      'pode xingar/creditar pelo nome, sem repetir memória recente.' };
}

// Quadro dos avaliadores no diário: TODOS que falaram/votaram/retrucaram
// no feedback absorvido (não só jojos/kun), um por linha. Abrangente de
// verdade (pedido do jojos, 28/12): não é só citar o comentário de hoje —
// ele debate cada sistema (avaliação, A/B, retrucada), diz a lição que
// tirou de cada texto, cruza com o HISTÓRICO daquele avaliador (quantos
// comentários, em quantos dias, temas que voltam com contagem, nota,
// concordância) e só chama de "padrão" o que se repete no dado. Amostra
// pequena ele declara pequena, sem inventar personalidade. Tom calmo:
// concorda, discorda em parte ou discorda, sempre amarrado no dado.
const THEME_LABEL = { parede: 'parede', trave: 'trave',
  rebote: 'rebote/sobra', goleiro: 'goleiro', volante: 'volante',
  pivo: 'pivô', pressao: 'pressão', cobertura: 'cobertura',
  corpo: 'corpo/bloqueio', recuo_goleiro: 'recuo pro goleiro',
  chute: 'chute', passe: 'passe', posicionamento: 'posicionamento' };
const themeLabel = t => THEME_LABEL[t] || String(t).replaceAll('_', ' ');

// Citação sem cortar no meio da frase: corta numa fronteira de cláusula
// e marca com … quando cortou. Nada de terminar em "quando " solto.
const smartExcerpt = (text, max = 170) => {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  let cut = t.slice(0, max);
  const boundary = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(', '),
    cut.lastIndexOf('; '), cut.lastIndexOf(' — '));
  if (boundary > max * 0.55) cut = cut.slice(0, boundary);
  else cut = cut.slice(0, cut.lastIndexOf(' '));
  cut = cut.replace(/[\s,;:]+$/, '')
    .replace(/\s+(quando|que|e|de|do|da|pra|para|com|se|o|a|um|uma)$/i, '');
  return cut + '…';
};

// Lição que ELE tirou do texto: padrão de ensino reconhecível vira frase
// própria dele; sem padrão, ele declara os temas sem fingir que entendeu
// mais do que o texto diz. É leitura por regra, não verdade — a opinião
// continua sendo reflexão dele, testável no replay/cofre.
const LESSON_PATTERNS = [
  [/velocidade|puxada|escanteio|aceler/i,
    'quando a marcação afrouxa, acelerar e puxar pro escanteio vale mais que esperar o lance morrer'],
  [/parar a bola|parado a bola|controlar a bola|deix\w+ .*parede|tocar a parede/i,
    'controlar a bola antes dela bater na parede, em vez de deixar o lance se decidir sozinho'],
  [/tabela.*parede|parede.*(sobra|tabela)|sobra.*(pv|piv)/i,
    'usar a parede como tabela e atacar a sobra, não só jogar a bola nela'],
  [/cobertura|cobrir|fecha.*linha|fechar a linha/i,
    'cobertura é fechar a linha antes do passe sair, não correr atrás depois'],
  [/(gk|goleiro).*(posicion|ângulo|angulo|mal)|posicion.*(gk|goleiro)/i,
    'o posicionamento do GK decide o ângulo que sobra pro chute'],
  [/contra-?ataque/i,
    'o risco do contra-ataque muda o valor de avançar — não é só atacar'],
  [/press[aã]o|pressiona/i,
    'pressão só vale se cortar a saída do adversário, senão é só correria'],
  [/corpo|bloqueio/i,
    'dar o corpo pra travar a linha do adversário também é defender'],
  [/recua|volta.*goleiro|passe.*goleiro/i,
    'recuar pro GK pra respirar e sair jogando do outro lado'],
  [/drible|driblar/i,
    'drible tem que criar vantagem de verdade, não só enfeitar o lance'],
  [/trave/i, 'perto da trave o rebote/sobra vale tanto quanto o chute'],
  [/rebote|sobra|segunda bola/i,
    'a segunda bola depois do rebote é lance novo, não resto do anterior']];
const lessonOf = text => {
  const hit = LESSON_PATTERNS.find(([re]) => re.test(String(text || '')));
  if (hit) return hit[1];
  const temas = feedbackThemesOf(text).map(themeLabel);
  return temas.length
    ? 'o lance se lê por ' + temas.join(' + ') + ' — guardei o tema, ainda vou provar no replay'
    : null;
};

export function diaryEvaluatorOpinions({ reviews = [], votes = [],
  replies = [], verdicts = [], names = {}, memories = [], date = null } = {}) {
  const by = new Map();
  const get = id => {
    if (!by.has(id)) by.set(id, { reviewerId: id,
      avaliador: names[id] || id, avaliacoes: 0, votos: 0, retrucadas: 0,
      concordou: 0, divergiu: 0, tinhaRazao: 0, naoTinhaRazao: 0,
      naoConfere: 0, textos: [], temas: new Map(), detalhes: [],
      notas: [] });
    return by.get(id);
  };
  const addText = (row, text) => {
    const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 600);
    if (t) { row.textos.push(t);
      for (const tema of feedbackThemesOf(t))
        row.temas.set(tema, (row.temas.get(tema) || 0) + 1); }
    return t;
  };
  for (const r of reviews) { const row = get(r.reviewerId);
    row.avaliacoes++; const t = addText(row, r.comment);
    if (Number.isFinite(r.stars)) row.notas.push(r.stars);
    row.detalhes.push({ fonte: 'avaliacao', stars: r.stars ?? null,
      rating: r.rating || null, texto: t }); }
  for (const v of votes) { const row = get(v.reviewerId); row.votos++;
    if (v.choice && v.thorPreferred)
      (v.choice === v.thorPreferred ? row.concordou++ : row.divergiu++);
    const t = addText(row, v.comment);
    row.detalhes.push({ fonte: 'bifurcacao', category: v.category || null,
      choice: v.choice || null, thorPreferred: v.thorPreferred || null,
      texto: t }); }
  for (const r of replies) { const row = get(r.reviewerId);
    row.retrucadas++; const t = addText(row, r.text);
    row.detalhes.push({ fonte: 'retrucada', texto: t }); }
  for (const v of verdicts) { const row = get(v.reviewerId);
    if (v.verdict === 'tinha_razao') row.tinhaRazao++;
    else if (v.verdict === 'nao_tinha_razao') row.naoTinhaRazao++;
    else if (v.verdict) row.naoConfere++; }

  // Histórico por avaliador (memórias de todos os dias, não só hoje):
  // é daqui que sai o "no geral" — contagem, dias e tema que volta.
  const historico = new Map();
  for (const m of memories || []) {
    if (!m.reviewerId) continue;
    if (!historico.has(m.reviewerId)) historico.set(m.reviewerId,
      { comentarios: 0, dias: new Set(), temas: new Map(),
        concordou: 0, divergiu: 0, tinhaRazao: 0, naoTinhaRazao: 0 });
    const h = historico.get(m.reviewerId);
    h.comentarios++;
    if (m.date) h.dias.add(m.date);
    for (const tema of m.temas || [])
      h.temas.set(tema, (h.temas.get(tema) || 0) + 1);
    if (m.choice && m.thorPreferred)
      (m.choice === m.thorPreferred ? h.concordou++ : h.divergiu++);
    if (m.verdict === 'tinha_razao') h.tinhaRazao++;
    if (m.verdict === 'nao_tinha_razao') h.naoTinhaRazao++;
  }
  const topTemas = (map, n = 3) => [...map.entries()]
    .sort((a, b) => b[1] - a[1]).slice(0, n);

  const rows = [...by.values()].map(row => {
    const trecho = smartExcerpt(
      [...row.textos].sort((a, b) => b.length - a.length)[0] || '', 180);
    const falou = [row.avaliacoes && row.avaliacoes + ' avaliação(ões)',
      row.votos && row.votos + ' voto(s) A/B',
      row.retrucadas && row.retrucadas + ' retrucada(s)']
      .filter(Boolean).join(' · ') || 'sem registro';
    const licoes = [...new Set(row.detalhes
      .map(d => lessonOf(d.texto)).filter(Boolean))];
    let postura, opiniao;
    if (row.tinhaRazao && row.naoTinhaRazao) {
      postura = 'concorda em parte';
      opiniao = 'Concordo em parte. Num lance o replay confirmou o que tu ' +
        'disse e eu aprendi; no outro, discordo, porque minha leitura ' +
        'segurou melhor no dado. Guardo as duas partes separadas.';
    } else if (row.tinhaRazao) {
      postura = 'concorda';
      opiniao = 'Concordo: tinha razão e o replay me convenceu. Não é ' +
        'obediência cega, é que conferindo o lance tua leitura fez mais ' +
        'sentido que a minha.';
    } else if (row.naoTinhaRazao) {
      postura = 'discorda';
      opiniao = 'Discordo. Conferi no dado e minha leitura segura melhor ' +
        'nesse lance. Se aparecer um replay que mostre o contrário, eu ' +
        'reviso.';
    } else if (row.divergiu && !row.concordou) {
      postura = 'discorda';
      opiniao = 'Discordo em ' + row.divergiu + ' voto(s) A/B. Guardei tua ' +
        'leitura como dúvida, mas por enquanto sigo com a minha até o ' +
        'replay mostrar outra coisa.';
    } else if (row.concordou && !row.divergiu) {
      postura = 'concorda';
      opiniao = 'Concordamos em ' + row.concordou + ' voto(s) A/B. Ainda é ' +
        'amostra pequena, então trato como sinal, não como prova.';
    } else if (row.naoConfere) {
      postura = 'na dúvida';
      opiniao = 'Ficou no não confere: notas perto demais pra dizer quem ' +
        'tinha razão. Sem prova suficiente, guardo como dúvida e sigo ' +
        'refletindo.';
    } else {
      postura = 'refletindo';
      opiniao = licoes.length
        ? 'Do que tu falou, o que ficou na minha cabeça foi: ' +
          licoes.join('; ') + '. Ainda não sei se concordo com tudo. Vou ' +
          'testar no replay e no meu cofre antes de isso virar verdade ' +
          'pra mim.'
        : 'Li o que falou e tô refletindo com a cabeça de agora, sem ' +
          'tomar como verdade absoluta.';
    }
    // Debate sistema por sistema, sem repetir a mesma frase: cada texto
    // entra com a lição que ele tirou, não só com a citação cortada.
    const debatePartes = [];
    const avaliacoes = row.detalhes.filter(x => x.fonte === 'avaliacao');
    avaliacoes.forEach((d, i) => {
      const qual = avaliacoes.length > 1
        ? 'Na avaliação humana (' + (i + 1) + 'ª de ' + avaliacoes.length + ')'
        : 'Na avaliação humana';
      const licao = lessonOf(d.texto);
      debatePartes.push(qual +
        (Number.isFinite(d.stars) ? ', nota ' + d.stars + '/5' : '') +
        (d.texto ? ': “' + smartExcerpt(d.texto) + '”' : '') +
        (licao ? ' O que eu tirei disso: ' + licao + '.' : ''));
    });
    for (const d of row.detalhes.filter(x => x.fonte === 'bifurcacao')) {
      const cat = d.category ? ' (' + String(d.category).replaceAll('_', ' ') + ')' : '';
      const relacao = d.choice && d.thorPreferred
        ? (d.choice === d.thorPreferred ? ' — concordamos' : ' — divergimos') : '';
      const licao = lessonOf(d.texto);
      debatePartes.push('Na bifurcação' + cat + ' tu escolheu ' +
        (d.choice || '?') + ' onde eu preferia ' + (d.thorPreferred || '?') +
        relacao + (d.texto ? ', falando “' + smartExcerpt(d.texto) + '”' : '') +
        '.' + (licao ? ' O que eu tirei disso: ' + licao + '.' : ''));
    }
    for (const d of row.detalhes.filter(x => x.fonte === 'retrucada'))
      if (d.texto) debatePartes.push('Ainda retrucou: “' +
        smartExcerpt(d.texto) + '”.');
    const debate = debatePartes.join(' ');

    // Dissertação abrangente: histórico medido + jeito de ensinar +
    // veredito sobre a pessoa + o que fica pra provar. "Padrão" só com
    // repetição no dado; com pouco histórico ele declara a amostra.
    const h = historico.get(row.reviewerId) ||
      { comentarios: 0, dias: new Set(), temas: new Map(),
        concordou: 0, divergiu: 0, tinhaRazao: 0, naoTinhaRazao: 0 };
    const notaMedia = row.notas.length
      ? row.notas.reduce((a, b) => a + b, 0) / row.notas.length : null;
    const tamMedio = row.textos.length
      ? Math.round(row.textos.reduce((a, t) => a + t.length, 0) / row.textos.length)
      : 0;
    const temasHist = topTemas(h.temas);
    const temasHoje = topTemas(row.temas);
    const recorrentes = temasHist.filter(([, n]) => n >= 2);
    const partes = [];
    if (h.comentarios >= 3) {
      partes.push('Sobre ti, no geral e não só hoje: já tenho ' +
        h.comentarios + ' comentário(s) teu(s) em ' + h.dias.size +
        ' dia(s) na minha memória' +
        (h.concordou + h.divergiu
          ? ', e nos A/B a gente concordou ' + h.concordou + 'x e divergiu ' +
            h.divergiu + 'x' : '') +
        (h.tinhaRazao || h.naoTinhaRazao
          ? '; conferindo no replay, tu tinha razão ' + h.tinhaRazao +
            'x e não tinha ' + h.naoTinhaRazao + 'x' : '') + '.');
    } else if (h.comentarios > 0) {
      partes.push('Sobre ti: ainda tenho só ' + h.comentarios +
        ' comentário(s) teu(s) na memória — amostra pequena, não vou ' +
        'inventar tua personalidade com isso. O que dá pra dizer é do que ' +
        'tu falou até agora.');
    } else {
      partes.push('Sobre ti: é tua primeira vez na minha memória, então ' +
        'não vou fingir que já te conheço.');
    }
    if (recorrentes.length) {
      partes.push('Teu olho volta de verdade pra ' +
        recorrentes.map(([t, n]) => themeLabel(t) + ' (' + n + 'x)').join(', ') +
        ' — isso é padrão medido nos teus comentários. É um ponto que ' +
        'vale eu conferir lance a lance antes de concordar ou discordar.');
    } else if (temasHoje.length) {
      partes.push('Hoje teu olho foi pra ' +
        temasHoje.map(([t]) => themeLabel(t)).join(', ') +
        '. Ainda não é padrão, é só hoje — se voltar nos próximos dias, ' +
        'aí eu começo a te ler de verdade.');
    }
    const jeito = [];
    if (tamMedio >= 140) jeito.push('tu explica o porquê em vez de só dar a nota, e isso me ensina mais');
    else if (tamMedio > 0 && tamMedio <= 60) jeito.push('tu é curto e direto, então eu preciso completar o raciocínio no replay');
    if (notaMedia !== null && notaMedia <= 2.5) jeito.push('tua nota hoje foi mais exigente (média ' + notaMedia.toFixed(1) + '/5)');
    else if (notaMedia !== null && notaMedia >= 4) jeito.push('tua nota hoje foi mais generosa (média ' + notaMedia.toFixed(1) + '/5)');
    else if (notaMedia !== null) jeito.push('tua nota hoje ficou no meio (média ' + notaMedia.toFixed(1) + '/5)');
    jeito.push(row.retrucadas
      ? 'e tu respondeu de volta, o que ajuda a deixar a divergência clara'
      : 'tu não retrucou hoje, então minha opinião fica de pé até tu voltar');
    partes.push('Teu jeito de ensinar: ' + jeito.join('; ') + '.');
    if (licoes.length)
      partes.push('O que fica pra eu provar no replay antes de concordar ' +
        'de vez: ' + licoes[0] + '. Se o lance confirmar, eu concordo; ' +
        'se não confirmar, eu registro onde discordo.');
    const dissertacao = partes.join(' ');

    // Memória antiga do mesmo avaliador: só volta se o tema reapareceu
    // no feedback de agora — aí ele pode dizer que finalmente entendeu.
    const antiga = (memories || [])
      .filter(m => m.reviewerId === row.reviewerId && m.date &&
        (!date || m.date < date) &&
        (m.temas || []).some(t => row.temas.has(t)))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    const memoriaAntiga = antiga
      ? 'Hoje finalmente entendi o que o ' + row.avaliador + ' quis dizer ' +
        'em ' + antiga.date + ' quando falou “' + smartExcerpt(antiga.trecho) +
        '”: o tema voltou no lance de agora e caiu a ficha' +
        (postura === 'discorda'
          ? ' — entendi, mas continuo discordando.' : '.')
      : '';
    const opiniaoCompleta = [debate, opiniao, dissertacao, memoriaAntiga]
      .filter(Boolean).join(' ');
    return { reviewerId: row.reviewerId, avaliador: row.avaliador,
      falou, trecho, postura, opiniao: opiniaoCompleta, debate,
      dissertacao, memoriaAntiga, licoes,
      perfil: { historicoComentarios: h.comentarios, dias: h.dias.size,
        temasTop: temasHist.map(([t, n]) => ({ tema: t, vezes: n })),
        notaMediaHoje: notaMedia },
      contagens: { avaliacoes: row.avaliacoes, votos: row.votos,
        retrucadas: row.retrucadas, concordou: row.concordou,
        divergiu: row.divergiu, tinhaRazao: row.tinhaRazao,
        naoTinhaRazao: row.naoTinhaRazao, naoConfere: row.naoConfere } };
  }).sort((a, b) => a.reviewerId.localeCompare(b.reviewerId));
  return { rows,
    diaryLines: rows.map(r => '**' + r.avaliador + ':** ' + r.opiniao) };
}

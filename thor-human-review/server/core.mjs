// Avaliação humana do THOR — núcleo servidor.
// Identidade vem só da sessão assinada; o navegador nunca prova quem é.
// Registros guardam apenas IDs internos (avaliador-1/2), nunca nome/e-mail.
// Histórico append-only: nenhuma rota apaga ou sobrescreve avaliação.
// Às 04:00 o THOR transcende sozinho: neural+preferência viram versão
// ativa sem aprovação (rollback manual do João preservado pra intervir);
// missão, física e tactical-knowledge.json intactos.
import { interpretReview, analyzePlay, interpretDivergence } from '../review/interpret.mjs';
import { concordanciaMemoriaDiario } from './concordancia-diario.mjs';
import { diarioAbsorcao, feedbackPorAvaliador } from './diario-absorcao.mjs';
import { respostaBifurcacaoInbox, respostaAvaliacaoInbox, provaAnexoInbox }
  from './resposta-inbox.mjs';
import { cenaTeste04, simularTeste04, textoResultadoTeste04 }
  from './teste04-simulacao.mjs';
import { termosDaMente, filtrarTema } from './mente-thor.mjs';
import { criticaThorLance } from './critica-jogada.mjs';
import { bifurcationChoiceExplanation, normalizeBifurcationRoles } from '../bifurcation/engine.mjs';
import { derivePreferenceWeights, applyPreferenceModel,
  sorteadaBeforeAfter, reviewComment } from '../bifurcation/preference.mjs';
import { buildNeuralCandidate } from '../bifurcation/neural.mjs';
import { COFRE_CAP, cofreEntryFromItem, mergeCofre, reviewCofre,
  cofreStats, usedWithinYear, reflectAlone, diaryQuality, feedbackMemories,
  diarySpecificOpinions, diaryEvaluatorOpinions, cofreOpinionExamples,
  THOR_SCHEDULE }
  from '../bifurcation/cofre.mjs';
import { PRIMARY_FOCUS, SECONDARY_FOCUSES, DEFAULT_SECONDARY_FOCUS,
  CHALLENGE_SLOTS, DAILY_REVIEW_COUNT, OFFICIAL_REVIEW_SLOTS, isOfficialReviewSlot, reviewItemIndex,
  isNearDuplicateExperience } from '../challenge/from-memory.mjs';

const COOKIE = 'thor_review_session';
const TTL = 30 * 24 * 60 * 60; // patch2101 sessao adm dura 30 dias entre versoes do lab
const enc = new TextEncoder();
const PLAY_RATINGS = new Set(['boa', 'mais_ou_menos', 'ruim']);
const PLAYER_RATINGS = new Set(['bom', 'neutro', 'ruim']);
// Escala unificada (28/12/2026): lance e jogador usam a MESMA escala
// 1 Muito ruim, 2 Ruim, 3 Mais ou menos, 4 Bom, 5 Muito bom.
// Achado no codigo antigo: categoria (boa/mais_ou_menos/ruim no lance;
// bom/neutro/ruim no jogador) e estrelas 1-5 eram campos independentes,
// entao dava pra gravar lance "Ruim 3/5" e jogador "Neutro 3/5".
// Voto antigo NAO e convertido: fica marcado escala-antiga.
export const ESCALA_UNIFICADA = 'escala-unificada-v1';
export const ESCALA_ANTIGA = 'escala-antiga';
export const ESCALA_LABEL = { 1: 'Muito ruim', 2: 'Ruim',
  3: 'Mais ou menos', 4: 'Bom', 5: 'Muito bom' };
export const escalaLabel = n => ESCALA_LABEL[n] || null;
export const ESCALA_SOLUCAO_LABEL = { 1: 'Muito ruim', 2: 'Ruim',
  3: 'Mais ou menos', 4: 'Boa', 5: 'Muito boa' };
export const solucaoRatingBucket = n => n <= 2 ? 'ruim'
  : n === 3 ? 'mais_ou_menos' : 'boa';
const ratingFromStars = n => n <= 2 ? 'ruim' : n === 3 ? 'mais_ou_menos' : 'boa';
const playerRatingFromStars = n => n <= 2 ? 'ruim' : n === 3 ? 'neutro' : 'bom';
export const annotateScale = r => !r || typeof r !== 'object' ? r : ({
  ...r,
  scaleVersion: r.scaleVersion || ESCALA_ANTIGA,
  scaleLabel: r.scaleVersion === ESCALA_UNIFICADA ? escalaLabel(r.stars) : null,
  playerRatings: Array.isArray(r.playerRatings) ? r.playerRatings.map(pr => ({
    ...pr,
    scaleVersion: pr.scaleVersion || r.scaleVersion || ESCALA_ANTIGA,
    scaleLabel: (pr.scaleVersion || r.scaleVersion) === ESCALA_UNIFICADA
      ? (pr.naoSeiAvaliar ? 'Não sei avaliar' : escalaLabel(pr.stars)) : null
  })) : r.playerRatings
});
export const BIFURCATION_OBJECTIVES = new Set(
  ['cobrir', 'pressionar', 'contra-ataque', 'manutencao-posse', 'outro']);
export const BIFURCATION_CONFIDENCE = {
  'to-certo': { label: 'Tô certo', weight: 1.5 },
  'indeciso': { label: 'Indeciso', weight: 0.75 },
  'nao-sei-mesmo': { label: 'Não sei mesmo', weight: 0.4 }
};
export const BIFURCATION_PLAYER_KEYS = [
  ['GK-azul','GK azul'],['VL-azul','VL azul'],['PV-azul','PV azul'],
  ['GK-vermelho','GK vermelho'],['VL-vermelho','VL vermelho'],['PV-vermelho','PV vermelho']];
export const BIFURCATION_BEST = new Set(['cobriu-bem','passe-certo','pressionou',
  'posicionou-bem','ganhou-corpo','decidiu-rapido']);
export const BIFURCATION_ERRORS = new Set(['posicao','tempo','execucao','escolha']);
// Extras da bifurcacao (28/12/2026): TUDO opcional, nada pre-marcado.
// Nota de todas as posicoes, melhor do jogador, erro principal e
// confianca so entram se o avaliador marcar; branco nao vira nota,
// nao bloqueia salvar e nao e inventado na absorcao.
export function cleanBifurcationExtras(input) {
  const confidence = Object.hasOwn(BIFURCATION_CONFIDENCE, input?.confidence)
    ? input.confidence : null;
  const labels = Object.fromEntries(BIFURCATION_PLAYER_KEYS);
  const byPlayer = new Map();
  for (const raw of (Array.isArray(input?.playerRatings) ? input.playerRatings : [])) {
    const playerKey = raw?.playerKey;
    if (!Object.hasOwn(labels, playerKey)) continue;
    const naoSeiAvaliar = raw?.naoSeiAvaliar === true;
    const stars = Number.isInteger(raw?.stars) && raw.stars >= 1 && raw.stars <= 5
      ? raw.stars : null;
    const best = [...new Set((Array.isArray(raw?.best) ? raw.best : [])
      .filter(v => BIFURCATION_BEST.has(v)))];
    const mainError = BIFURCATION_ERRORS.has(raw?.mainError) ? raw.mainError : null;
    const comment = typeof raw?.comment === 'string' ? raw.comment.trim().slice(0, 500) : '';
    if (!naoSeiAvaliar && !stars && !best.length && !mainError && !comment) continue;
    byPlayer.set(playerKey, { playerKey, label: labels[playerKey],
      stars: naoSeiAvaliar ? null : stars, naoSeiAvaliar,
      scaleVersion: ESCALA_UNIFICADA,
      scaleLabel: naoSeiAvaliar ? 'Não sei avaliar' : escalaLabel(stars),
      best, mainError, comment });
  }
  return { confidence,
    confidenceLabel: confidence ? BIFURCATION_CONFIDENCE[confidence].label : null,
    confidenceWeight: confidence ? BIFURCATION_CONFIDENCE[confidence].weight : 1,
    confidenceMarked: !!confidence,
    playerRatings: [...byPlayer.values()] };
}
export // Momentos marcados (jojos 29/12): ate 3 prints de frame com
// segundo + posicoes bola/jogadores, anexados ao feedback
// (cofre/avaliacao/bifurcacao/desafio). Reflexao das 04:00 le
// tempo+posicao do frame apontado, nao so o texto solto.
function cleanMomentos(v) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 2).map(m => {
    if (!m || typeof m !== 'object') return null;
    const print = typeof m.print === 'string' &&
      /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(m.print) &&
      m.print.length <= 100000 ? m.print : null; // teto print ~75KB
    const segundo = Number.isFinite(Number(m.segundo)) && m.segundo != null
      ? Math.max(0, Math.min(3600, Math.round(Number(m.segundo) * 10) / 10)) : null;
    let posicoes = null;
    try {
      const p = m.posicoes;
      if (p && typeof p === 'object') {
        const pt = q => q && Number.isFinite(Number(q.x)) && Number.isFinite(Number(q.y))
          ? { x: Math.round(Number(q.x)), y: Math.round(Number(q.y)) } : null;
        posicoes = { bola: pt(p.bola),
          jogadores: (Array.isArray(p.jogadores) ? p.jogadores : []).slice(0, 12)
            .map(q => { const r = pt(q); return r ? { ...r,
              team: String(q.team || '').slice(0, 10),
              role: String(q.role || '').slice(0, 10) } : null; })
            .filter(Boolean) };
        if (!posicoes.bola && !posicoes.jogadores.length) posicoes = null;
      }
    } catch { posicoes = null; }
    const sec=q=>Number.isFinite(Number(q))&&q!=null?Math.max(0,Math.min(3600,Math.round(Number(q)*10)/10)):null;
    const inicio=sec(m.inicio), fim=sec(m.fim);
    const frames=(Array.isArray(m.frames)?m.frames:[]).slice(0,100).map(f=>{
      if(!f||typeof f!=='object')return null;
      const fp=f.posicoes; let fpos=null;
      try{if(fp&&typeof fp==='object'){const pt=q=>q&&Number.isFinite(Number(q.x))&&Number.isFinite(Number(q.y))?{x:Math.round(Number(q.x)),y:Math.round(Number(q.y))}:null;
        fpos={bola:pt(fp.bola),jogadores:(Array.isArray(fp.jogadores)?fp.jogadores:[]).slice(0,12).map(q=>{const r=pt(q);return r?{...r,team:String(q.team||'').slice(0,10),role:String(q.role||'').slice(0,10)}:null;}).filter(Boolean)};
        if(!fpos.bola&&!fpos.jogadores.length)fpos=null;}}catch{fpos=null;}
      const fs=sec(f.segundo); return fs==null&&!fpos?null:{segundo:fs,posicoes:fpos};}).filter(Boolean);
    const framesOk = frames.filter(f => f.posicoes);
    if (!print && !posicoes && !framesOk.length) return null; // trecho vazio nao grava
    const anexo = { tipo: framesOk.length?'trecho':'momento', inicio, fim, segundo, print, posicoes, frames: framesOk,
      origem: String(m.origem || '').slice(0, 120) };
    // Teto duro 128KB por anexo (jojos 29/12): print cai primeiro,
    // declarado; frames/posicoes (o que ele le) ficam.
    if (typeof m.print === 'string' && m.print && !anexo.print)
      anexo.printDescartadoPorTeto = true;
    if (JSON.stringify(anexo).length > 131072 && anexo.print) {
      anexo.print = null; anexo.printDescartadoPorTeto = true;
    }
    if (JSON.stringify(anexo).length > 131072)
      anexo.frames = anexo.frames.filter((_, i) => i % 2 === 0);
    return anexo;
  }).filter(Boolean);
}
function momentoTextoUm(m, i) {
  if (m?.anexoApagadoAposReflexao && m.resumo) return m.resumo;
  const fmt=q=>q.toFixed(1).replace('.', ',');
  return 'anexo '+(i+1)+' '+(m.inicio!=null&&m.fim!=null?fmt(m.inicio)+'–'+fmt(m.fim)+'s':m.segundo != null ? fmt(m.segundo) + 's' : 'sem tempo')+
    (m.frames?.length?' ('+m.frames.length+' amostras de posicao no trecho; inicio '+(m.frames[0].posicoes?.bola?'bola('+m.frames[0].posicoes.bola.x+','+m.frames[0].posicoes.bola.y+')':'')+' fim '+(m.frames[m.frames.length-1].posicoes?.bola?'bola('+m.frames[m.frames.length-1].posicoes.bola.x+','+m.frames[m.frames.length-1].posicoes.bola.y+')':'')+')':'') +
    (m.posicoes?.bola ? ' bola(' + m.posicoes.bola.x + ',' + m.posicoes.bola.y + ')' : '') +
    (m.posicoes?.jogadores?.length ? ' jogadores ' + m.posicoes.jogadores
      .map(q => (q.role || '?') + (q.team === 'blue' ? ' azul' : q.team === 'red' ? ' vermelho' : '') +
        '(' + q.x + ',' + q.y + ')').join(' ') : '');
}
function momentosTexto(momentos) {
  if (!momentos?.length) return '';
  return ' [anexos de trecho marcados: ' +
    momentos.map((m,i) => momentoTextoUm(m, i)).join(' · ') + ']';
}
// Anexo de trecho do jojos (29/12): depois da reflexao das 04:00 o
// pesado (print + frames/amostras) APAGA pra nao pesar no store.
// Fica so o resumo leve: tempo inicio-fim, n de amostras, bola no
// inicio/fim, posicoes finais e o texto que ele leu na reflexao.
export function temAnexoPesado(momentos) {
  return (Array.isArray(momentos) ? momentos : [])
    .some(m => m && (m.print || (Array.isArray(m.frames) && m.frames.length)));
}
export function resumirMomentosAposReflexao(momentos) {
  return (Array.isArray(momentos) ? momentos : []).map((m, i) => {
    if (!m || typeof m !== 'object') return m;
    if (m.anexoApagadoAposReflexao) return { ...m, print: null, frames: [] };
    const frames = Array.isArray(m.frames) ? m.frames : [];
    return { tipo: m.tipo || (frames.length ? 'trecho' : 'momento'),
      inicio: m.inicio ?? null, fim: m.fim ?? null,
      segundo: m.segundo ?? null, origem: m.origem || '',
      amostras: frames.length,
      bolaInicio: frames[0]?.posicoes?.bola || null,
      bolaFim: frames[frames.length - 1]?.posicoes?.bola || null,
      posicoes: m.posicoes || null,
      resumo: momentoTextoUm(m, i),
      print: null, frames: [],
      anexoApagadoAposReflexao: true,
      apagadoEm: new Date().toISOString() };
  });
}
// Resumo leve do anexo pro recibo do inbox: prova do que ele leu
// (tempo/amostras/bola inicio-fim/posicoes) sem duplicar print/frames
// pesados no inbox. A resposta regenerada na leitura usa isto.
export function momentosLevesInbox(momentos) {
  return resumirMomentosAposReflexao(momentos).map(m => {
    if (!m || typeof m !== 'object') return m;
    const { anexoApagadoAposReflexao, apagadoEm, print, frames, ...leve } = m;
    return leve;
  });
}
function cleanBifurcationChoice(input) {
  const choice = ['A', 'B', 'nenhuma'].includes(input?.choice)
    ? input.choice : null;
  if (!choice) return null;
  const objective = BIFURCATION_OBJECTIVES.has(input?.objective)
    ? input.objective : null;
  return { choice,
    // "As duas tem erro" so faz sentido mantendo preferencia A/B.
    bothHaveError: choice !== 'nenhuma' && input?.bothHaveError === true,
    objective,
    // Objetivo e guardado pra reflexao; ainda NAO e entrada da rede.
    objectiveAsNetworkInput: false,
    noChoice: choice === 'nenhuma',
    decidable: choice === 'A' || choice === 'B' };
}
export const REVIEWER_IDS = ['avaliador-1', 'avaliador-2', 'avaliador-3', 'avaliador-4', 'avaliador-5', 'avaliador-6', 'avaliador-7', 'avaliador-8'];
export const EVALUATOR_LIMIT = 8; // limite 8 avaliadores (jojos, 28/12/2026)
export const OWNER_REVIEWER_ID = 'avaliador-1';
// Privacidade do adm (jojos): convidado NUNCA vê voto/nota/comentário/opinião
// do adm, nem depois de votar. Adm vê convidados depois do próprio voto
// (independência antes). Vale pra avaliação, bifurcação, métricas e relatório.
const canSeeReviewer = (me, reviewerId) =>
  me?.role === 'owner' || reviewerId !== OWNER_REVIEWER_ID;
const visibleTo = (me, records) => records.filter(r => canSeeReviewer(me, r.reviewerId));
const ASPECTS = ['passes', 'finalizacao', 'posicionamento', 'movimentacao', 'tatica', 'cobertura', 'oportunidades', 'decisao', 'resultado'];

// Recibo do inbox (conserto 28/12/2026): curto, seco e neutro.
// Parafrase so quando da pra fazer completa e sem inventar: comentario
// curto, sem adjetivo opinativo forte e sem corte. Sem confianca, mostra
// o comentario INTEIRO e pergunta se quer completar — nunca "....".
// Confirmar = leitura conferida (entendimento), nunca voto novo, nunca
// treino tatico, nunca prova de que a jogada estava certa/errada.
const RECIBO_OPINATIVO = /\b(muito\s+)?(burr[oa]s?|idiotas?|horr[ií]ve(?:l|is)|p[eé]ssim[oa]s?|rid[ií]cul[oa]s?|vergonhos[oa]s?|merda|lixo|noj[oa])\b/i;
// Tags internas do feedback do cofre ([duvida sobre...],
// [respostas as perguntas dele: ... -> ...]) sao metadado de
// absorcao, NUNCA texto pro avaliador (vazavam no inbox 29/12).
export function limparTagsInternas(texto) {
  return String(texto || '')
    .replace(/\s*\[(duvida sobre|botoes da duvida marcados|respostas as perguntas dele|anexos de trecho marcados|momentos marcados)[^\]]*\]\s*/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
export const chaveDedupCofre = (reviewerId, playId, entryId, texto) =>
  [reviewerId || '', String(playId || entryId || ''),
   limparTagsInternas(texto).toLowerCase()].join('|');
export function reciboInbox(comentario, parafraseGuardada = '') {
  const original = limparTagsInternas(comentario);
  const parafrase = String(parafraseGuardada || '').trim().replace(/\s+/g, ' ');
  const norm = t => String(t || '').trim().replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '').toLowerCase();
  // Interpretacao SO se houver parafrase guardada de verdade, diferente
  // do comentario e sem adjetivo opinativo forte. Sem isso, o recibo
  // mostra o comentario inteiro UMA vez e pergunta se quer completar.
  // Copia do comentario nunca e chamada de interpretacao.
  const confiante = !!parafrase && norm(parafrase) !== norm(original) &&
    parafrase.length <= 320 && !RECIBO_OPINATIVO.test(parafrase) &&
    !/\.\.\.|…/.test(parafrase);
  if (confiante) {
    return { interpretacao: parafrase, comentarioOriginal: original,
      interpretacaoConfianca: 'alta', pergunta: null,
      parafraseGuardada: true };
  }
  return { interpretacao: '', comentarioOriginal: original,
    interpretacaoConfianca: 'baixa', pergunta: 'Quer completar algo?',
    parafraseGuardada: false };
}
// Voz do THOR no inbox (resposta bonitinha, 28/12/2026): todo
// avaliador, kun incluso, recebe resposta COM CONTEUDO DO LANCE no
// proprio recibo — nunca so "anotei". Respondedor por regras/temas,
// deterministico e leve: SEM modelo de linguagem e SEM API (VPS de
// ~1 GB). Ele le o comentario do proprio avaliador, nota/escolha A/B,
// objetivo/condicional e papeis/cores citados, e compoe 2-4 frases:
// o que entendeu do mecanismo, concorda / concorda em parte /
// discorda / na duvida quando ha sinal dele, o que vai testar na
// absorcao das 04:00 e fechamento variado pedindo correcao se
// errou a leitura: sempre presente, nunca a mesma frase em todo
// recibo (variacao deterministica por recibo/avaliador/dia, sem
// sorteio: o mesmo recibo sempre mostra o mesmo fechamento).
// Nao finge parafrase de LLM: comentario inteiro continua uma vez so
// embaixo. Nunca carrega voto/comentario/opiniao de outro avaliador.
const normTema = t => String(t || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\s+/g, ' ');
const papelCor = (txt, papel) => {
  const m = txt.match(new RegExp('\\b' + papel + '\\s+(azul|vermelho|blue|red)\\b'));
  if (!m) return papel.toUpperCase();
  return papel.toUpperCase() + ' ' + (m[1] === 'blue' ? 'azul'
    : m[1] === 'red' ? 'vermelho' : m[1]);
};
const FECHAMENTOS_CORRECAO = [
  'Se eu entendi errado, corrige aí embaixo.',
  'Se troquei papel, objetivo ou tempo da jogada, me corrige aí.',
  'Se não foi isso que tu quiseste dizer, corrige aí que eu leio na ' +
    'próxima absorção.',
  'Errei a leitura? Corrige aí embaixo.',
  'Se minha leitura ficou torta, corrige aí.',
  'Se eu li o lance pelo lado errado, me corrige aí embaixo.',
  'Não foi bem isso? Corrige aí que eu ajusto a leitura.',
  'Se escapou o ponto principal, corrige aí — quero entender do ' +
    'teu jeito.',
  'Se eu confundi quem fez o quê, corrige aí embaixo.',
];
export function fechamentoCorrecaoThor(recibo = {}) {
  const lance = recibo.lance || {};
  const semente = [recibo.receiptId, recibo.sourceKey,
    recibo.reviewerId, recibo.name, recibo.date, recibo.sourceType,
    lance.date, lance.label, lance.kind].filter(Boolean).join('|') ||
    String(recibo.comentarioOriginal || recibo.interpretacao || '');
  let h = 2166136261;
  for (let i = 0; i < semente.length; i++) {
    h ^= semente.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return FECHAMENTOS_CORRECAO[(h >>> 0) % FECHAMENTOS_CORRECAO.length];
}

// Fala humana do THOR (jojos 30/12/2026): proibido despejar
// "#1 Lance 1 · PV corre -> VL -> PV · espera 0s · forca 100%" na
// fala. Rotulo tecnico pode ficar pequeno fora da fala (lista de
// acoes na tela); na boca dele vira "tentei passar pro PV porque...".
// Motivo simples derivado da acao, sem inventar o que a cena nao prova.
export function citarTrechoThor(texto, max = 320) {
  const t = limparTagsInternas(texto || '').trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max);
  const fim = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf(' '));
  return (fim > max * 0.5 ? corte.slice(0, fim) : corte).trim() + '…';
}
export function falaHumanaOrdem(ordem) {
  const o = String(ordem || '')
    .replace(/^#\d+\s*Lance\s*\d+\s*·\s*/i, '')
    .replace(/^#\d+\s*/, '')
    .replace(/\s*·\s*espera\s*[\d.,]+\s*s/gi, '')
    .replace(/\s*·\s*for[çc]a\s*\d+\s*%/gi, '')
    .trim();
  let m;
  if ((m = o.match(/^(GK|VL|PV)\s+corre$/i)))
    return 'fiz o ' + m[1].toUpperCase() +
      ' correr pra puxar o marcador e abrir caminho';
  if ((m = o.match(/^tabela\s+(GK|VL|PV)\s*(?:→|->)\s*(GK|VL|PV)/i)))
    return 'usei a tabela pra bola voltar pro ' + m[2].toUpperCase() +
      ' e sair da marcação sem forçar pelo meio';
  if (/tabela|parede/i.test(o))
    return 'usei a parede pra sair da marcação sem forçar pelo meio';
  if ((m = o.match(/^(GK|VL|PV)\s*(?:→|->)\s*(GK|VL|PV)/i))) {
    const dest = m[2].toUpperCase();
    if (dest === 'GK')
      return 'voltei a bola pro GK pra recomeçar sem forçar o lance';
    if (dest === 'PV')
      return 'tentei passar pro PV porque ele era a opção na frente';
    return 'passei pro VL pra sair da pressão e manter a bola viva';
  }
  if ((m = o.match(/^chute\s+(GK|VL|PV)/i)))
    return 'chutei com o ' + m[1].toUpperCase() +
      ' porque achei que a janela tinha aberto';
  if (/chute/i.test(o)) return 'chutei porque achei que a janela tinha aberto';
  if ((m = o.match(/^(GK|VL|PV)\s+(carrega|conduz|leva)/i)))
    return 'fiz o ' + m[1].toUpperCase() +
      ' carregar a bola pra arrastar o marcador';
  if ((m = o.match(/^(GK|VL|PV)\s+espera$/i)))
    return 'segurei o ' + m[1].toUpperCase() + ' no lugar pra não fechar a linha';
  return o ? 'tentei ' + o.charAt(0).toLowerCase() + o.slice(1) : '';
}
export function falaHumanaOrdens(ordens) {
  const frases = [...new Set((ordens || []).map(falaHumanaOrdem).filter(Boolean))];
  if (!frases.length) return '';
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  return frases.slice(0, 4).map((f, i) =>
    (i === 0 ? cap(f) : i === frases.length - 1 && frases.length > 1
      ? 'e no fim ' + f : 'depois ' + f)).join(', ') + '.';
}
// Inbox desafio: UMA mensagem por dia (jojos 30/12). Recibo antigo
// duplicado (sourceKey mudava a cada desafio respondido) agrupa na
// exibicao sem apagar historico: fica o mais completo/recente, com
// desafios e comentarios unidos sem repetir texto.
export function agruparRecibosDesafio(receipts) {
  const grupos = new Map(); const outros = [];
  for (const r of receipts || []) {
    if (r?.sourceType !== 'thor-desafios') { outros.push(r); continue; }
    const dia = r.lance?.date || r.date || '';
    const chave = (r.reviewerId || '') + '|' + dia;
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(r);
  }
  const agrupados = [];
  for (const lista of grupos.values()) {
    if (lista.length === 1) { agrupados.push(lista[0]); continue; }
    const ordenada = [...lista].sort((a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    const base = [...lista].sort((a, b) =>
      ((b.minha?.desafios?.length || 0) - (a.minha?.desafios?.length || 0)) ||
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
    const desafios = new Map();
    for (const r of ordenada)
      for (const d of (r.minha?.desafios || []))
        if (d && d.desafio != null) desafios.set(d.desafio, d);
    const textos = [...new Set(ordenada
      .map(r => limparTagsInternas(r.comentarioOriginal || '')).filter(Boolean))];
    const comentarios = [...new Set(ordenada
      .map(r => limparTagsInternas(r.minha?.comment || '')).filter(Boolean))];
    agrupados.push({ ...base,
      agrupadas: lista.length,
      groupedReceiptIds: lista.map(r => r.receiptId).filter(Boolean),
      comentarioOriginal: textos.join(' '),
      minha: { ...(base.minha || {}),
        comment: comentarios.join(' '),
        desafios: [...desafios.values()].sort((a, b) => a.desafio - b.desafio) } });
  }
  return [...outros, ...agrupados];
}

export function respostaThorInbox(recibo = {}) {
  const nome = String(recibo.name || '').trim();
  const quem = nome && !/^avaliador-\d+$/.test(nome) ? nome + ', ' : '';
  const tipo = String(recibo.sourceType || '');
  const minha = { ...(recibo.minha || {}), ...(recibo.minhaResposta || {}) };
  // Comentario de verdade e so o escrito pelo avaliador. Interpretacao
  // guardada (confianca alta) pode guiar tema; resumo agregado de
  // thor-desafios NAO e comentario e nao vira "li teu comentario".
  const comentarioReal = limparTagsInternas(recibo.comentarioOriginal ||
    minha.comment || '');
  const comentario = comentarioReal ||
    (recibo.interpretacaoConfianca === 'alta'
      ? String(recibo.interpretacao || '').trim() : '');
  const txt = normTema(comentario);
  const stars = Number(minha.stars ?? recibo.stars) || null;
  const playerStars = (Array.isArray(minha.playerRatings) ? minha.playerRatings : Array.isArray(recibo.playerRatings) ? recibo.playerRatings : [])
    .map(pr => Number(pr?.stars)).filter(n => n >= 1 && n <= 5);
  const piorJogador = playerStars.length ? Math.min(...playerStars) : null;
  // Opcao so vale A/B (ou 'nenhuma' do avaliador). Valor torto de
  // registro antigo nunca vira "eu tinha ido de nenhuma".
  const choiceBruta = minha.choice || recibo.choice || null;
  const choice = ['A', 'B', 'nenhuma'].includes(choiceBruta)
    ? choiceBruta : null;
  const thorBruta = recibo.thorEscolheu?.choice || recibo.thorChoice || null;
  const thorChoice = ['A', 'B'].includes(thorBruta) ? thorBruta : null;
  // Anexo provado + promessa KO: momentos do proprio feedback e
  // agendamento real do teste 04:00 (cena clonavel) viajam no recibo.
  const momentos = recibo.momentos || minha.momentos ||
    recibo.momentosResumo || minha.momentosResumo || [];
  const provaAnexo = provaAnexoInbox(momentos);
  const teste04Agendado = recibo.teste04Agendado === true ||
    minha.teste04Agendado === true;
  // Sem teste agendado, frase de tema vira releitura na reflexao.
  const testeTema = teste => !teste ? null : teste04Agendado ? teste
    : String(teste)
      .replace(/^Na absorção das 04:00 vou testar\s+/i,
        'Na reflexão das 04:00 vou reler esse lance pensando em ')
      .replace(/^Na absorção das 04:00 vou (separar|marcar)\s+/i,
        'Na reflexão das 04:00 vou reler esse lance $1ndo ');
  // Sem comentario e sem sinal aplicavel (escolha, nota ou jogador
  // avaliado): SEM resposta. Recibo novo nem e gerado sem comentario;
  // recibo antigo vazio nao ganha mensagem inventada na leitura.
  const temSinal = !!(choice || stars || piorJogador);
  if (!comentarioReal && !comentario && !temSinal) return '';
  const bothHaveError = !!(minha.bothHaveError ?? recibo.bothHaveError);
  const objective = minha.objective || recibo.objective || null;
  const objTxt = { cobrir: 'cobrir', pressionar: 'pressionar',
    'contra-ataque': 'contra-ataque',
    'manutencao-posse': 'manutenção de posse', outro: 'outro' }[objective] || null;
  const tem = (...res) => res.some(re => re.test(txt));
  const pv = papelCor(txt, 'pv'), vl = papelCor(txt, 'vl'),
    gk = papelCor(txt, 'gk');

  // Posicao dele quando ha sinal: escolha A/B dele, condicional do
  // avaliador ou nota. Sem sinal, fica na duvida — nunca inventa.
  let posicao = null;
  if (choice && thorChoice && choice !== 'nenhuma') {
    if (choice === thorChoice && !bothHaveError)
      posicao = 'Nisso eu concordo contigo: eu também tinha ido de ' +
        thorChoice + '.';
    else if (bothHaveError || objective || tem(/\bse\b.*(contra|ideia|objetivo)/))
      posicao = 'Eu tinha ido de ' + thorChoice + ', então nisso eu ' +
        'concordo em parte contigo — a condição que tu botaste muda ' +
        'a leitura do lance.';
    else
      posicao = 'Eu tinha ido de ' + thorChoice + ', então aqui eu ' +
        'discordo em parte e fico na dúvida: preciso separar o que ' +
        'tu viste do que eu priorizei.';
  } else if (choice === 'nenhuma') {
    posicao = 'Tu não escolheste lado, e eu fico na dúvida junto: ' +
      'forçar A ou B aqui achataria o lance.';
  } else if (tipo === 'thor-desafios' && stars && stars <= 2) {
    posicao = 'Nota baixa assim eu leio como solução fraca, não azar.';
  } else if ((stars && stars <= 2) || (piorJogador && piorJogador <= 1)) {
    posicao = 'Concordo contigo que a decisão custou caro nesse lance.';
  } else if (stars && stars >= 4) {
    posicao = 'Concordo contigo: esse foi o ponto forte da jogada.';
  } else if (stars === 3) {
    posicao = 'Concordo em parte contigo: tem acerto e custo no mesmo lance.';
  }

  // Temas do mecanismo, do mais especifico pro mais geral.
  let entendimento = null, teste = null;
  if (tem(/aquecimento|gamestart|game start|\bafk\b|double|antes do jogo|nao valia|ninguem se mexia|todo mundo parado/)) {
    entendimento = 'entendi: isso era aquecimento, antes do gamestart, ' +
      'não jogada valendo. Ninguém se mexia de verdade e o lance que ' +
      'eu guardei não prova nada sobre decisão em jogo — guardar isso ' +
      'como dúvida foi erro meu de leitura de contexto, não do ' +
      pv + ' nem do ' + vl + '.';
    teste = 'Na absorção das 04:00 vou marcar aquecimento/antes do ' +
      'gamestart como contexto que não treina leitura de jogada, e ' +
      'separar double de aquecimento de chute em jogo valendo.';
  } else if (tem(/movimentacao|movimento|atualizaram|atualizou|dar o corpo|deu o corpo|da o corpo/)) {
    entendimento = 'entendi o ponto da movimentação: quem sai da bola ' +
      'e dá o corpo muda a escapatória de quem tá com ela. Não é só ' +
      'estar perto, é fechar o caminho com o corpo sem entregar o ' +
      'outro lado.';
    teste = 'Na absorção das 04:00 vou testar sair dando o corpo ' +
      'contra só acompanhar de longe, separando pressão de cobertura.';
  } else if (tem(/gk|goleiro/) && tem(/posicionad|bem posicionado|fechando o angulo|fecha o angulo|time pronto|pronto/)) {
    entendimento = 'entendi: o ' + gk + ' tava bem posicionado e o ' +
      'time pronto, então o lance não era erro de posicionamento. ' +
      'Minha dúvida leu a cena pelo resultado e não por quem já ' +
      'tava no lugar certo.';
    teste = 'Na absorção das 04:00 vou separar GK bem posicionado de ' +
      'GK só reagindo depois do chute antes de julgar a jogada.';
  } else if (tem(/faltou o x|dar o x|apertar o x|botao de chute|\bx\b.*chut/)) {
    entendimento = 'entendi a gíria: "faltou o x" é faltou apertar o ' +
      'botão de chute na hora certa. Não é falta de mira, é tempo: a ' +
      'janela do chute abriu e fechou antes do x sair.';
    teste = 'Na absorção das 04:00 vou testar apertar o x na primeira ' +
      'janela contra dominar mais uma vez, separando chute de primeira ' +
      'de chute depois do domínio.';
  } else if (tem(/extrapolat|extra 200|200 ?ms/)) {
    entendimento = 'entendi o extrapolation: eu decido olhando o estado ' +
      'previsto 200 ms (12 ticks) à frente, com rebote de parede e ' +
      'trave na previsão. Isso não muda a física de verdade, só meus ' +
      'olhos com atraso de percepção — se prevejo errado, chego errado.';
    teste = 'Na absorção das 04:00 vou separar erro de previsão (200 ms) ' +
      'de erro de decisão, pra não culpar a escolha pelo que foi atraso.';
  } else if (tem(/parede/) && tem(/parar|parado|dominar|dominio|segurar/) &&
      tem(/primeira|vl|volante/)) {
    entendimento = 'entendi o ponto: se o ' + pv + ' parava a bola na ' +
      'hora, ele mantinha o tempo da jogada e podia arriscar o passe ' +
      'de primeira pro ' + vl + ' que vinha por baixo. Deixando ela ' +
      'ir até a parede, ele entregou esse tempo e a jogada morreu.';
    teste = 'Na absorção das 04:00 vou testar dominar antes da parede ' +
      'contra deixar correr, pra ver quando o passe de primeira ' +
      'continua aberto.';
  } else if (tem(/contra[- ]?ataque/) && tem(/cobr|distante|longe/)) {
    entendimento = 'entendi a condição: pra cobrir, a opção que fica ' +
      'mais perto te convence mais; a outra deixa ele distante ' +
      'demais e só se paga se a ideia for sair em contra-ataque.';
    teste = 'Na absorção das 04:00 vou separar cobertura de ' +
      'contra-ataque antes de julgar esse tipo de lance, em vez de ' +
      'tratar distância como erro sempre.';
  } else if (tem(/gk|goleiro/) && tem(/sair|saiu|abafar|abafa|pressao|primeiro pau|fechar/)) {
    entendimento = 'entendi o ponto do ' + gk + ': a decisão de sair ' +
      'pra abafar, fechar o primeiro pau ou ficar muda o tamanho do ' +
      'gol que o atacante enxerga. Se ele demora, o chute nasce ' +
      'limpo; se sai errado, abre o outro lado.';
    teste = 'Na absorção das 04:00 vou testar sair mais cedo contra ' +
      'fechar o primeiro pau, separando bola na ponta de bola pelo meio.';
  } else if (tem(/escanteio|canto/) && tem(/acelerar|correr|afroux|marcacao/)) {
    entendimento = 'entendi: o espaço apareceu porque a marcação ' +
      'afrouxou, e acelerar pro escanteio era aproveitar antes que ' +
      'ela se reorganizasse. Demorar ali devolve o tempo pra defesa.';
    teste = 'Na absorção das 04:00 vou testar acelerar pro canto ' +
      'assim que a marcação afrouxa, contra segurar e esperar apoio.';
  } else if (tem(/triangul|tabela|volante|continuidade|devolver|devolucao/) ||
      (tem(/gk|goleiro/) && tem(/vl|volante/) && tem(/passe|tocar|reto/))) {
    entendimento = 'entendi a ideia de continuidade: tocar em quem ' +
      'devolve opção, tipo ' + gk + ' → ' + vl + ' → ' + pv + ', ' +
      'mantém a jogada viva sem ficar previsível. Ir direto no mais ' +
      'avançado pode fechar a jogada se ele estiver marcado.';
    teste = 'Na absorção das 04:00 vou testar a triangulação pelo ' +
      'volante contra o passe direto, olhando quem fica com opção ' +
      'depois do passe, não só quem recebe.';
  } else if (tem(/linha do passe|cobrir|cobertura|fechar o meio|fechar meio/)) {
    entendimento = 'entendi: o problema é a linha do passe. Se quem ' +
      'cobre fica fora dela, o passe entra limpo; se fecha a linha, ' +
      'obriga o atacante a voltar ou forçar.';
    teste = 'Na absorção das 04:00 vou testar fechar a linha do passe ' +
      'antes de pressionar quem tá com a bola.';
  } else if (tem(/pressionar|pressao|abafar|roubar|cortar/)) {
    entendimento = 'entendi: pressionar só vale se chegar a tempo de ' +
      'tirar o passe confortável. Chegar atrasado abre o espaço que ' +
      'a pressão queria fechar.';
    teste = 'Na absorção das 04:00 vou testar o tempo de chegada na ' +
      'pressão contra só cobrir a saída.';
  } else if (tem(/recuar|recuo|voltar pro gk|voltar para o gk|devolver pro gk/)) {
    entendimento = 'entendi: recuar pro ' + gk + ' não é desistir da ' +
      'jogada se ele avança e vira opção nova; o erro é recuar e ' +
      'ficar parado esperando.';
    teste = 'Na absorção das 04:00 vou testar o recuo com o goleiro ' +
      'avançando contra o recuo parado.';
  } else if (tem(/corpo|bloqueio|proteger|protecao/)) {
    entendimento = 'entendi: dar o corpo ali protege a bola e compra ' +
      'o tempo do próximo passe. Sem corpo, o marcador chega junto ' +
      'e a jogada morre no contato.';
    teste = 'Na absorção das 04:00 vou testar proteger com o corpo ' +
      'antes de girar ou tocar.';
  } else if (tem(/chute|chutar|finaliz/) && tem(/cedo|tarde|demor|tempo|aberto|limpo/)) {
    entendimento = 'entendi: o chute tinha janela, e o tempo da ' +
      'decisão é o lance. Chutar quando o gol tá aberto vale mais ' +
      'que preparar o chute perfeito com a defesa já fechada.';
    teste = 'Na absorção das 04:00 vou testar chutar na primeira ' +
      'janela contra esperar o ângulo melhor.';
  } else if (tem(/distante|longe|posicionamento|posicao|fora do lance/)) {
    entendimento = 'entendi: ele ficou distante demais pra ajudar na ' +
      'jogada que tava acontecendo. Posição boa não é só estar no ' +
      'desenho certo, é estar perto o bastante pra próxima ação.';
    teste = 'Na absorção das 04:00 vou testar encurtar essa distância ' +
      'sem abandonar a cobertura.';
  } else if (tem(/passe/) && tem(/errado|errou|perdeu|entregou|intercept/)) {
    entendimento = 'entendi: o passe entregou a posse porque a linha ' +
      'ou o tempo estavam errados, não só a força. Passe bom aqui ' +
      'era o que chegava com o recebedor ainda tendo opção.';
    teste = 'Na absorção das 04:00 vou testar trocar a linha do passe ' +
      'antes de mexer na força.';
  } else if (tem(/conduzir|conducao|drible|driblar|carregar|correr com/)) {
    entendimento = 'entendi: conduzir ali só vale se arrasta marcador ' +
      'e abre alguém. Se conduz pra dentro da marcação, ele troca ' +
      'espaço por pressão.';
    teste = 'Na absorção das 04:00 vou testar conduzir pra arrastar ' +
      'marcador contra soltar a bola mais cedo.';
  } else if (tem(/parede/)) {
    entendimento = 'entendi: deixar a bola ir até a parede mudou o ' +
      'tempo do lance. Dominar antes mantinha a jogada viva; depois ' +
      'da parede, a defesa já tinha se reorganizado.';
    teste = 'Na absorção das 04:00 vou testar dominar antes da parede ' +
      'contra usar a parede como tabela.';
  }


  // Desafio: defende a jogada inteira com os dados gravados (acoes,
  // solucao, azul, comentario) — nunca generico "3/5 anotado".
  if (tipo === 'thor-desafios' && Array.isArray(minha.desafios) &&
      minha.desafios.length) {
    const ds = minha.desafios;
    const acoes = ds.flatMap(d => (d.acoes || []).map(a =>
      ({ ...a, desafio: d.desafio })));
    const gols = ds.filter(d => d.solucao?.gol).length;
    const media = stars || Math.round(ds.reduce((t, d) =>
      t + (Number(d.stars) || 0), 0) / ds.length);
    const concordoPct = { 1: 85, 2: 70, 3: 55, 4: 40, 5: 25 }[media] || 55;
    const piores = acoes.filter(a => a.semNota ||
      (Number.isFinite(a.stars) && a.stars <= 2));
    const melhor = acoes.filter(a => Number(a.stars) >= 4)
      .sort((a, b) => b.stars - a.stars)[0];
    const azulTxt = [...new Set(ds.map(d => {
      const b = d.blueRealism, bt = d.blueTotal;
      const rot = v => v === 'realista' ? 'realista'
        : v === 'nao_faria_assim' ? 'não faria assim'
        : v === 'nao_sei' ? 'não sei' : null;
      const partesAzul = b ? [['GK azul', rot(b.gk)], ['VL azul', rot(b.vl)],
        ['PV azul', rot(b.pv)]].filter(([, v]) => v)
        .map(([k, v]) => k + ' ' + v).join(', ') : '';
      return [partesAzul, bt?.stars ? 'azul no total ' + bt.stars + '/5' : '',
        bt?.naoSei ? 'azul no total: não sei' : ''].filter(Boolean).join('; ');
    }).filter(Boolean))].join(' · ');
    const defesa = [];
    const falas = ds.map(d => falaHumanaOrdens(d.solucao?.ordens || []))
      .filter(Boolean);
    defesa.push(quem + 'defendendo minha jogada inteira: ' +
      (falas.length ? falas.join(' ')
        : acoes.length ? 'tentei resolver do meu jeito, ação por ação.'
        : 'tentei resolver o desafio do meu jeito.') +
      (ds.some(d => d.solucao) ? ' No fim, ' +
        (gols ? (gols === ds.length ? 'achei o gol' :
            'achei gol em ' + gols + ' de ' + ds.length + ' desafios')
          : 'não achei o gol') + '.' : '') +
      ' Tu deste ' + media + '/5' +
      (escalaLabel(media) ? ' (' + escalaLabel(media) + ')' : '') + '.');
    const nomeAcao = a => a?.ordem ? falaHumanaOrdem(a.ordem) : null;
    if (melhor) defesa.push('O pedaço que eu sustento é ' +
      (nomeAcao(melhor) ? 'quando ' + nomeAcao(melhor) : 'o que tu marcaste bem') +
      ' (' + melhor.stars + '/5): ali a ideia tinha sentido e eu faria de novo.');
    if (piores.length) defesa.push('Onde quebrou pra mim foi ' +
      piores.slice(0, 3).map(a =>
        (nomeAcao(a) ? 'quando ' + nomeAcao(a) : 'num pedaço que tu marcaste') +
        (a.semNota ? ' (tu marcaste não entendi/sem nota)'
          : ' (' + a.stars + '/5)') +
        (a.comment ? ' — “' + citarTrechoThor(a.comment, 220) + '”' : '')
      ).join('; ') + '. É aí que minha leitura do azul e do tempo falhou, ' +
      'não na jogada inteira.');
    else if (!gols && ds.some(d => d.solucao))
      defesa.push('Onde quebrou: a jogada não virou gol, então alguma ' +
        'decisão demorou ou o azul fechou antes do chute.');
    if (azulTxt) defesa.push('Do azul, teu julgamento foi: ' + azulTxt +
      '. Isso entra como caso de teste da minha leitura de defesa, ' +
      'sem mudar o azul sozinho.');
    if (comentarioReal) defesa.push('Teu comentário que ficou na minha ' +
      'cabeça: “' + citarTrechoThor(comentarioReal, 360) + '”.');
    defesa.push('Hoje eu concordo ' + concordoPct + '% com tua ' +
      'avaliação — concordância minha, não probabilidade de verdade. ' +
      (concordoPct >= 55
        ? 'O resto eu defendo porque a ideia não era absurda; a execução é que custou.'
        : 'Defendo mais a jogada porque o desfecho e os pedaços bons sustentam a ideia.'));
    if (provaAnexo) defesa.push(provaAnexo);
    defesa.push('O que aprendi: separar ideia boa de execução que ' +
      'quebra num pedaço só. Na reflexão das 04:00 vou reler essa ' +
      'jogada olhando pro pedaço que quebrou, sem prometer teste de ' +
      'física que eu não tenho como rodar dessa cena, e te conto no ' +
      'inbox se minha leitura mudar.');
    defesa.push(fechamentoCorrecaoThor(recibo));
    return defesa.join(' ');
  }

  // Bifurcacao/avaliacao: resposta completa com mecanismo/stats reais
  // do lance (lanceDetalhe enriquecido na fonte/leitura), escolha/nota
  // do proprio avaliador, concorda% e teste 04:00. Sem molde generico.
  const fechamento = fechamentoCorrecaoThor(recibo);
  const tema = entendimento ? { entendimento, teste: testeTema(teste) } : null;
  if ((tipo === 'bifurcacao' || tipo === 'retrucada') &&
      (choice || thorChoice)) {
    const rica = respostaBifurcacaoInbox({ nome, choice, thorChoice,
      bothHaveError, objectiveLabel: objTxt,
      confidenceLabel: minha.confidenceLabel || recibo.confidenceLabel || null,
      comentario: comentarioReal, tema, momentos, teste04Agendado,
      playerRatings: minha.playerRatings || recibo.playerRatings || [],
      lance: recibo.lanceDetalhe || recibo.lance?.detalhe || {
        category: recibo.lance?.category || null,
        focalLabel: recibo.lance?.focalLabel || null },
      fechamento });
    if (rica) return rica;
  }
  if (tipo === 'avaliacao' && (stars || comentarioReal ||
      (minha.playerRatings || []).length)) {
    const rica = respostaAvaliacaoInbox({ nome, stars,
      scaleLabel: minha.scaleLabel || recibo.scaleLabel || null,
      comentario: comentarioReal, tema, momentos, teste04Agendado,
      aspects: minha.aspects || recibo.aspects || {},
      playerRatings: minha.playerRatings || recibo.playerRatings || [],
      thor: recibo.thorLeitura || null, fechamento });
    if (rica) return rica;
  }

  const partes = [];
  if (entendimento) {
    partes.push(quem + entendimento);
    if (posicao) partes.push(posicao);
    if (provaAnexo) partes.push(provaAnexo);
    if (teste) partes.push(testeTema(teste));
  } else {
    // Fallback honesto, mas especifico: cita nota/escolha/objetivo e
    // a duvida concreta. Nunca so "anotei".
    const sinal = choice && choice !== 'nenhuma'
      ? 'tu foste de ' + choice +
        (bothHaveError ? ', marcando que as duas têm erro' : '') +
        (objTxt ? ', com objetivo de ' + objTxt : '')
      : choice === 'nenhuma'
        ? 'tu marcaste que não dava pra escolher' +
          (objTxt ? ', com objetivo de ' + objTxt : '')
        : stars ? 'tu deste ' + stars + '/5' +
            (escalaLabel(stars) ? ' (' + escalaLabel(stars) + ')' : '')
          : 'teu comentário ficou guardado inteiro aí embaixo';
    // Sem comentario escrito, nunca dizer que leu comentario: fala so
    // do sinal real (escolha/nota). Thor-desafios sem retrucada idem.
    if (tipo === 'thor-desafios' && !comentarioReal)
      partes.push(quem + 'li tua avaliação da minha solução: ' +
        sinal + '.');
    else if (!comentarioReal && !comentario)
      partes.push(quem + 'sem comentário escrito nesse lance, o sinal ' +
        'que tu me deste foi: ' + sinal + '.');
    else
      partes.push(quem + 'li teu comentário e o sinal que tu me deste: ' +
        sinal + '.');
    partes.push(posicao ||
      'Minha dúvida honesta é o que pesou mais pra ti nesse lance: ' +
      'a posição, o tempo da decisão ou a execução.');
    if (provaAnexo) partes.push(provaAnexo);
    partes.push('Na reflexão das 04:00 vou reler esse lance com esse ' +
      'sinal do lado, sem fingir que já testei no jogo.');
  }
  partes.push(fechamentoCorrecaoThor(recibo));
  return partes.join(' ');
}
export function textoReciboInbox(recibo) {
  if (recibo?.interpretacaoConfianca === 'alta' && recibo.interpretacao)
    return 'Interpretação: “' + recibo.interpretacao + '”';
  if (recibo?.comentarioOriginal)
    return 'Teu comentário inteiro: “' + recibo.comentarioOriginal +
      '” Quer completar algo?';
  return 'Quer completar algo?';
}

export function dedupeDailyChallenges(challenges) {
  // Legado oficial-18h (= lance 1) + oficial-18h-1..5 no mesmo dia era 6/5
  // com lance 1 duplicado: o numerado manda, o legado sai da lista/contagem
  // (registro preservado no store, só não duplica na tela).
  const numbered = new Set(challenges
    .filter(c => /^oficial-18h-[1-5]$/.test(c.slot || ''))
    .map(c => c.date));
  const seen = new Set();
  return challenges.filter(c => {
    if ((c.slot || 'oficial-18h') === 'oficial-18h' && numbered.has(c.date)) return false;
    const key = c.date + ':' + (c.slot || 'oficial-18h');
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}

export function challengeCalendar(challenges, today, expectedReviewers = 2) {
  // Avaliação humana principal: 5 lances oficiais por dia. Dia legado com
  // 1 lance (slot oficial-18h) continua válido e mostra 1/5, sem expirar.
  const official = dedupeDailyChallenges(challenges).filter(c => isOfficialReviewSlot(c.slot || 'oficial-18h'));
  const byDate = new Map();
  for (const c of official) {
    if (!byDate.has(c.date)) byDate.set(c.date, []);
    byDate.get(c.date).push(c);
  }
  const start = official.length ? official.map(c => c.date).sort()[0] : today;
  const end = today >= start ? today : start;
  const out = [];
  for (let d = new Date(start + 'T12:00:00Z'); d.toISOString().slice(0, 10) <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    const day = (byDate.get(date) || []).sort((a, b) =>
      (reviewItemIndex(a.slot) || 0) - (reviewItemIndex(b.slot) || 0));
    if (!day.length) {
      out.push({ date, slot: 'oficial-18h', state: 'pendente', check: false,
        total: 0, expected: DAILY_REVIEW_COUNT, evaluatedByMeCount: 0 });
      continue;
    }
    const mine = day.filter(c => c.evaluatedByMe).length;
    const allMine = mine === day.length && day.length >= DAILY_REVIEW_COUNT;
    const both = day.length >= DAILY_REVIEW_COUNT && day.every(c =>
      (c.evaluatedCount ?? (c.evaluatedBy || []).length) >= Math.max(1, expectedReviewers));
    out.push({ date, slot: 'oficial-18h', playKey: day[0].playKey, playId: day[0].playId,
      playKeys: day.map(c => c.playKey),
      total: Math.min(day.length, DAILY_REVIEW_COUNT), expected: DAILY_REVIEW_COUNT, evaluatedByMeCount: mine,
      state: both ? 'concluido' : allMine ? 'avaliado' : 'disponivel',
      check: !!(allMine || both),
      recovered: day.some(c => !!c.generatedAt && c.generatedAt.slice(0, 10) > date) });
  }
  return out;
}
function dateSaoPauloOf(iso){const d=new Date(iso);if(Number.isNaN(d.getTime()))return null;const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);const v=t=>p.find(x=>x.type===t)?.value;return v('year')+'-'+v('month')+'-'+v('day');}
function yesterdaySaoPaulo(){const t=todaySaoPaulo();const d=new Date(t+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);}
function todaySaoPaulo(){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const v=t=>p.find(x=>x.type===t)?.value;return v('year')+'-'+v('month')+'-'+v('day');}

export function memoryStore() {
  const data = new Map();
  return {
    async get(key) { return data.has(key) ? structuredClone(data.get(key)) : null; },
    async setNew(key, value) {
      if (data.has(key)) return false;
      data.set(key, structuredClone(value)); return true;
    },
    // PATCH-FINAL: core usa store.set (lab/versions/latest); faltava
    // aqui e no wrapper de blobs — publicar lab quebrava.
    async set(key, value) { data.set(key, structuredClone(value)); return true; },
    async list(prefix) { return [...data.keys()].filter(k => k.startsWith(prefix)).sort(); },
    async delete(key) { return data.delete(key); },
    _data: data
  };
}

const b64u = bytes => Buffer.from(bytes).toString('base64url');
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return { key, sig: new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text))) };
}
async function sha(text) {
  return Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(text))).toString('hex');
}
async function secretEqual(a, b) {
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y); let m = 0;
  for (let i = 0; i < u.length; i++) m |= u[i] ^ v[i];
  return m === 0;
}
// Senha de avaliador criado pelo adm: só hash PBKDF2 no servidor, nunca texto.
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 210000 }, key, 256);
  return { algo: 'PBKDF2-SHA256', iterations: 210000,
    salt: Buffer.from(salt).toString('base64url'),
    hash: Buffer.from(bits).toString('base64url') };
}
export async function verifyPassword(password, stored) {
  if (!stored?.hash || !stored?.salt) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256',
      salt: Buffer.from(stored.salt, 'base64url'),
      iterations: stored.iterations || 210000 }, key, 256);
  return secretEqual(Buffer.from(bits).toString('base64url'), stored.hash);
}
export async function createSession(secret, reviewerId, role) {
  const now = Math.floor(Date.now() / 1000);
  const payload = b64u(enc.encode(JSON.stringify({ reviewerId, role, issuedAt: now, expiresAt: now + TTL, nonce: crypto.randomUUID() })));
  const { sig } = await hmac(secret, payload);
  return payload + '.' + b64u(sig);
}
export async function readSession(token, secret) {
  if (!token || token.length > 2048) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  try {
    const { key } = await hmac(secret, payload);
    const ok = await crypto.subtle.verify('HMAC', key, Buffer.from(signature, 'base64url'), enc.encode(payload));
    if (!ok) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (!REVIEWER_IDS.includes(data.reviewerId)) return null;
    if (data.expiresAt <= now || !(data.expiresAt > data.issuedAt)) return null; // sessao antiga (TTL anterior) continua valida ate expirar
    data.role = data.reviewerId === 'avaliador-1' ? 'owner' : 'guest'; // adm deriva do id, nao do token velho
    return data;
  } catch { return null; }
}
function cookieValue(request, name) {
  for (const item of String(request.headers.get('cookie') || '').split(';')) {
    const i = item.indexOf('=');
    if (i >= 0 && item.slice(0, i).trim() === name) return item.slice(i + 1).trim();
  }
  return '';
}
const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow', ...extra }
});
const text = (v, max = 200) => typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null;
const stars = v => Number.isInteger(v) && v >= 1 && v <= 5 ? v : null;

export function validatePlay(input) {
  const missionId = text(input?.missionId), replayId = text(input?.replayId, 300),
    matchId = text(String(input?.matchId ?? '')), playId = text(input?.playId, 300);
  if (!missionId || !replayId || !matchId || !playId) throw new Error('Jogada precisa de missionId, replayId, matchId e playId.');
  const frameStart = Number.isFinite(input.frameStart) ? input.frameStart : null;
  const frameEnd = Number.isFinite(input.frameEnd) ? input.frameEnd : null;
  if (frameStart !== null && frameEnd !== null && frameEnd < frameStart) throw new Error('Intervalo de frames inválido.');
  const players = Array.isArray(input.players) ? input.players.slice(0, 30).map(p => {
    const playerKey = text(String(p?.playerKey ?? ''), 300);
    if (!playerKey) throw new Error('Jogador sem playerKey explícito.');
    // Nunca inventar identidade/camisa/função: só o que veio cadastrado.
    return { playerKey, team: ['red', 'blue'].includes(p.team) ? p.team : null,
      label: text(p.label, 80), jersey: Number.isInteger(p.jersey) ? p.jersey : null,
      role: text(p.role, 40) };
  }) : [];
  if (players.length === 6) {
    const funcoesOk = time => players.filter(p => p.team === time)
      .map(p => String(p.role || p.label || '').trim().toUpperCase().split(/\s+/)[0])
      .sort().join(',') === 'GK,PV,VL';
    if (!funcoesOk('red') || !funcoesOk('blue'))
      throw new Error('Jogada exige GK, VL e PV em cada time (nunca dois PV).');
  }
  const samples = Array.isArray(input.samples) ? input.samples.slice(0, 2000) : [];
  return { missionId, replayId, matchId, playId, frameStart, frameEnd,
    title: text(input.title, 160), players, samples,
    evidence: Array.isArray(input.evidence) ? input.evidence.slice(0, 200) : [],
    thor: input.thor && typeof input.thor === 'object' ? {
      status: PLAY_RATINGS.has(input.thor.rating) ? 'known' : 'unknown',
      summary: text(input.thor.summary, 2000),
      rating: PLAY_RATINGS.has(input.thor.rating) ? input.thor.rating : null,
      bestOption: text(input.thor.bestOption, 500),
      reason: text(input.thor.reason, 2000),
      source: text(input.thor.source, 200),
      unknownReason: PLAY_RATINGS.has(input.thor.rating) ? null
        : text(input.thor.unknownReason, 500) ||
          'THOR ainda não sabe: não há opinião registrada dele para este lance.',
      expectedEvidence: input.thor.expectedEvidence ?? null } : null,
    // Origem rastreável (ex.: memória do THOR), só campos simples declarados.
    origin: input.origin && typeof input.origin === 'object' ? {
      kind: text(input.origin.kind, 60), source: text(input.origin.source, 120),
      sourceReplayId: text(String(input.origin.sourceReplayId ?? ''), 300),
      matchIndex: Number.isInteger(input.origin.matchIndex) ? input.origin.matchIndex : null,
      matchKey: text(input.origin.matchKey, 340),
      sampleIndex: Number.isInteger(input.origin.sampleIndex) ? input.origin.sampleIndex : null,
      windowStartIndex: Number.isInteger(input.origin.windowStartIndex) ? input.origin.windowStartIndex : null,
      windowEndIndex: Number.isInteger(input.origin.windowEndIndex) ? input.origin.windowEndIndex : null,
      decisionSampleOffset: Number.isInteger(input.origin.decisionSampleOffset) ? input.origin.decisionSampleOffset : null,
      windowSeconds: Number.isFinite(input.origin.windowSeconds) ? input.origin.windowSeconds : null,
      windowEndReason: text(input.origin.windowEndReason, 40),
      windowMaxSeconds: Number.isFinite(input.origin.windowMaxSeconds) ? input.origin.windowMaxSeconds : null
    } : null };
}
// Regra de duração da avaliação (30/12/2026, jojos): nos 5 lances do
// dia, duas de até 30s, uma de no máximo 20s e as outras duas entre
// 10s e 20s. Ordenando da maior pra menor: 1ª/2ª <= 30s, 3ª <= 20s,
// 4ª/5ª entre 10s e 20s (conjunto completo de 5).
export const REGRA_DURACAO_AVALIACAO = { tetoSegundos: 30,
  maxLongas: 2, longaAcimaDeSegundos: 20, maxAte20OuMais: 3, curtaMinSegundos: 10, curtaMaxSegundos: 20 };
// Duração conhecida da jogada, em segundos, ou null se nada declara.
// Vale a MAIOR fonte declarada (janela da origem, frames, amostras):
// nenhuma fonte pode esconder uma jogada mais longa que o teto.
// Amostra sem frame/tick segue a mesma conta da tela (tick = i*5, 60fps).
export function duracaoJogadaSegundos(play) {
  if (!play || typeof play !== 'object') return null;
  const fontes = [];
  const janela = play.origin?.windowSeconds ?? play.provenance?.windowSeconds
    ?? play.durationSeconds;
  if (Number.isFinite(janela) && janela > 0) fontes.push(janela);
  if (Number.isFinite(play.frameStart) && Number.isFinite(play.frameEnd)
      && play.frameEnd > play.frameStart)
    fontes.push((play.frameEnd - play.frameStart) / 60);
  const samples = Array.isArray(play.samples) ? play.samples : [];
  const ticks = samples.map(sm => Number.isFinite(sm?.frame) ? sm.frame
    : Number.isFinite(sm?.tick) ? sm.tick : null).filter(v => v !== null);
  if (ticks.length >= 2 && Math.max(...ticks) > Math.min(...ticks))
    fontes.push((Math.max(...ticks) - Math.min(...ticks)) / 60);
  else if (samples.length > 1) fontes.push((samples.length - 1) * 5 / 60);
  return fontes.length ? Math.max(...fontes) : null;
}
// Valida um conjunto (parcial, durante a geração um a um, ou os 5).
// Duração desconhecida (null) não conta nas cotas, salvo
// exigirConhecidas — aí conjunto sem duração provada não passa.
export function validarDuracoesAvaliacao(duracoes, { exigirConhecidas = false } = {}) {
  const EPS = 0.02; // frame inclusivo/rounding nao estoura a cota
  const lista = Array.isArray(duracoes) ? duracoes : [];
  const conhecidas = lista.filter(d => Number.isFinite(d) && d > 0);
  const longas = conhecidas.filter(d => d > 20 + EPS).length;
  const ate20OuMais = conhecidas.filter(d => d >= 20 - EPS).length;
  const ordenadas = [...conhecidas].sort((a, b) => b - a);
  const curtasFora = lista.length >= 5
    ? ordenadas.slice(3).filter(d => d < 10 - EPS || d > 20 + EPS).length : 0;
  const erro = conhecidas.some(d => d > 30 + EPS)
      ? 'Jogada passa do teto de 30s da avaliação.'
    : longas > REGRA_DURACAO_AVALIACAO.maxLongas
      ? 'Avaliação: no máximo duas jogadas longas (até 30s); as outras são de até 20s e menores que 20s.'
    : ate20OuMais > REGRA_DURACAO_AVALIACAO.maxAte20OuMais
      ? 'Avaliação: só uma jogada de até 20s além das duas longas; as outras duas são menores que 20s.'
    : curtasFora > 0
      ? 'Avaliação: as duas jogadas curtas ficam entre 10s e 20s.'
    : exigirConhecidas && conhecidas.length !== lista.length
      ? 'Avaliação: duração da jogada sem prova (janela/frames/amostras) não entra.'
    : null;
  return { ok: !erro, erro, longas, ate20OuMais,
    curtas: conhecidas.length - ate20OuMais,
    desconhecidas: lista.length - conhecidas.length };
}
// aud71 (2/5): gerador tenta proximo candidato ate fechar 5 dentro
// da cota, sem afrouxar regra. Candidato fora da cota e pulado.
export function selecionarCandidatosAvaliacao(candidatos, jaEscolhidas=[]) {
  // jojos1914: backtracking — recusa de cota/repetido tenta substituto
  // e desfaz escolha anterior se ela travou o fechamento dos 5.
  // Cota validada desde o slot 1 (parcial tambem), dedupe por playId.
  const base = [...jaEscolhidas];
  const idsBase = new Set(base.map(c => String(c?.playId ?? '')));
  const pool = (candidatos || []).filter(c =>
    c && !idsBase.has(String(c.playId ?? '')));
  const pulados = [];
  const okParcial = lista => validarDuracoesAvaliacao(
    lista.map(duracaoJogadaSegundos), { exigirConhecidas: true }).ok;
  const busca = (escolhidos, i) => {
    if (escolhidos.length >= 5)
      return validarDuracoesAvaliacao(escolhidos.map(duracaoJogadaSegundos),
        { exigirConhecidas: true }).ok ? escolhidos : null;
    if (i >= pool.length) return null;
    if (escolhidos.length + (pool.length - i) < 5) return null;
    const c = pool[i];
    const repetido = escolhidos.some(x =>
      String(x.playId ?? '') === String(c.playId ?? ''));
    if (!repetido && okParcial([...escolhidos, c])) {
      const r = busca([...escolhidos, c], i + 1);
      if (r) return r;
    } else if (!repetido) {
      pulados.push({ candidato: c, erro: 'cota desde o slot 1: fora da cota, substituto tentado' });
    } else {
      pulados.push({ candidato: c, erro: 'playId repetido, substituto tentado' });
    }
    return busca(escolhidos, i + 1);
  };
  const achou = busca(base, 0);
  const escolhidos = achou || base;
  return { escolhidos, pulados, completo: escolhidos.length === 5,
    faltam: Math.max(0, 5 - escolhidos.length) };
}
// aud77 (bifurcação 29/12 HTTP400 GK/VL/PV): candidato sem GK,VL,PV
// por time é pulado e o gerador tenta substituto da MESMA categoria
// até fechar 1 com_bola + 1 sem_bola + 1 defensiva; regra não afrouxa.
export function estadoBifurcacaoValido(item) {
  const players = item?.initialState?.players || [];
  if (players.length !== 6) return false;
  const copia = players.map(p => ({ ...p, id: String(p.id) }));
  try { normalizeBifurcationRoles(copia); } catch { return false; }
  const ok = time => copia.filter(p => p.team === time)
    .map(p => String(p.role || p.label || '').trim().toUpperCase().split(/\s+/)[0])
    .sort().join(',') === 'GK,PV,VL';
  return ok('red') && ok('blue') &&
    copia.some(p => p.id === String(item.focalPlayerId ?? ''));
}
export function selecionarCandidatosBifurcacao(candidatos, jaEscolhidos=[]) {
  const escolhidos=[...jaEscolhidos], pulados=[];
  const cats=new Set(escolhidos.map(i=>i.category));
  const plays=new Set(escolhidos.map(i=>i.playId));
  for (const c of candidatos||[]) {
    if (escolhidos.length>=3) break;
    if (!['com_bola','sem_bola','defensiva'].includes(c?.category) ||
        cats.has(c.category) || plays.has(c.playId)) {
      pulados.push({candidato:c,erro:'categoria/playId repetido'}); continue;
    }
    if (!estadoBifurcacaoValido(c)) {
      pulados.push({candidato:c,erro:'sem GK, VL e PV em cada time; tenta substituto'});
      continue;
    }
    escolhidos.push(c); cats.add(c.category); plays.add(c.playId);
  }
  return {escolhidos,pulados,completo:escolhidos.length===3,
    faltam:Math.max(0,3-escolhidos.length),
    categoriasFaltando:['com_bola','sem_bola','defensiva'].filter(c=>!cats.has(c))};
}
// aud59: joinha/dislike campo proprio (nunca marca no comentario).
export function cleanFeedbackReaction(v) {
  return v === 'joinha' || v === 'dislike' ? v : null;
}
export function semMarcaFeedback(t) {
  return String(t || '').replace(/^\[feedback: (joinha|dislike)\]\s*/, '');
}
// aud59: % passe (e qualquer fundamento) garantido no servidor a partir
// de counts/denominators; sem denominador, deriva das features reais da
// categoria passes (count/total). Sem dado real = sem %, nada inventado.
export function completarPercentuais(f) {
  if (!f || typeof f !== 'object') return f;
  f.counts = f.counts && typeof f.counts === 'object' ? f.counts : {};
  f.denominators = f.denominators && typeof f.denominators === 'object' ? f.denominators : {};
  f.percentuais = f.percentuais && typeof f.percentuais === 'object' ? f.percentuais : {};
  const feats = f.categoriasReais?.passes?.features;
  if (Array.isArray(feats) && feats.length &&
      !(Number(f.denominators.Passe) > 0)) {
    let c = 0, d = 0;
    for (const x of feats) {
      const total = Number(x?.total), count = Number(x?.count);
      if (Number.isFinite(total) && total > 0 && Number.isFinite(count)) {
        c += Math.max(0, count); d += total;
      }
    }
    if (d > 0) {
      if (!(Number(f.counts.Passe) > 0)) f.counts.Passe = c;
      f.denominators.Passe = d;
    }
  }
  for (const [k, v] of Object.entries(f.counts)) {
    const den = Number(f.denominators[k]);
    if (Number.isFinite(Number(v)) && den > 0 &&
        !Number.isFinite(Number(f.percentuais[k])))
      f.percentuais[k] = Math.round(Number(v) / den * 1000) / 10;
  }
  return f;
}
export function validateReview(input, play) {
  const playStars = stars(input?.stars);
  if (!playStars) throw new Error(
    'Escala do lance: escolhe 1 Muito ruim, 2 Ruim, 3 Mais ou menos, 4 Bom ou 5 Muito bom.');
  const comment = semMarcaFeedback(
    typeof input.comment === 'string' ? input.comment : '');
  if (comment.length > 8000) throw new Error('Comentário longo demais.');
  // Aspectos (e qualquer campo extra tipo aquecimento, via references)
  // são OPCIONAIS: ausente/em branco/inválido simplesmente não entra —
  // nunca bloqueia o envio e nunca vira zero nem nota inventada.
  const aspects = {};
  for (const a of ASPECTS) if (PLAY_RATINGS.has(input.aspects?.[a])) aspects[a] = input.aspects[a];
  const known = new Set((play.players || []).map(p => p.playerKey));
  // Jogadores são OPCIONAIS e parciais: lista vazia/ausente é válida;
  // entrada em branco é ignorada, nunca vira nota. Só quem foi avaliado
  // (nota 1-5 ou Não sei avaliar) entra no registro/absorção.
  const playerRatingsPorJogador = new Map();
  for (const p of (Array.isArray(input.playerRatings) ? input.playerRatings : [])) {
    const emBranco = !p || (!p.stars && p.naoSeiAvaliar !== true &&
      (!p.rating || p.rating === 'em_branco') &&
      !(typeof p.comment === 'string' && p.comment.trim()));
    if (emBranco) continue;
    if (!known.has(p?.playerKey)) throw new Error('Jogador avaliado não pertence à jogada cadastrada.');
    const naoSei = p.naoSeiAvaliar === true || p.rating === 'nao_sei';
    if (naoSei) {
      playerRatingsPorJogador.set(p.playerKey, { playerKey: p.playerKey,
        rating: 'nao_sei', stars: null, naoSeiAvaliar: true,
        scaleVersion: ESCALA_UNIFICADA, scaleLabel: 'Não sei avaliar',
        comment: typeof p.comment === 'string' ? p.comment.slice(0, 2000) : '' });
      continue;
    }
    const s = stars(p.stars);
    if (!s && typeof p.comment === 'string' && p.comment.trim()) {
      playerRatingsPorJogador.set(p.playerKey, { playerKey: p.playerKey,
        rating: null, stars: null, naoSeiAvaliar: false,
        scaleVersion: ESCALA_UNIFICADA, scaleLabel: null,
        comment: p.comment.slice(0, 2000) });
      continue;
    }
    if (!s && PLAYER_RATINGS.has(p.rating)) {
      // Só o rótulo (bom/neutro/ruim), sem estrela: opcional não bloqueia.
      // Guarda o que foi marcado, stars null — branco nunca vira zero.
      playerRatingsPorJogador.set(p.playerKey, { playerKey: p.playerKey,
        rating: p.rating, stars: null, naoSeiAvaliar: false,
        scaleVersion: ESCALA_UNIFICADA, scaleLabel: null,
        comment: typeof p.comment === 'string' ? p.comment.slice(0, 2000) : '' });
      continue;
    }
    if (!s) throw new Error(
      'Escala do jogador: 1 Muito ruim a 5 Muito bom, Não sei avaliar ou deixar em branco.');
    playerRatingsPorJogador.set(p.playerKey, { playerKey: p.playerKey,
      rating: playerRatingFromStars(s), stars: s, naoSeiAvaliar: false,
      scaleVersion: ESCALA_UNIFICADA, scaleLabel: escalaLabel(s),
      comment: typeof p.comment === 'string' ? p.comment.slice(0, 2000) : '' });
  }
  const playerRatings = [...playerRatingsPorJogador.values()];
  // rating categorico derivado da escala so pra compatibilidade interna;
  // a fonte de verdade nova e stars + scaleVersion.
  return { feedbackReaction: cleanFeedbackReaction(input.feedbackReaction),
    rating: ratingFromStars(playStars), stars: playStars,
    scaleVersion: ESCALA_UNIFICADA, scaleLabel: escalaLabel(playStars),
    aspects, playerRatings, comment,
    references: input.references && typeof input.references === 'object' ? input.references : {} };
}
// Diario humano basico com alma: numero DENTRO da frase, nunca log
// cru tipo "movement.apoio: 2292 -> 13142". Sem inventar dado: so
// reescreve a linha que ja existe.
const DIARIO_NOMES = { 'terceiro homem': 'o terceiro homem',
  apoio: 'o apoio sem bola', 'atração de pressão': 'a atração de pressão',
  'corrida sem bola': 'a corrida sem bola',
  'passe sob pressão': 'o passe sob pressão',
  'tabelinha / devolução': 'a tabelinha e a devolução',
  'passe em profundidade': 'o passe em profundidade',
  'virada de jogo': 'a virada de jogo' };
export function humanizaLinhaDiario(linha) {
  let l = String(linha || '').replace(/\*\*/g, '').trim();
  const m = l.match(/^(?:passes|movement|finalizacao|goleiro)\.(.+?):\s*([\d.,]+)\s*(?:→|->)\s*([\d.,]+)(?:\s*\(\+?[\d.,]+\))?\.?$/i);
  if (m) {
    const nome = DIARIO_NOMES[m[1].trim().toLowerCase()] || m[1].trim();
    const finais = ['Ver mais não prova que eu escolhi bem, mas eu tô enxergando o jogo com outros olhos.',
      'Isso me chama atenção, mas ainda preciso separar sinal de costume.',
      'Não vou fingir que entendi tudo: é evidência nova pra eu testar.',
      'O número subiu; minha dúvida é se a escolha melhorou junto.',
      'É um padrão que eu quero conferir nos próximos replays.',
      'Pra mim isso é pista, não prova — e pista boa eu guardo.'];
    return nome.charAt(0).toUpperCase() + nome.slice(1) + ' ganhou evidência: saiu de ' + m[2] +
      ' pra ' + m[3] + ' registros no que eu estudei. ' +
      finais[(nome.length + Number(m[3].replace(/\D/g,''))) % finais.length];
  }
  l = l.replace(/A base tem \d+ partidas aceitas para uma referência inicial de 50; ainda é uma amostra pequena\./g,
      'A versão publicada antiga tinha 43 partidas aceitas; a memória atual é maior e a tela confere o número real, então não trato 43 como base de hoje.')
    .replace(/promissora_mas_nao_comprovada/g, 'promissora, mas não comprovada')
    .replace(/repeticao_acima_do_aceitavel/g, 'repetição acima do aceitável')
    .replace(/originalidade_nao_comprovada/g, 'originalidade ainda não comprovada')
    .replace(/\b(originality)\b/g, 'originalidade')
    .replace(/\b(fingerprint|fingerprints)\b/g, 'desenho repetido da jogada')
    .replace(/solução\(ões\)/g, 'solução a mais')
    .replace(/^(?:passes|movement|finalizacao|goleiro)\./i, '')
    .replace(/Veredito atual:\s*/i, 'Meu veredito sobre mim mesmo: ')
    .replace(/Registros observados:\s*/i, 'O que eu vi de verdade: ')
    .replace(/Autoavaliação gerada por regras explícitas[^.]*\./i,
      'Isso eu escrevi a partir dos números que eu tenho hoje, sem inventar o resto.');
  return l;
}
// Stats DELE no inbox: so se houver contagem real de simulacao no
// recibo (outcomeCounts). Sem dado real, null — nunca inventar gol%.
export function statsThorInbox(recibo = {}) {
  const fontes = [recibo.branchStats, recibo.thorStats,
    recibo.simulation?.branches, recibo.minhaResposta?.branchStats];
  for (const f of fontes) {
    if (!f || typeof f !== 'object') continue;
    const partes = [];
    for (const lado of ['A', 'B']) {
      const oc = f[lado]?.outcomeCounts || f[lado];
      if (!oc || typeof oc !== 'object') continue;
      const total = Object.values(oc).reduce((a, v) =>
        a + (Number(v) || 0), 0);
      if (!total) continue;
      const pct = k => Math.round((Number(oc[k]) || 0) / total * 100);
      partes.push('opção ' + lado + ': sai gol em ' + pct('goal') +
        '% (' + (Number(oc.goal) || 0) + '/' + total + '), posse ' +
        pct('possession') + '%'); // gol contra: fato relativo, fora da mente/nota
    }
    if (partes.length)
      return 'Nos meus números dessa jogada: ' + partes.join(' · ') + '.';
  }
  return null;
}
// blobs-fix0105: token expirado nao se conserta repetindo no mesmo
// client. Store recria o client a cada operacao; aqui no maximo 1
// repeticao e disjuntor de 15s pra registry nao gastar 21s x 8.
export function wrapStoreRetry(storeRaw){
 let blockedUntil=0, blockedErr=null;
 const retry=async(fn)=>{
  if(Date.now()<blockedUntil) throw blockedErr;
  try{return await fn();}catch(e){
   const m=String(e?.message||e);
   if(!/token|expired|blobs|internal/i.test(m)) throw e;
   await new Promise(r=>setTimeout(r,150));
   try{return await fn();}catch(e2){
    if(/failed to decode token|token expired/i.test(String(e2?.message||e2))){
     blockedUntil=Date.now()+15000; blockedErr=e2;}
    throw e2;}}};
 return {get:k=>retry(()=>storeRaw.get(k)),list:p=>retry(()=>storeRaw.list(p)),
  setNew:(k,v)=>retry(()=>storeRaw.setNew(k,v)),
  set:(k,v)=>retry(()=>storeRaw.set?storeRaw.set(k,v):(async()=>{await storeRaw.delete(k).catch(()=>{});return storeRaw.setNew(k,v);})()),
  delete:k=>retry(()=>storeRaw.delete(k))};}
// Nome real só de quem jogou (HBRA API/parser). Chat do replay
// ("Gol de giu", "Velocidade da bola") nunca vira jogador.
// nickreal-fix0111: definicao recolocada (blobs-fix0105 engoliu na regex).
export const CHAT_NOME_RE = /^(gol|assist[êe]ncia|velocidade|posse|sequ[êe]ncia|current|streak|valendo|pode ir|a lista|a equipe|o primeiro|t[áa] l[áa]|vamos|vamo|bola|mente|cara|bora)\b|banidos|venceu|a marcar vence|de bola$/i;
export function nickReal(nome) {
  const n = String(nome || '').trim();
  return n.length >= 2 && n.length <= 60 && !CHAT_NOME_RE.test(n) &&
    !/^(GK|VL|PV)\s+(azul|vermelho)$/i.test(n) &&
    !/^(red|blue|azul|vermelho)$/i.test(n) && !/^[a-z]{2}$/.test(n);
}
export const FONTE_NOME_REAL = f =>
  /hbra-api|parser-real|quem-jogou/i.test(String(f || ''));

// Cofre decide mais: toda jogada ganha nota 1-10 do THOR + critério
// escrito; bom/ruim nascem da nota, dúvida só com motivo explicado.
// Não força 50% bom/ruim: força decisão fundamentada nos números dele.
export function decidirJogadaCofre(e) {
  const pref = e?.opiniao?.preferred === 'B' ? 'B' : 'A';
  const pA = Number.isFinite(e?.opiniao?.probabilityA)
    ? e.opiniao.probabilityA : 0.5;
  const p = pref === 'A' ? pA : 1 - pA;
  const hPref = pref === 'A' ? e?.numbers?.heuristicA : e?.numbers?.heuristicB;
  const hOther = pref === 'A' ? e?.numbers?.heuristicB : e?.numbers?.heuristicA;
  const diff = Number.isFinite(hPref) && Number.isFinite(hOther)
    ? hPref - hOther : 0;
  const nota = Math.round(Math.max(1, Math.min(10,
    5 + (p - 0.5) * 8 + Math.tanh(diff) * 1.2)) * 10) / 10;
  const marca = nota >= 6.2 ? 'bom' : nota <= 4.8 ? 'ruim' : 'duvida';
  const opcao = e?.numbers?.opcoes?.[pref === 'A' ? 0 : 1]?.[0] || 'opção';
  const categoria = String(e?.category || 'lance').replace(/_/g, ' ');
  const criterio = marca === 'bom'
    ? 'acho bom: ' + opcao + ' em ' + categoria + ' me convence com ' +
      Math.round(p * 100) + '% de convicção e vantagem nos números'
    : marca === 'ruim'
      ? 'acho ruim: nem a melhor opção (' + opcao + ') passa do meu ' +
        'critério em ' + categoria + ' (' + Math.round(p * 100) +
        '% de convicção), as duas são fracas'
      : 'dúvida explicada: ' + opcao + ' em ' + categoria + ' fica no ' +
        'meio (' + Math.round(p * 100) + '% de convicção); falta separar ' +
        'se é escolha, tempo ou posição anterior';
  return { ...e, marca, notaThor: nota, criterioDecisao: criterio,
    duvidaMotivo: marca === 'duvida' ? criterio : null };
}
export const decidirCofre = entries => (entries || []).map(decidirJogadaCofre);
// Forca duvida PROPRIA com replay (jojos 29/12): entrada do estudo de
// replay guarda numeros (bola, 6 jogadores, opcoes A/B com alvo). A cena
// e RECONSTRUIDA desse estado guardado - rotulada assim, nunca fingindo
// frame original nem pegando bifurcacao/desafio/avaliacao.
export const ROTULO_OPCAO_COFRE = { pass:'passar a bola', passe:'passar a bola',
  shoot:'chutar', chute:'chutar', run:'correr com a bola', dribble:'driblar',
  press:'pressionar quem tá com a bola', cover:'cobrir a linha do gol',
  hold:'segurar a posicao', support:'dar apoio', clear:'tirar a bola da area',
  wall:'usar a parede', recuo:'recuar pra reorganizar' };
export const rotuloOpcaoCofre = o => {
  const kind = Array.isArray(o) ? o[0] : o;
  return ROTULO_OPCAO_COFRE[String(kind||'').toLowerCase()] || String(kind||'opcao').replace(/_/g,' ');
};
// Jogada REAL do cofre (jojos 29/12): um replay so, sem ramo A/B, sem
// cena reconstruida/inventada. Frames reais guardados pelo estudo de
// replay: cena.jogada (novo) ou cena.A real antiga (nunca reconstruida).
// Duracao: a jogada inteira ate o desfecho, teto de 30s, velocidade
// normal (tick/60). Sem frame real = sem duvida, declara honesto.
export function jogadaRealCofre(e) {
  const c = e?.cena || {};
  if (c.reconstruida) return null;
  const frames = Array.isArray(c.jogada) && c.jogada.length ? c.jogada
    : Array.isArray(c.frames) && c.frames.length ? c.frames
    : Array.isArray(c.A) && c.A.length ? c.A : null;
  if (!frames || frames.length < 2) return null;
  // auditoria 30/12: cena real >30s ou sem tick era descartada e o
  // cofre zerava. Corta nos 30s (frames reais) e normaliza tick
  // ausente pelo indice, sem inventar cena.
  let fs = frames;
  const t0 = Number(fs[0]?.tick) || 0;
  let t1 = Number(fs[fs.length-1]?.tick) || 0;
  if (!(t1 > t0)) {
    fs = fs.map((f,i) => ({ ...f, tick: i*6 }));
    t1 = fs[fs.length-1].tick;
  } else if ((t1-t0)/60 > 30) {
    fs = fs.filter(f => ((Number(f?.tick)||0)-t0)/60 <= 30);
    if (fs.length < 2) fs = frames.slice(0,2);
    t1 = Number(fs[fs.length-1]?.tick) || t0;
  }
  const duracaoSeg = Math.round(Math.max(0.1,(t1-t0)/60)*10)/10;
  return { frames: fs, duracaoSeg, focalId: c.focalId ?? null,
    resultado: c.resultado || e?.resultado || null };
}

// Mesma jogada nao entra duas vezes nas 3 duvidas (jojos 29/12: a 2 e
// a 3 eram a mesma). Duas entradas sao a mesma jogada se os frames se
// sobrepoem no tempo e a bola esta no mesmo lugar nos ticks comuns,
// ou se a assinatura da bola (inicio/meio/fim) bate.
export function mesmaJogadaCofre(a, b) {
  const fa = jogadaRealCofre(a)?.frames, fb = jogadaRealCofre(b)?.frames;
  if (!fa || !fb) return false;
  // Replay de origem diferente = jogada diferente, mesmo se os ticks
  // e a bola coincidirem (tick recomeca em cada partida).
  if (a?.origemReplay && b?.origemReplay &&
      String(a.origemReplay) !== String(b.origemReplay)) return false;
  const bola = f => Array.isArray(f?.ball) ? f.ball
    : f?.ball ? [f.ball.x, f.ball.y] : null;
  const ass = fr => [fr[0], fr[Math.floor(fr.length/2)], fr[fr.length-1]]
    .map(f => { const p = bola(f); return p
      ? Math.round(p[0]/10)+','+Math.round(p[1]/10) : '?'; }).join('|');
  const sobrepoe = Number(fa[0].tick) <= Number(fb[fb.length-1].tick) &&
    Number(fb[0].tick) <= Number(fa[fa.length-1].tick);
  if (sobrepoe && ass(fa) === ass(fb)) return true;
  const porTick = new Map(fb.map(f => [Number(f.tick), bola(f)]));
  let comuns = 0, perto = 0;
  for (const f of fa) {
    const pb = porTick.get(Number(f.tick)), pa = bola(f);
    if (!pa || !pb) continue;
    comuns++;
    if (Math.hypot(pa[0]-pb[0], pa[1]-pb[1]) <= 30) perto++;
  }
  const menor = Math.min(fa.length, fb.length);
  return comuns >= menor * 0.5 && perto >= comuns * 0.8;
}
// Motivo da duvida variado: categoria + opcoes + convicção + o que falta
// separar muda por tipo de lance. Nada de mesma frase pra todo mundo.
// Quem e o jogador da duvida (jojos 29/12: "ele nao diz quem; quero
// que ele digite GK red"): focal da cena (anel amarelo no campinho)
// vira nome falado "GK vermelho"/"PV azul" no texto, nos botoes e
// nas perguntas. Sem focal gravado, declara sem inventar quem.
export function quemDuvidaCofre(e) {
  const cor = t => t === 'blue' ? 'azul' : t === 'red' ? 'vermelho' : null;
  const q0 = e?.quem;
  if (q0?.role && cor(q0.team))
    return { id: q0.id ?? null, team: q0.team, role: q0.role,
      label: q0.role + ' ' + cor(q0.team) };
  const jog = jogadaRealCofre(e);
  const focalId = jog?.focalId ?? e?.cena?.focalId ?? null;
  if (focalId != null && jog?.frames) {
    for (const f of jog.frames) {
      for (const q of (f.players || f.entities || [])) {
        const id = Array.isArray(q) ? q[0] : q?.id;
        if (String(id) !== String(focalId)) continue;
        const team = Array.isArray(q) ? q[1] : q?.team;
        const role = Array.isArray(q) ? q[2] : q?.role;
        if (role && cor(team))
          return { id, team, role, label: role + ' ' + cor(team) };
      }
    }
  }
  return null;
}
export function motivoDuvidaCofre(e) {
  // UMA jogada real do cofre, sem ramo A/B (jojos 29/12). Duvida bem
  // explicada em portugues normal, dizendo QUEM (GK vermelho etc.,
  // anel amarelo): o que aconteceu, onde ele travou e o que ele quer
  // que o jojos julgue. Nada de "prefiro o A", nada de "ele" solto.
  const pref = e?.opiniao?.preferred==='B'?'B':'A';
  const pA = Number.isFinite(e?.opiniao?.probabilityA)?e.opiniao.probabilityA:0.5;
  const conv = Math.round((pref==='A'?pA:1-pA)*100);
  const cat = String(e?.category||'lance').replace(/_/g,' ');
  const nota = Number.isFinite(Number(e?.notaThor)) ? Number(e.notaThor) : null;
  const quem = quemDuvidaCofre(e);
  const Q = quem ? 'o ' + quem.label : 'o jogador do anel amarelo';
  const Qc = Q.charAt(0).toUpperCase() + Q.slice(1);
  const ehGK = quem?.role === 'GK';
  const cenaTxt = ehGK && cat==='defensiva'
    ? Qc+' é o goleiro e o outro time tá atacando: ele tem que decidir '+
      'se sai pra abafar quem tá com a bola ou se fica na linha do gol.'
    : ehGK && cat==='com bola'
    ? Qc+' tá com a bola no pé: precisa decidir se sai jogando com o '+
      'time ou se solta a bola rápido pra frente.'
    : ehGK
    ? Qc+' tá sem a bola e precisa se posicionar: fechar o ângulo do '+
      'chute ou adiantar pra cortar o passe antes dele chegar.'
    : { 'com bola':Qc+' tá com a bola e precisa decidir rápido: '+
        'continuar a jogada, passar pra quem tá livre ou chutar antes que fechem ele.',
      'sem bola':Qc+' tá sem a bola e precisa se posicionar: fechar a linha '+
        'do passe, dar apoio pra quem tá com a bola ou atacar o espaço livre.',
      'defensiva':'O outro time tá atacando e '+Q+' precisa defender: sair pra '+
        'pressionar quem tá com a bola ou ficar cobrindo a linha do gol.' }[cat]
      || 'É um lance que ele guardou no cofre porque não conseguiu fechar a leitura dele.';
  const travou = ehGK && cat==='defensiva'
    ? 'Minha dúvida é se sair pra abafar ali abre o gol atrás dele '+
      'ou se ficar na linha deixa o chute livre na frente.'
    : { 'com bola':'Minha dúvida é se a decisão dele na hora foi a certa '+
        'ou se ele demorou e deixou a jogada morrer.',
      'sem bola':'Minha dúvida é se ele se posicionou onde a jogada pedia '+
        'ou se só correu atrás dela e chegou atrasado.',
      'defensiva':'Minha dúvida é se pressionar ali abre o gol atrás dele '+
        'ou se ficar cobrindo deixa o chute livre na frente.' }[cat]
      || 'Minha dúvida é se a leitura dele dessa jogada tá certa ou errada.';
  let tema = e?.temaDuvida || null;
  if (tema && ehGK) tema = tema
    .replace(/pressionar/g,'sair pra abafar')
    .replace(/cobrir deixa/g,'ficar na linha deixa')
    .replace(/cobrir/g,'ficar na linha');
  return 'Eu guardei essa jogada no meu cofre porque fiquei em dúvida nela ('+cat+'). '+
    'Minha dúvida é n'+Q+' — o do anel amarelo no campinho. '+
    cenaTxt+' '+travou+' Dei nota '+(nota??'sem dados')+'/10 pra jogada, com só '+
    conv+'% de convicção — ou seja, quase empatou na minha cabeça e eu não '+
    'consigo separar sozinho se foi escolha errada, tempo errado ou posição '+
    'anterior errada.'+(tema?' O que eu fico pensando durante o dia e: '+tema+'.':'')+' Assiste a jogada inteira (um replay só, sem ramo A/B) '+
    'e me diz: foi bom, foi ruim ou é dúvida mesmo? E me explica onde eu li errado.';
}

// Botoes da duvida (jojos 29/12): 3-5 opcoes geradas da duvida dele,
// CONDIZENDO com quem e o jogador (GK nao "pressiona", GK sai pra
// abafar ou fica na linha; PV sem bola fecha linha/apoia). Marca
// quantas quiser (todas) + texto. Ajuda ele a pensar: resposta vira
// reflexao estruturada, nao ordem. Ele faz mais perguntas depois.
export function botoesDuvidaCofre(e) {
  // jojos1925-botoes-reais: botao e a duvida dele nesta jogada, nao tabela.
  // Sai da nota, da conviccao, do tema que ele fica pensando, de quem e
  // o jogador do anel e do criterio mais fraco/forte DESTA entrada.
  const cat = String(e?.category || 'lance').replace(/_/g, ' ');
  const quem = quemDuvidaCofre(e);
  const Q = quem ? 'o ' + quem.label : 'o jogador do anel amarelo';
  const nota = Number.isFinite(Number(e?.notaThor)) ? Number(e.notaThor) : null;
  const pref = e?.opiniao?.preferred === 'B' ? 'B' : 'A';
  const pA = Number.isFinite(e?.opiniao?.probabilityA) ? e.opiniao.probabilityA : 0.5;
  const conv = Math.round((pref === 'A' ? pA : 1 - pA) * 100);
  const tema = String(e?.temaDuvida || '').trim();
  const crits = Object.entries(e?.criterios || {})
    .map(([c, v]) => [c, Number(v?.nota ?? v)]).filter(([, v]) => Number.isFinite(v))
    .sort((a, b) => a[1] - b[1]);
  const rotulo = { passe: 'o passe', decisao: 'a decisao', gk: 'fechar o gol', posicao: 'a posicao' };
  const botoes = [];
  if (tema) botoes.push('E isso mesmo que eu fico pensando: ' + tema);
  if (nota !== null) botoes.push('Minha nota ' + nota + '/10 pra ' + Q + ' ta certa');
  botoes.push('Com so ' + conv + '% de conviccao eu li certo, nao travei');
  botoes.push('Travei no tempo da decisao d' + Q + ' (' + cat + ')');
  if (crits.length) botoes.push('O ponto fraco foi ' + (rotulo[crits[0][0]] || crits[0][0]) + ' (' + crits[0][1] + '/10)');
  botoes.push('A posicao anterior d' + Q + ' ja tava errada');
  return [...new Set(botoes)].slice(0, 6);
}
export function perguntasDuvidaCofre(e, marcados=[]) {
  const cat = String(e?.category||'lance').replace(/_/g,' ');
  const quem = quemDuvidaCofre(e);
  const Q = quem ? 'o ' + quem.label : 'esse jogador';
  const base = [
    { pergunta:'Se essa mesma jogada voltar amanhã, o que eu olho primeiro n'+Q+' pra não travar de novo?',
      botoes:['Quem tá livre','A linha do gol','O tempo da decisão','A posição anterior'] },
    { pergunta:'O erro maior d'+Q+' aqui foi de escolha, de tempo ou de posição anterior?',
      botoes:['Escolha','Tempo','Posição anterior','Não foi erro'] } ];
  if (quem?.role==='GK' && cat==='defensiva') base.push({
    pergunta:'Quando '+Q+' sai pra abafar, quem tem que fechar atrás dele?',
    botoes:['O VL fecha a linha','O PV volta pra cobrir','Ninguém, fica o buraco mesmo','Depende de onde tá a bola'] });
  else if (cat==='defensiva') base.push({ pergunta:'Quando '+Q+' sai pra pressionar, quem tem que fechar atrás dele?',
    botoes:['O GK sai junto','O VL fecha a linha','Ninguém, fica o buraco mesmo','Depende de onde tá a bola'] });
  else if (cat==='com bola') base.push({ pergunta:'Com a bola ali, o que pesa mais pra '+Q+': chutar logo ou esperar o companheiro livre?',
    botoes:['Chutar logo','Esperar o livre','Depende da pressão','Depende do placar/tempo'] });
  else base.push({ pergunta:'Sem bola, vale mais '+Q+' fechar a linha do passe ou dar apoio perto de quem tem a bola?',
    botoes:['Fechar a linha','Dar apoio','Atacar o espaço livre','Depende de onde tá a bola'] });
  if (marcados.length) base[0].pergunta += ' (tu marcaste: '+marcados.slice(0,3).join('; ')+')';
  return base.slice(0,3);
}

// Jogador: alguns em bom/ruim, sem rating externo. Limiar da nota THOR
// manda primeiro (>=6,2 bom, <=4,8 ruim). Se a lista atual ficar toda
// no meio, top/bottom 15% (mínimo 1 de cada, com pelo menos 4 notas)
// viram bom/ruim RELATIVO à lista, com motivo escrito e ressalva de
// amostra. Empate total de nota+critério não vira chute: fica dúvida.
export function classificarJogadoresThor(lista) {
  const validos = (lista || []).filter(j =>
    Number.isFinite(Number(j?.notaThor)));
  const score = j => {
    const crit = Object.values(j.criterios || {})
      .map(v => Number(v?.nota)).filter(Number.isFinite);
    const mediaCrit = crit.length
      ? crit.reduce((a, b) => a + b, 0) / crit.length : Number(j.notaThor);
    const partidas = Math.max(1, Number(j.partidas || j.jogadas) || 1);
    const fatos = j.fatos || {};
    const impacto = ((Number(fatos.gols) || 0) +
      (Number(fatos.assistencias) || 0) +
      (Number(fatos.defesas) || 0)) / partidas;
    return Number(j.notaThor) * 100 + mediaCrit + Math.min(impacto, 3);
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
      classeMotivo: 'sem nota THOR ainda: não invento bom/ruim sem critério' };
    let classe = nota >= 6.2 ? 'bom' : nota <= 4.8 ? 'ruim' : 'duvida';
    // Motivo substantivo: criterio + fato em linguagem de jogo.
    // Frase so entra se criterio/fato sustenta; nota e so o resumo.
    const partidasN = Math.max(1, Number(j.partidas || j.jogadas) || 1);
    const crit = Object.fromEntries(Object.entries(j.criterios || {})
      .map(([c, v]) => [c, Number(v?.nota)]).filter(([, v]) => Number.isFinite(v)));
    const f = j.fatos || {};
    const porPartida = x => (Number(x) || 0) / partidasN;
    const fortes = [], fracos = [];
    if ((crit.passe ?? 0) >= 6 || porPartida(f.passes) >= 15)
      fortes.push(porPartida(f.passes) >= 20 ? 'passa muito bem e dá apoio pra sair jogando' : 'passa bem e dá apoio pra sair jogando');
    if (porPartida(f.assistencias) >= 0.5)
      fortes.push('deixa o companheiro na cara do gol');
    if ((crit.decisao ?? 0) >= 6.5 || porPartida((Number(f.gols)||0)+(Number(f.assistencias)||0)) >= 0.8)
      fortes.push('chuta bem e decide perto do gol');
    if ((crit.gk ?? 0) >= 6 || porPartida(f.defesas) >= 2)
      fortes.push('fecha bem o gol e defende muito');
    if ((crit.posicao ?? 0) >= 6)
      fortes.push('segura bem jogo fechado e contexto difícil');
    if ((crit.passe ?? 9) < 5) fracos.push('passa pouco e o time perde a saída (passe errado: sem dados, não afirmo que erra)');
    if ((crit.decisao ?? 9) < 5) fracos.push('chuta/decide pouco perto do gol');
    if ((crit.gk ?? 9) < 5 && porPartida(f.defesas) < 1)
      fracos.push('fecha pouco o gol');
    if ((crit.posicao ?? 9) < 5) fracos.push('sofre no contexto do jogo');
    const critTxt = Object.entries(crit).sort((a,b)=>b[1]-a[1])
      .map(([c,v]) => (j.criterios?.[c]?.rotulo || {passe:'passa bem',decisao:'chuta/decide perto do gol',gk:'fecha o gol',posicao:'segura o contexto'}[c]||c) + ' ' + v + '/10').join(' · ');
    const amostra = partidasN + ' partida(s)' +
      (partidasN < 10 ? ' — amostra curta, olho com desconfiança' : '');
    // Motivo variado (jojos: mesma resposta pra todos = preguica): lidera
    // pelo criterio mais alto DELE e frase muda pelo nome/fato.
    const ordemCrit = Object.entries(crit).sort((a,b)=>b[1]-a[1]).map(([c])=>c);
    const fraseForte = { passe:fortes.find(f=>f.startsWith('passa')),
      decisao:fortes.find(f=>f.startsWith('chuta')||f.startsWith('deixa')),
      gk:fortes.find(f=>f.startsWith('fecha')), posicao:fortes.find(f=>f.startsWith('segura')) };
    const fortesOrd = [...new Set(ordemCrit.map(c=>fraseForte[c]).filter(Boolean)
      .concat(fortes))];
    const semente = [...String(j.nome||'')].reduce((a,c)=>a+c.charCodeAt(0),0);
    const fatoLider = ordemCrit[0]==='decisao'
      ? porPartida((Number(f.gols)||0)+(Number(f.assistencias)||0)).toFixed(2)+' gol+assist/partida'
      : ordemCrit[0]==='gk' ? porPartida(f.defesas).toFixed(1)+' defesas/partida'
      : porPartida(f.passes).toFixed(1)+' passes/partida';
    const aberturas = ['bom porque ','bom: ','rende porque '];
    let motivo = classe === 'bom'
      ? aberturas[semente%3] + (fortesOrd.slice(0,2).join('; ') || 'os critérios dele rendem acima do meio') +
        ' ['+fatoLider+'] (' + (critTxt || 'sem critério gravado') + '; ' + amostra + '; nota THOR ' + nota.toFixed(1) + ')'
      : classe === 'ruim'
        ? 'ruim porque ' + (fracos.slice(0,3).join('; ') || 'os critérios dele rendem abaixo do meio') +
          ' (' + (critTxt || 'sem critério gravado') + '; ' + amostra + '; nota THOR ' + nota.toFixed(1) + ')'
        : 'dúvida: ' + (fortes[0] ? 'tem ' + fortes[0] + ', mas ' : '') +
          (fracos[0] ? fracos[0] + '; ' : 'critérios no meio; ') +
          '(' + (critTxt || 'sem critério gravado') + '; ' + amostra + '; nota THOR ' + nota.toFixed(1) + ')';
    if (classe === 'duvida' && top.has(j)) {
      classe = 'bom';
      motivo = 'bom relativo porque ' + (fortes.slice(0,2).join('; ') || 'critérios acima do resto da lista') + ' — top ' + qtd + ' da lista atual (' +
        posicao.get(j) + 'º de ' + validos.length + ', nota THOR ' +
        nota.toFixed(1) + '); amostra pequena, não é verdade absoluta';
    } else if (classe === 'duvida' && bottom.has(j)) {
      classe = 'ruim';
      motivo = 'ruim relativo porque ' + (fracos.slice(0,2).join('; ') || 'critérios abaixo do resto da lista') + ' — bottom ' + qtd + ' da lista atual (' +
        posicao.get(j) + 'º de ' + validos.length + ', nota THOR ' +
        nota.toFixed(1) + '); amostra pequena, não é verdade absoluta';
    } else if (classe === 'duvida' && validos.length >= 4 && spread <= 0) {
      motivo = 'dúvida explicada: empate total de nota e critério, ' +
        'não forço bom/ruim no chute';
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
export function resumoClassesJogadores(lista) {
  const classes = { bom: 0, duvida: 0, ruim: 0 };
  for (const j of lista || []) classes[j.classe || 'duvida']++;
  return { total: (lista || []).length, classes,
    regra: 'nota THOR >=6,2 bom, <=4,8 ruim; se ficar tudo no meio, ' +
      'top/bottom 15% relativos com motivo; rating externo nunca entra' };
}

export function resumoDecisaoCofre(entries) {
  const list = decidirCofre(entries);
  const marcas = { bom: 0, duvida: 0, ruim: 0 };
  for (const e of list) marcas[e.marca]++;
  const notaMedia = list.length
    ? Math.round(list.reduce((a, e) => a + e.notaThor, 0) / list.length * 10) / 10
    : null;
  return { total: list.length, marcas, notaMedia,
    decididas: marcas.bom + marcas.ruim,
    regra: 'nota 1-10 do THOR por jogada; bom >=6,2, ruim <=4,8, ' +
      'dúvida só com motivo escrito; sem forçar 50%' };
}

let timelineCache2255 = null; // patch2255 cache timeline cofre (processo)
export function createHandler({ store: storeRaw, env }) {
  const store = wrapStoreRetry(storeRaw);
  // Até 5 avaliadores independentes: 1 (jojos, owner) e 2 (kun) obrigatórios;
  // 3–5 opcionais, só entram com senha própria de 12+ caracteres, todas
  // distintas. Registros guardam só o ID interno, nunca nome/e-mail.
  // Trim: valor colado no painel Netlify com espaco/quebra no fim nao
  // pode virar 401 com a senha "igual" dos dois lados.
  const passwords = Object.fromEntries(REVIEWER_IDS.map((id, i) =>
    [id, String(env['THOR_REVIEW_PASSWORD_' + (i + 1)] || '').trim()]));
  const activeReviewers = REVIEWER_IDS.filter(id => passwords[id].length >= 12);
  const secret = env.THOR_REVIEW_SESSION_SECRET || '';
  const configured = secret.length >= 32 &&
    passwords['avaliador-1'].length >= 12 && passwords['avaliador-2'].length >= 12 &&
    REVIEWER_IDS.every(id => !passwords[id] || passwords[id].length >= 12) &&
    new Set(activeReviewers.map(id => passwords[id])).size === activeReviewers.length;
  const attempts = new Map();

  // Avaliadores criados pelo adm na página de modelos (limite 8 no total).
  // Registro versionado append-only; senha só como hash, nunca devolvida.
  async function evaluatorRecord(id) {
    // Registro do adm é opcional: se o store falhar/registro vier quebrado
    // (ex.: token do Netlify Blobs expirado), login e /me NÃO podem cair —
    // cai pro avaliador do env (jojos/kun/...).
    try {
      const keys = await store.list('evaluators/' + id + '/');
      const record = keys.length ? await store.get(keys[keys.length - 1]) : null;
      return record && typeof record === 'object' ? record : null;
    } catch (error) {
      console.error('thor-review evaluatorRecord falhou', id, error);
      return null;
    }
  }
  // Ultimo acesso por avaliador: registro append-only access/<id>/*,
  // so data/hora + tipo (login/atividade). NUNCA senha/hash. Quem nunca
  // entrou depois desta funcao mostra lastAccessAt null (sem dados).
  async function lastAccessOf(id) {
    try {
      const keys = await store.list('access/' + id + '/');
      if (!keys.length) return null;
      const rec = await store.get(keys[keys.length - 1]);
      return rec && rec.at ? { at: rec.at, kind: rec.kind || 'atividade' } : null;
    } catch { return null; }
  }
  async function lastActivityOf(id) {
    // Ultimo acesso real: login/atividade gravado OU atividade que ja
    // existia antes do registro (avaliacao, voto, retrucada). Assim
    // quem avaliou (ex.: thigas) nao aparece como "nunca acessou".
    let best = await lastAccessOf(id);
    const consider = (at, kind) => { if (at && (!best || String(at) > String(best.at))) best = { at, kind }; };
    try { for (const r of await allReviews()) if (r.reviewerId === id) consider(r.recordedAt, 'avaliacao'); } catch {}
    for (const prefix of ['bifurcation-votes/', 'bifurcation-summaries/', 'bifurcation-replies/', 'review-replies/']) {
      try { for (const k of await store.list(prefix)) { const v = await store.get(k);
        if (v && v.reviewerId === id) consider(v.recordedAt || v.confirmedAt || v.at, prefix.startsWith('bifurcation-votes') || prefix.startsWith('bifurcation-summaries') ? 'bifurcacao' : 'retrucada'); } } catch {}
    }
    return best;
  }
  async function recordAccess(id, kind) {
    try {
      const last = await lastAccessOf(id);
      if (kind !== 'login' && last &&
          Date.now() - Date.parse(last.at) < 600000) return; // throttle 10min
      const at = new Date().toISOString();
      await store.setNew('access/' + id + '/' +
        at.replace(/[:.]/g, '-') + '-' + kind + '.json',
        { reviewerId: id, at, kind });
    } catch (e) { console.error('recordAccess falhou', id, e?.message || e); }
  }
  async function evaluatorRegistry() {
    const out = [];
    for (const [i, id] of REVIEWER_IDS.entries()) {
      const record = await evaluatorRecord(id);
      const fromEnv = passwords[id].length >= 12;
      if (!fromEnv && !record?.passwordHash) continue;
      out.push({ reviewerId: id, slot: i + 1,
        name: record?.name || (id === 'avaliador-1' ? 'jojos' : id === 'avaliador-2' ? 'kun' : 'avaliador ' + (i + 1)),
        role: id === 'avaliador-1' ? 'owner' : 'guest',
        source: record?.passwordHash ? 'adm' : 'env',
        active: record ? record.active !== false : true,
        createdAt: record?.createdAt || null, updatedAt: record?.updatedAt || null,
        ...(await (async () => { const la = await lastActivityOf(id);
          return { lastAccessAt: la?.at || null, lastAccessKind: la?.kind || null }; })()) });
    }
    return out;
  }
  async function currentActiveReviewers() {
    return (await evaluatorRegistry()).filter(e => e.active).map(e => e.reviewerId);
  }
  async function reviewerNames() {
    return Object.fromEntries((await evaluatorRegistry()).map(e => [e.reviewerId, e.name]));
  }
  async function session(request) {
    if (!configured) return null;
    const me = await readSession(cookieValue(request, COOKIE), secret);
    if (!me) return null;
    const record = await evaluatorRecord(me.reviewerId);
    if (record && record.active === false) return null; // desativado perde a sessão
    return me;
  }
  // Dia postado versionado: flat = v1; refazer grava -vNNNN e a
  // versão maior manda (histórico preservado, feedback intacto).
  async function diaDesafiosPostado(date) {
    let best = null, bestV = 0;
    for (const k of await store.list('desafios-do-dia/')) {
      const m = k.match(/^desafios-do-dia\/(\d{4}-\d{2}-\d{2})(?:-v(\d+))?\.json$/);
      if (!m || m[1] !== date) continue;
      const v = m[2] ? Number(m[2]) : 1;
      if (v > bestV) { bestV = v; best = k; }
    }
    return best ? { ...(await store.get(best)), _versao: bestV } : null;
  }
  async function diasDesafiosPostados() {
    const dias = new Set();
    for (const k of await store.list('desafios-do-dia/')) {
      const m = k.match(/^desafios-do-dia\/(\d{4}-\d{2}-\d{2})(?:-v\d+)?\.json$/);
      if (m) dias.add(m[1]);
    }
    return [...dias].sort();
  }
  // Prova selada: ordens do gerador guardadas SEPARADAS do dia postado.
  // So abre pro adm depois que ele deu estrela (feedback salvo).
  async function provaSeladaDe(date, n) {
    let best = null, bestV = 0;
    for (const k of await store.list('desafios-prova-selada/')) {
      const m = k.match(/^desafios-prova-selada\/(\d{4}-\d{2}-\d{2})-(\d)-v(\d+)\.json$/);
      if (!m || m[1] !== date || Number(m[2]) !== n) continue;
      if (Number(m[3]) > bestV) { bestV = Number(m[3]); best = k; }
    }
    return best ? await store.get(best) : null;
  }
  async function playKeyOf(play) { return sha(JSON.stringify([play.missionId, play.replayId, play.matchId, play.playId])); }
  async function latestPlay(key) {
    const keys = await store.list('plays/' + key + '/');
    if (!keys.length) return null;
    return store.get(keys[keys.length - 1]);
  }
  // Leitura em paralelo (12 por vez): a sequencial era a lentidao do
  // inbox (cada get = 1 ida ao Blobs; centenas em fila = segundos).
  async function getMany(keys) {
    const out = new Array(keys.length); let i = 0;
    await Promise.all(Array.from({ length: Math.min(12, keys.length) },
      async () => { while (i < keys.length) { const j = i++;
        try { out[j] = await store.get(keys[j]); } catch { out[j] = null; } } }));
    return out;
  }
  async function allPlays() {
    const byKey = new Map();
    for (const p of await getMany(await store.list('plays/')))
      if (p && typeof p === 'object' && p.playKey) byKey.set(p.playKey, p);
    return [...byKey.values()];
  }
  async function reviewsOf(key) {
    const keys = await store.list('reviews/' + key + '/');
    const out = [];
    for (const k of keys) { const r = await store.get(k); if (r) out.push(r); }
    return out.sort((a, b) => a.reviewerId.localeCompare(b.reviewerId) || a.revision - b.revision);
  }

  async function allReviews() {
    const out = (await getMany(await store.list('reviews/')))
      .filter(r => r && typeof r === 'object');
    return out.sort((a,b)=>String(a.recordedAt||'').localeCompare(String(b.recordedAt||'')));
  }
  async function absorptionRecords() {
    const out = [];
    for (const k of await store.list('absorption/')) {
      // Registro quebrado/corrompido não derruba a tela inteira
      // (era o 400 do /absorption): pula ele, resto segue.
      try { const r = await store.get(k); if (r && typeof r === 'object') out.push(r); }
      catch (e) { console.error('absorption registro ilegivel', k, e?.message || e); }
    }
    return out.sort((a,b)=>String(a.absorbedAt || '').localeCompare(String(b.absorbedAt || '')));
  }
  const ABSORPTION_NOTE = 'Transcendência diária às 04:00 America/Sao_Paulo: ele senta com o diarinho, lê feedback, revisa o cofre (200 jogadas curtas em números) com ou sem feedback novo, retruca e atualiza a neural SOZINHO, sem aprovação — pode ser 0%, 1%, 2% no dia. Sorteada só mede, nunca treina. Rollback manual do João continua pra intervir.';

  // Revelação da opinião do THOR: só depois do voto do próprio avaliador.
  // Sem rating registrado, é “ainda não sabe” — nunca inventar porquê.
  function thorReveal(play) {
    const thor = play?.thor || null;
    if (!thor || !PLAY_RATINGS.has(thor.rating)) return {
      status: 'unknown', rating: null, bestOption: null, reason: null,
      summary: null, source: thor?.source || null,
      message: thor?.unknownReason ||
        'THOR ainda não sabe: não há opinião registrada dele para este lance.' };
    return { status: 'known', rating: thor.rating,
      bestOption: thor.bestOption || null, reason: thor.reason || null,
      summary: thor.summary || null, source: thor.source || null,
      message: thor.reason || thor.summary ||
        'Opinião registrada do THOR, sem justificativa registrada.' };
  }
  const hiddenThor = () => ({ status: 'hidden', rating: null, bestOption: null,
    reason: null, summary: null,
    message: 'Opinião do THOR escondida até confirmares a tua avaliação.' });
  async function publicPlay(play, me) {
    const history = visibleTo(me, await reviewsOf(play.playKey));
    const mine = history.filter(r => r.reviewerId === me.reviewerId);
    const revealed = mine.length > 0;
    return { play: { ...play, thor: revealed ? thorReveal(play) : hiddenThor() },
      reviews: revealed ? history : mine, revealed };
  }

  return async function handler(request) {
    const url = new URL(request.url);
    // Rota tolerante: cliente VPS com THOR_REVIEW_API_URL terminando em
    // /api/thor-review somava o prefixo de novo (/api/thor-review/api/
    // thor-review/login) e caia no 401 de sessao SEM diag (29/12, lab
    // v9-v12 + cofre sem estudo novo). Normaliza prefixo repetido e o
    // caminho interno da function.
    const route = url.pathname
      .replace(/^(\/api\/thor-review)+/, '')
      .replace(/^\/\.netlify\/functions\/thor-review/, '') || '/';
    try {
      // Nomes de exibição pro login mostrar o nome criado (não 'avaliador 3').
      // Só slot+nome de quem está ativo; nenhuma senha/hash/opinião aqui.
      if (route === '/evaluators' && request.method === 'GET') {
        const evaluators = (await evaluatorRegistry()).filter(e => e.active)
          .map(e => ({ reviewerId: e.reviewerId, slot: e.slot, name: e.name }));
        return json({ evaluators });
      }
      if (route === '/login' && request.method === 'POST') {
        if (!configured) return json({ error: 'Avaliação ainda não configurada no servidor.' }, 503);
        const ip = request.headers.get('x-nf-client-connection-ip') || 'local';
        const now = Date.now(), att = attempts.get(ip);
        if (att && att.resetAt > now && att.count >= 8) return json({ error: 'Muitas tentativas. Aguarde.' }, 429);
        const body = await request.json().catch(() => ({}));
        const slot = Number(body.slot);
        const reviewerId = Number.isInteger(slot) && slot >= 1 && slot <= EVALUATOR_LIMIT ? 'avaliador-' + slot : null;
        const supplied = typeof body.password === 'string' ? body.password.trim() : '';
        const storedEvaluator = reviewerId ? await evaluatorRecord(reviewerId) : null;
        // Hash do registro adm NAO pode sombrear a senha do env: se o
        // avaliador-1 ganhou registro com hash (criado/resetado no
        // Modelos), a senha do env (a que a VPS usa pra publicar o lab)
        // continua valendo. Antes era hash OU env, nunca os dois, e o
        // publicar-lab tomava 401 mesmo com Netlify = VPS.
        const hashOk = !!supplied && !!storedEvaluator?.passwordHash &&
          await verifyPassword(supplied, storedEvaluator.passwordHash);
        const envOk = !!supplied && !!passwords[reviewerId] &&
          await secretEqual(supplied, passwords[reviewerId]);
        const passwordOk = storedEvaluator?.active !== false && (hashOk || envOk);
        if (!reviewerId || !passwordOk) {
          attempts.set(ip, { count: (att && att.resetAt > now ? att.count : 0) + 1, resetAt: now + 600000 });
          // Diag sem segredo: diz de onde a senha esperada vem pra
          // diferenciar hash sombreando x env diferente x projeto errado.
          return json({ error: 'Acesso ou senha incorretos.',
            diag: { slot: reviewerId, fonteEsperada: storedEvaluator?.passwordHash ? 'hash+env' : 'env',
              envConfigurada: !!passwords[reviewerId] } }, 401);
        }
        attempts.delete(ip);
        await recordAccess(reviewerId, 'login');
        const role = reviewerId === 'avaliador-1' ? 'owner' : 'guest';
        const token = await createSession(secret, reviewerId, role);
        return json({ ok: true, reviewerId, role, name: (await reviewerNames())[reviewerId] || reviewerId }, 200, {
          'Set-Cookie': COOKIE + '=' + token + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + TTL });
      }
      if (route === '/logout' && request.method === 'POST')
        return json({ ok: true }, 200, { 'Set-Cookie': COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0' });

      // Desafio público do dia: só as CENAS postadas (sem solução, sem
      // nota do THOR — isso é só adm). Dia futuro/preparado não vaza.
      if (route === '/desafios-do-dia' && request.method === 'GET') {
        const date = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('date') || '')
          ? url.searchParams.get('date') : todaySaoPaulo();
        if (date > todaySaoPaulo())
          return json({ ok: true, date, postado: false, lista: [] });
        const dia = await diaDesafiosPostado(date);
        if (!dia) return json({ ok: true, date, postado: false, lista: [] });
        return json({ ok: true, date, postado: true,
          lista: (dia.desafios || []).map(d => ({ n: d.n, name: d.name, s: d.s })) });
      }

      // Nota de dificuldade do desafio publico (5 estrelas, opcional):
      // publico envia, so adm le a planilha em Modelos. Sem nome/email.
      if (route === '/dificuldade' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const stars = Number(body.stars);
        if (!Number.isInteger(stars) || stars < 1 || stars > 5)
          return json({ error: 'Nota de 1 a 5 estrelas.' }, 400);
        const paisHeader = request.headers.get('cf-ipcountry') ||
          request.headers.get('x-vercel-ip-country') ||
          request.headers.get('x-country') || '';
        const rec = { stars, contexto: String(body.contexto || 'desafio').slice(0, 40),
          // ID estavel do desafio avaliado (jojos 29/12): a nota sabe de
          // qual desafio e, e o THOR puxa agrupado na reflexao das 04:00.
          desafioId: /^[a-z0-9-]{3,60}$/i.test(String(body.desafioId || ''))
            ? String(body.desafioId) : null,
          modo: String(body.modo || '').slice(0, 20), date: todaySaoPaulo(),
          nome: String(body.nome || 'visitante').slice(0, 30),
          pais: String(body.pais || paisHeader || 'sem dados').slice(0, 40),
          at: new Date().toISOString() };
        await store.setNew('dificuldade/' + rec.date + '/' + Date.now() + '-' +
          Math.random().toString(36).slice(2, 8) + '.json', rec);
        return json({ ok: true });
      }

      const me = await session(request);
      if (!me) return json({ error: 'Sessão necessária.' }, 401);
      if (route === '/me') { await recordAccess(me.reviewerId, 'atividade');
        const registry = await evaluatorRegistry();
        return json({ reviewerId: me.reviewerId, role: me.role,
          name: registry.find(e => e.reviewerId === me.reviewerId)?.name || me.reviewerId,
          evaluators: registry.filter(e => e.active).map(e => ({ reviewerId: e.reviewerId, slot: e.slot, name: e.name })),
          activeReviewers: registry.filter(e => e.active).map(e => e.reviewerId) }); }
      // Foco secundário configurável pelo João (owner). Persistido versionado,
      // nunca sobrescreve histórico. Só prioriza desafio/diário: sem treino
      // automático, sem tocar modelo ativo/física.
      if (route === '/focus' && request.method === 'GET') {
        const keys = await store.list('config/focus/');
        const saved = keys.length ? await store.get(keys[keys.length - 1]) : null;
        const focusLabel = saved?.secondaryFocusText ||
          SECONDARY_FOCUSES[saved?.secondaryFocus] ||
          SECONDARY_FOCUSES[DEFAULT_SECONDARY_FOCUS];
        // Prova do foco aplicado: diario de hoje cita o foco? conjunto
        // de hoje ja nasceu depois do foco salvo?
        const hoje = todaySaoPaulo();
        let diarioHoje = null;
        for (const k of await store.list('thor-diary/').catch(() => [])) {
          const d0 = await store.get(k).catch(() => null);
          if (d0?.date === hoje && (!diarioHoje ||
              String(d0.writtenAt) > String(diarioHoje.writtenAt))) diarioHoje = d0;
        }
        const focoNoDiario = !!(diarioHoje && focusLabel &&
          JSON.stringify(diarioHoje.lines || []).toLowerCase()
            .includes(focusLabel.toLowerCase().slice(0, 24)));
        const focoDepoisDoDiario = !!(saved?.updatedAt && diarioHoje?.writtenAt &&
          saved.updatedAt > diarioHoje.writtenAt);
        // Quanto ele esta manjando do foco: proxy honesto do cofre.
        // Jogadas ligadas ao foco que ele ja decidiu (bom/ruim) sobre
        // todas as ligadas ao foco. Provisorio, com amostra declarada;
        // sem jogada do foco = sem dados, nunca numero inventado.
        let manjandoFoco = { pct: null, jogadas: 0, decididas: 0,
          rotulo: 'sem dados ainda' };
        try {
          const palavras = focusLabel.toLowerCase().normalize('NFD')
            .replace(/[\u0300-\u036f]/g,'').split(/[^a-z]+/)
            .filter(w => w.length > 3 && !['foque','foco','jogadas','atual'].includes(w));
          const entradas = decidirCofre(await cofreEntries());
          const doFoco = entradas.filter(e => {
            const texto = JSON.stringify([e.category,e.criterioDecisao,
              e.duvidaMotivo,e.numbers?.opcoes]).toLowerCase()
              .normalize('NFD').replace(/[\u0300-\u036f]/g,'');
            return palavras.some(w => texto.includes(w.slice(0,6)));
          });
          const decididas = doFoco.filter(e => e.marca !== 'duvida').length;
          if (doFoco.length) manjandoFoco = {
            pct: Math.round(decididas / doFoco.length * 100),
            jogadas: doFoco.length, decididas,
            rotulo: 'provisório pelo cofre' };
        } catch {}
        const linhaFoco = (diarioHoje?.lines || []).map(l =>
          typeof l === 'string' ? l : (l?.text || l?.texto || ''))
          .find(l => focusLabel && l.toLowerCase()
            .includes(focusLabel.toLowerCase().slice(0, 18)));
        // Pensamento REAL (jojos 29/12): nao repete o diario nem frase
        // vazia. Diz o que ele procura nesse foco, o que o cofre ja
        // provou e o que ainda falta provar.
        const focoCurto = focusLabel.replace(/^Foque em /i,'').replace(/\.$/,'');
        // Leitura TECNICA do foco (jojos 29/12): numero, denominador,
        // marca, nota media e o que falta provar. Sem frase bobinha.
        let statsFoco = null;
        try {
          const entradas2 = decidirCofre(await cofreEntries());
          const palavras2 = focusLabel.toLowerCase().normalize('NFD')
            .replace(/[\u0300-\u036f]/g,'').split(/[^a-z]+/)
            .filter(w => w.length > 3 && !['foque','foco','jogadas','atual'].includes(w));
          const doFoco2 = entradas2.filter(e => {
            const texto = JSON.stringify([e.category,e.criterioDecisao,
              e.duvidaMotivo,e.numbers?.opcoes]).toLowerCase()
              .normalize('NFD').replace(/[\u0300-\u036f]/g,'');
            return palavras2.some(w => texto.includes(w.slice(0,6)));
          });
          const notas = doFoco2.map(e => Number(e.notaThor))
            .filter(Number.isFinite);
          statsFoco = {
            total: doFoco2.length,
            bom: doFoco2.filter(e => e.marca === 'bom').length,
            ruim: doFoco2.filter(e => e.marca === 'ruim').length,
            duvida: doFoco2.filter(e => e.marca === 'duvida').length,
            notaMedia: notas.length
              ? Math.round(notas.reduce((a,b)=>a+b,0)/notas.length*10)/10
              : null,
            totalCofre: entradas2.length };
        } catch {}
        const ehDribleParede = /drible|parede/i.test(focoCurto);
        const leituraFoco = ehDribleParede
          ? 'Drible e parede são o atalho de quem não tem linha de passe: ' +
            'o drible quebra a marcação no 1x1 e a parede devolve a bola ' +
            'já do outro lado do marcador. O que eu meço não é se ' +
            'apareceu, é se decidiu o lance — gerou chute, quebrou a ' +
            'linha ou só enfeitou e morreu na cobertura.'
          : 'Nesse foco eu meço se o gesto decidiu o lance de verdade, ' +
            'não se só apareceu na jogada.';
        const pensamentoFoco = statsFoco && statsFoco.total
          ? leituraFoco + ' Base: ' + statsFoco.total + ' de ' +
            statsFoco.totalCofre + ' jogadas do cofre ligadas ao foco (' +
            Math.round(statsFoco.total/Math.max(1,statsFoco.totalCofre)*100) +
            '% da amostra). Decisão dele: bom ' + statsFoco.bom +
            ' · ruim ' + statsFoco.ruim + ' · dúvida ' + statsFoco.duvida +
            (statsFoco.notaMedia != null
              ? ' · nota média dele ' + statsFoco.notaMedia + '/10' : '') +
            '. Leitura: ' + (statsFoco.duvida > statsFoco.bom + statsFoco.ruim
              ? 'a maioria ainda é dúvida — ele ainda não sabe julgar esse foco; prova é cair jogada do foco, ele decidir e o feedback humano conferir.'
              : 'ele já decide a maioria; falta provar acerto contra o feedback humano, não só decidir.') +
            (linhaFoco ? ' Diário de hoje cita o foco.' :
              ' Diário de hoje ainda não cita; entra na reflexão das 04:00.')
          : leituraFoco + ' Base: 0 jogadas do cofre ligadas ao foco' +
            (statsFoco ? ' (cofre total: ' + statsFoco.totalCofre + ')' : '') +
            ' — sem denominador, qualquer % seria inventado. ' +
            'O que prova: cair jogada desse foco no cofre/avaliação, ele decidir bom/ruim e o feedback humano conferir. ' +
            'Até lá é foco de estudo, não aprendizado medido.' +
            (linhaFoco ? ' Diário de hoje cita o foco.' :
              ' Diário de hoje ainda não cita; entra na reflexão das 04:00.');
        return json({ primaryFocus: PRIMARY_FOCUS, primaryFocusLabel: 'Chute, passe e física da bola',
          pensamentoFoco,
          secondaryFocus: saved?.secondaryFocus || DEFAULT_SECONDARY_FOCUS,
          secondaryFocusText: saved?.secondaryFocusText || '',
          secondaryFocusLabel: focusLabel,
          options: { ...SECONDARY_FOCUSES, personalizado: 'Personalizado (texto teu)' },
          configuredBy: saved?.configuredBy || null, manjandoFoco,
          updatedAt: saved?.updatedAt || null, trainingStarted: false, modelTouched: false,
          provaFoco: { diarioHoje: !!diarioHoje, focoNoDiario,
            focoDepoisDoDiario,
            aviso: focoNoDiario
              ? 'Foco aplicado: o diário de hoje já cita esse foco.'
              : 'Foco salvo, ainda não entrou no diário/conjunto de hoje — entra no próximo conjunto e no próximo diário (ou roda o rerun do diário de hoje na VPS).' } });
      }
      if (route === '/focus' && request.method === 'PUT') {
        if (me.role !== 'owner') return json({ error: 'Só o jojos configura o foco secundário.' }, 403);
        const body = await request.json().catch(() => ({}));
        // Foco personalizado: texto livre do jojos manda no rotulo e
        // entra refletido no diario; preset continua valendo sem texto.
        const focusText = typeof body.secondaryFocusText === 'string'
          ? body.secondaryFocusText.trim().slice(0, 120) : '';
        const focusKey = focusText ? 'personalizado' : body.secondaryFocus;
        if (!focusText && !SECONDARY_FOCUSES[body.secondaryFocus])
          return json({ error: 'Foco secundário inválido.' }, 400);
        const keys = await store.list('config/focus/');
        const version = keys.length + 1;
        const record = { secondaryFocus: focusKey, secondaryFocusText: focusText,
          configuredBy: me.reviewerId,
          updatedAt: new Date().toISOString(), version, trainingStarted: false, modelTouched: false };
        const ok = await store.setNew('config/focus/' + String(version).padStart(6, '0') + '.json', record);
        if (!ok) return json({ error: 'Conflito de versão, tente de novo.' }, 409);
        return json({ ok: true, ...record, primaryFocus: PRIMARY_FOCUS,
          secondaryFocusLabel: focusText || SECONDARY_FOCUSES[focusKey] });
      }

      if (route === '/plays' && request.method === 'GET') {
        const plays = await allPlays();
        const out = [];
        for (const play of plays) {
          const { samples, thor, ...rest } = play;
          const mine = (await reviewsOf(play.playKey))
            .filter(r => r.reviewerId === me.reviewerId);
          out.push({ ...rest, sampleCount: samples?.length || 0,
            thor: mine.length ? thorReveal(play) : hiddenThor(),
            evaluatedByMe: mine.length > 0 });
        }
        return json({ plays: out });
      }
      if (route === '/plays' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o proprietário cadastra jogadas.' }, 403);
        const play = validatePlay(await request.json().catch(() => ({})));
        const playKey = await playKeyOf(play);
        const versions = await store.list('plays/' + playKey + '/');
        const record = { ...play, playKey, version: versions.length + 1, registeredAt: new Date().toISOString(), registeredBy: me.reviewerId };
        const ok = await store.setNew('plays/' + playKey + '/' + String(record.version).padStart(6, '0') + '.json', record);
        if (!ok) return json({ error: 'Conflito de versão, tente de novo.' }, 409);
        return json({ ok: true, playKey, version: record.version }, 201);
      }
      const playMatch = route.match(/^\/plays\/([a-f0-9]{64})$/);
      if (playMatch && request.method === 'GET') {
        const play = await latestPlay(playMatch[1]);
        if (!play) return json({ error: 'Jogada não encontrada.' }, 404);
        const view = await publicPlay(play, me);
        return json({ play: view.play, reviews: view.reviews,
          thorReveal: view.revealed ? view.play.thor : null });
      }
      if (route === '/reviews' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const play = typeof body.playKey === 'string' ? await latestPlay(body.playKey) : null;
        if (!play) return json({ error: 'Jogada não encontrada.' }, 404);
        // reviewerId do corpo é ignorado de propósito: vale a sessão.
        const clean = validateReview(body, play);
        const mine = (await reviewsOf(play.playKey)).filter(r => r.reviewerId === me.reviewerId);
        const expected = Number.isInteger(body.expectedRevision) ? body.expectedRevision : mine.length;
        if (expected !== mine.length) return json({ error: 'Revisão desatualizada.', currentRevision: mine.length }, 409);
        const revision = mine.length + 1;
        const interpretation = interpretReview({ reviewerId: me.reviewerId, rating: clean.rating, comment: clean.comment, references: clean.references, revision, players: play.players || [] });
        const record = { missionId: play.missionId, replayId: play.replayId, matchId: play.matchId, playId: play.playId,
          playKey: play.playKey, frameStart: play.frameStart, frameEnd: play.frameEnd,
          reviewerId: me.reviewerId, revision, recordedAt: new Date().toISOString(),
          ...clean, momentos: cleanMomentos(body.momentos), interpretation };
        const ok = await store.setNew('reviews/' + play.playKey + '/' + me.reviewerId + '/' + String(revision).padStart(6, '0') + '.json', record);
        if (!ok) return json({ error: 'Conflito de revisão, tente de novo.' }, 409);
        const allReviews = visibleTo(me, await reviewsOf(play.playKey));
        return json({ ok: true, revision, record,
          thorReveal: thorReveal(play), reviews: allReviews }, 201);
      }
      // Avaliação humana (principal): 5 lances oficiais por dia da memória
      // do THOR, nunca sobrescritos, dias anteriores sempre disponíveis.
      // Check verde = avaliador da sessão avaliou os 5; +Info mostra notas.
      // Retrucar o THOR na avaliação humana: só DEPOIS da própria
      // avaliação (sem spoiler), texto livre append-only, quantas vezes
      // quiser; entra na absorção das 04:00 igual à da bifurcação.
      if (route === '/reviews/reply' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const play = typeof body.playKey === 'string'
          ? await latestPlay(body.playKey) : null;
        if (!play) return json({ error: 'Jogada não encontrada.' }, 404);
        const mine = (await reviewsOf(play.playKey))
          .filter(r => r.reviewerId === me.reviewerId).at(-1);
        if (!mine) return json(
          { error: 'Retrucar só depois de avaliar (sem spoiler).' }, 403);
        const replyText = typeof body.text === 'string'
          ? body.text.trim().slice(0, 4000) : '';
        if (!replyText) return json({ error: 'Escreve a retrucada.' }, 400);
        let date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || '')
          ? body.date : null;
        let testOnly = false;
        if (!date) {
          for (const k of await store.list('challenges/')) {
            const c = await store.get(k);
            if (c?.playKey === play.playKey) {
              date = c.date; testOnly = c.slot === 'teste'; break;
            }
          }
        }
        date = date || todaySaoPaulo();
        const thor = thorReveal(play);
        const keys = await store.list('review-replies/' + date + '/' +
          play.playKey + '/' + me.reviewerId + '/');
        const record = { replyId: await sha(JSON.stringify(
            ['avaliacao', date, play.playKey, me.reviewerId,
             keys.length + 1, replyText])),
          kind: 'avaliacao', date, itemId: play.playKey,
          playKey: play.playKey, playId: play.playId,
          category: 'avaliacao_humana', reviewerId: me.reviewerId,
          choice: null, rating: mine.rating, stars: mine.stars,
          thorPreferred: null, thorRating: thor.rating,
          text: replyText + momentosTexto(cleanMomentos(body.momentos)),
          momentos: cleanMomentos(body.momentos),
          recordedAt: new Date().toISOString(),
          trainingEligible: false, measuredOnly: false, testOnly };
        const ok = await store.setNew('review-replies/' + date + '/' +
          play.playKey + '/' + me.reviewerId + '/' +
          String(keys.length + 1).padStart(6, '0') + '.json', record);
        if (!ok) return json({ error: 'Conflito, tenta de novo.' }, 409);
        return json({ ok: true, reply: record }, 201);
      }
      // Lab privado (jojos 29/12): avaliacao do desenho do THOR.
      // Nota 1-5 por partes + azul + pensamentos certo/errado entram
      // como review-reply (reflexao 04:00 + inbox). trainingEligible
      // false: nota/comentario do azul e calibracao/reflexao, nunca
      // treino neural direto. So adm, append-only, recibo relido.
      if (route === '/lab-desenho-avaliacao' && request.method === 'POST') {
        if (me.role !== 'owner') return json(
          { error: 'Avaliação do desenho é só do adm no laboratório.' }, 403);
        const body = await request.json().catch(() => ({}));
        const nota = v => Number.isInteger(v) && v >= 1 && v <= 5 ? v : null;
        const notas = { passe: nota(body.notas?.passe),
          movimento: nota(body.notas?.movimento),
          chute: nota(body.notas?.chute),
          decisao: nota(body.notas?.decisao), azul: nota(body.notas?.azul) };
        const pensamentos = (Array.isArray(body.pensamentos)
          ? body.pensamentos : []).slice(0, 8).map(p => ({
          texto: String(p?.texto || '').slice(0, 400),
          veredito: ['certo', 'errado'].includes(p?.veredito)
            ? p.veredito : null })).filter(p => p.texto);
        const azulComentario = String(body.azulComentario || '')
          .trim().slice(0, 1000);
        const textoLivre = String(body.textoLivre || '').trim().slice(0, 2000);
        const desafioId = /^[a-z0-9-]{3,60}$/i
          .test(String(body.desafioId || '')) ? String(body.desafioId) : null;
        const tema = String(body.tema || '').slice(0, 40) || null;
        if (!Object.values(notas).some(v => v != null) &&
            !pensamentos.some(p => p.veredito) &&
            !azulComentario && !textoLivre)
          return json({ error: 'Marca uma nota, um pensamento ou ' +
            'escreve algo antes de enviar.' }, 400);
        const rotulo = { passe: 'Passe', movimento: 'Movimento sem bola',
          chute: 'Chute', decisao: 'Decisão geral', azul: 'Marcação do azul' };
        const linhas = ['[lab · desenho do THOR' +
          (tema ? ' · tema ' + tema : '') +
          (desafioId ? ' · ' + desafioId : '') + ']'];
        for (const [k, v] of Object.entries(notas))
          if (v != null) linhas.push(rotulo[k] + ': ' + v + '/5');
        if (azulComentario) linhas.push('Azul: ' + azulComentario);
        for (const p of pensamentos) if (p.veredito)
          linhas.push('Pensamento ' + p.veredito + ': ' + p.texto);
        if (textoLivre) linhas.push('Geral: ' + textoLivre);
        const texto = linhas.join('\n');
        const date = todaySaoPaulo();
        const itemId = 'lab-desenho-' + (desafioId || date);
        const prefixo = 'review-replies/' + date + '/' + itemId + '/' +
          me.reviewerId + '/';
        const keys = await store.list(prefixo);
        const record = { replyId: await sha(JSON.stringify(
            ['lab-desenho', date, itemId, me.reviewerId,
             keys.length + 1, texto])),
          kind: 'lab-desenho', date, itemId, category: 'lab_desenho',
          reviewerId: me.reviewerId, choice: null, thorPreferred: null,
          text: texto, notas, pensamentos, azulComentario, tema, desafioId,
          plano: String(body.plano || '').slice(0, 1000),
          recordedAt: new Date().toISOString(),
          trainingEligible: false, measuredOnly: false, testOnly: false };
        const chave = prefixo +
          String(keys.length + 1).padStart(6, '0') + '.json';
        const ok = await store.setNew(chave, record);
        const relido = ok ? await store.get(chave) : null;
        if (!relido || relido.replyId !== record.replyId)
          return json({ error: 'Não consegui reler a avaliação ' +
            'gravada; nada foi confirmado.' }, 502);
        const certos = pensamentos.filter(p => p.veredito === 'certo').length;
        const errados = pensamentos.filter(p => p.veredito === 'errado').length;
        const respostaThor = 'Recebi tua avaliação do meu desenho' +
          (notas.decisao ? ' (decisão ' + notas.decisao + '/5)' : '') +
          (certos || errados ? ': ' + certos + ' pensamento(s) meu(s) ' +
            'tu marcou certo e ' + errados + ' errado' : '') +
          '. Vou reler isso na reflexão das 04:00 e te conto no inbox ' +
          'se minha leitura mudar.';
        return json({ ok: true, record: relido, respostaThor,
          receipt: { confirmed: true, replyId: record.replyId,
            note: 'Avaliação guardada e relida: entra na reflexão ' +
              'das 04:00 e ele responde no inbox.' } }, 201);
      }
      if (route === '/reviews/replies' && request.method === 'GET') {
        const playKey = url.searchParams.get('playKey');
        const mine = [];
        for (const k of await store.list('review-replies/')) {
          const r = await store.get(k);
          if (r && r.reviewerId === me.reviewerId &&
              (!playKey || r.playKey === playKey)) mine.push(r);
        }
        mine.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
        return json({ replies: mine });
      }
      if (route === '/challenges' && request.method === 'GET') {
        const keys = await store.list('challenges/');
        const out = [];
        for (const k of keys) {
          const challenge = await store.get(k);
          if (!challenge) continue;
          const history = await reviewsOf(challenge.playKey);
          const latest = visibleTo(me, REVIEWER_IDS
            .map(id => history.filter(r => r.reviewerId === id).at(-1)).filter(Boolean));
          const evaluatedByMe = latest.some(r => r.reviewerId === me.reviewerId);
          const myRaw = history.filter(r => r.reviewerId === me.reviewerId).at(-1) || null;
          out.push({ ...challenge, evaluatedByMe,
            // Resumo do THOR: minha resposta + opinião dele, só depois do
            // meu voto neste lance (antes: hidden, sem spoiler). myReview é
            // sempre só do avaliador da sessão — privacidade do adm intacta.
            myReview: myRaw ? { rating: myRaw.rating, stars: myRaw.stars,
              scaleVersion: myRaw.scaleVersion || ESCALA_ANTIGA,
              scaleLabel: myRaw.scaleVersion === ESCALA_UNIFICADA ? escalaLabel(myRaw.stars) : null,
              comment: myRaw.comment || '', aspects: myRaw.aspects || {},
              playerRatings: myRaw.playerRatings || [],
              revision: myRaw.revision, recordedAt: myRaw.recordedAt } : null,
            thor: evaluatedByMe
              ? thorReveal(await latestPlay(challenge.playKey))
              : hiddenThor(),
            evaluatedCount: latest.length,
            // Independência + privacidade do adm: nota/comentário de outro
            // convidado só depois do meu voto; do adm, convidado nunca vê.
            notes: (evaluatedByMe ? latest : latest.filter(r => r.reviewerId === me.reviewerId))
              .map(r => ({ reviewerId: r.reviewerId, revision: r.revision,
                rating: r.rating, stars: r.stars,
                scaleVersion: r.scaleVersion || ESCALA_ANTIGA,
                scaleLabel: r.scaleVersion === ESCALA_UNIFICADA ? escalaLabel(r.stars) : null,
                comment: r.comment,
                recordedAt: r.recordedAt })) });
        }
        out.sort((a,b)=>a.date.localeCompare(b.date)||
          (reviewItemIndex(a.slot)||0)-(reviewItemIndex(b.slot)||0));
        const dataPedida = url.searchParams.get('date');
        const visible = dedupeDailyChallenges(out)
          .filter(c => isOfficialReviewSlot(c.slot || 'oficial-18h'))
          .filter(c => !dataPedida || c.date === dataPedida)
          .map(c => ({ ...c, itemIndex: c.itemIndex ||
            reviewItemIndex(c.slot) || 1 }));
        return json({ challenges: visible, calendar: challengeCalendar(visible, todaySaoPaulo(), (await currentActiveReviewers()).filter(id => canSeeReviewer(me, id)).length) });
      }
      if (route === '/challenges' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o proprietário gera desafio diário.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
        if (!date) return json({ error: 'Desafio precisa de date AAAA-MM-DD.' }, 400);
        const slot = body.slot === undefined ? 'oficial-18h-1' : body.slot;
        if (!CHALLENGE_SLOTS.includes(slot)) return json({ error: 'Slot inválido. Use teste ou oficial-18h-1..5.' }, 400);
        const challengeKey = 'challenges/' + date + '-' + slot + '.json';
        const existing = await store.get(challengeKey) || (slot==='oficial-18h' ? await store.get('challenges/' + date + '.json') : null);
        if (existing) return json({ ok: true, created: false, challenge: existing });
        const play = validatePlay(body.play || {});
        if (play.origin?.kind !== 'thor_memory' || !play.origin.sourceReplayId ||
            !Number.isInteger(play.origin.sampleIndex))
          return json({ error: 'Desafio diário exige origem thor_memory rastreável (sourceReplayId e sampleIndex da memória).' }, 400);
        if (!Array.isArray(play.samples) || play.samples.length < 20)
          return json({ error: 'Desafio diário exige a janela de amostras reais da memória (mínimo 20).' }, 400);
        const playKey = await playKeyOf(play);
        const allChallenges = [];
        for (const k of await store.list('challenges/')) { const c=await store.get(k); if(c) allChallenges.push(c); }
        // Duração (30/12): oficial entra só dentro da cota do dia —
        // máx. 2 longas até 30s, 1 de até 20s, 2 menores que 20s.
        // Slot teste fica fora da cota. Duração antiga desconhecida não
        // bloqueia retroativo; a nova sempre tem prova (amostras/janela).
        const duracaoSegundos = duracaoJogadaSegundos(play);
        if (isOfficialReviewSlot(slot)) {
          const doDia = [];
          for (const c of allChallenges.filter(c => c.date === date
              && isOfficialReviewSlot(c.slot || 'oficial-18h')
              && c.slot !== slot)) {
            const d = duracaoJogadaSegundos(c)
              ?? duracaoJogadaSegundos(await latestPlay(c.playKey));
            if (d !== null) doDia.push(d);
          }
          const regra = validarDuracoesAvaliacao([...doDia, duracaoSegundos],
            { exigirConhecidas: true });
          if (!regra.ok) return json({ error: regra.erro, retry: true, motivo: 'cota-duracao', cota: regra, faltam: Math.max(0, DAILY_REVIEW_COUNT - doDia.length), instrucao: 'Tenta o proximo candidato dentro da cota (2 ate 30s, 1 ate 20s, 2 menores) ate fechar 5; nao afrouxa a regra.' }, 400);
        }
        // Sem repetir lance dentro de 1 ano (avaliação e bifurcação).
        const usedYear = usedWithinYear(allChallenges, date);
        if (usedYear.playIds.has(play.playId)) return json({ error:'Experiência já usada em outro desafio dentro de 1 ano; lance não repete no ano.' },409);
        if (usedYear.experiences.some(e=>isNearDuplicateExperience({provenance:play.origin}, e)))
          return json({ error:'Lance vizinho da mesma partida já usado dentro de 1 ano (parece a mesma jogada); escolha experiência distinta.' },409);
        const versions = await store.list('plays/' + playKey + '/');
        if (!versions.length) {
          const record = { ...play, playKey, version: 1,
            registeredAt: new Date().toISOString(), registeredBy: me.reviewerId };
          const okPlay = await store.setNew('plays/' + playKey + '/000001.json', record);
          if (!okPlay) return json({ error: 'Conflito ao registrar a jogada do desafio.' }, 409);
        }
        const itemIndex = reviewItemIndex(slot);
        const challenge = { date, slot, itemIndex, dailyTotal: DAILY_REVIEW_COUNT, scheduledTime: isOfficialReviewSlot(slot)?THOR_SCHEDULE.bifurcacaoAvaliacao:null, preparedTime: null, timezone:'America/Sao_Paulo', label: slot==='teste'?'Desafio de teste #00':'Avaliação humana · lance '+itemIndex+' de '+DAILY_REVIEW_COUNT+' · oficial 18:00 (diário + bifurcação + avaliação)', playKey, playId: play.playId, title: play.title,
          provenance: play.origin, generatedAt: new Date().toISOString(),
          durationSeconds: duracaoSegundos === null ? null
            : Math.round(duracaoSegundos * 100) / 100,
          generator: text(body.generator, 80) || 'thor-daily-challenge-v1' };
        const ok = await store.setNew(challengeKey, challenge);
        if (!ok) {
          const winner = await store.get(challengeKey);
          return json({ ok: true, created: false, challenge: winner });
        }
        return json({ ok: true, created: true, challenge }, 201);
      }
      // --- Bifurcação A/B (secundária; avaliação humana é a principal) ---
      // 3/dia (1 com bola, 1 sem bola, 1 defensiva), 2 por dúvida + 1
      // sorteada que só mede evolução e nunca treina. SEM SPOILER: a escolha
      // do THOR, probabilidade, dúvida, estatísticas dos ramos e qual é a
      // sorteada só aparecem depois do voto confirmado; antes disso a API
      // nem manda esses campos. Voto confirmado trava, nunca é apagado.
      const bifurcationSetOf = async date => store.get('bifurcations/' + date + '.json');
      const bifurcationVotes = async () => {
        const out = (await getMany(await store.list('bifurcation-votes/')))
          .filter(v => v && typeof v === 'object');
        return out.sort((a, b) => String(a.recordedAt||'').localeCompare(String(b.recordedAt||'')));
      };
      // Conjunto legado de 5 (v1, já gerado) é TESTE: pode votar, mas
      // nunca treina nem mede evolução.
      // Versões do modelo de preferência (append-only): ativa = última.
      const modelVersions = async () => {
        const out = [];
        for (const k of await store.list('thor-model-versions/')) {
          const v = await store.get(k); if (v) out.push(v);
        }
        return out.sort((a, b) => a.version - b.version);
      };
      const activeModel = async () => (await modelVersions()).at(-1) || null;
      const thorLessons = async () => {
        const out = [];
        for (const k of await store.list('thor-lessons/')) {
          const l = await store.get(k); if (l) out.push(l);
        }
        return out.sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt));
      };
      const attachSimilarLessons = async (item, pub, date) => {
        if (!pub.myVote) return pub;
        const similar = (await thorLessons()).filter(l =>
          l.category === item.category &&
          !(l.date === date && l.itemId === item.itemId)).slice(-2);
        return similar.length ? { ...pub, similarLessons: similar.map(l => ({
          date: l.date, verdict: l.verdict, lesson: l.lesson,
          citation: 'Lição de lance parecido (' + l.date + '): ' + l.lesson })) } : pub;
      };
      // Retrucadas dos dois sistemas: bifurcação A/B e avaliação humana
      // (kind:'avaliacao'). Mesma absorção das 04:00, diário e inbox;
      // a da humana nunca treina a rede (sem par A/B), só vira reflexão.
      const bifurcationReplies = async () => {
        const keys = [...await store.list('bifurcation-replies/'),
          ...await store.list('review-replies/')];
        const out = (await getMany(keys)).filter(r => r && typeof r === 'object');
        return out.sort((a, b) => String(a.recordedAt||'').localeCompare(String(b.recordedAt||'')));
      };
      // Solução do THOR nos desafios do dia: só o adm vê/responde.
      // Resposta dele é retrucada (texto único, sem campo de comentário
      // separado) e NÃO gera recibo de inbox. Entra na absorção das
      // 04:00 igual avaliação humana: reflexão/diário, sem treinar a
      // rede (não tem par A/B). Append-only, última revisão manda.
      const thorDesafioFeedbacks = async () => {
        const out = (await getMany(
          await store.list('thor-desafio-feedback/'))).filter(Boolean);
        return out.sort((a, b) => String(a.recordedAt)
          .localeCompare(String(b.recordedAt)));
      };
      const thorDesafioKey = r =>
        r.date + '/' + r.desafio + '/' + r.revision;
      const thorDesafioLatest = async () => {
        // Feedback de versao substituida (refazer) sai da leitura e da
        // absorcao: estrela antiga nao abre resultado novo nem entra
        // no mental. Historico fica no store, memoria nao e tocada.
        const latest = new Map();
        const fbs = await thorDesafioFeedbacks();
        const datas = [...new Set(fbs.map(r => r.date).filter(Boolean))];
        const apagadoAte = new Map(await Promise.all(datas.map(async d =>
          [d, (await diaDesafiosPostado(d))?.feedbackApagadoAteVersao || 0])));
        for (const r of fbs) {
          if ((r.desafioVersao || 1) <= (apagadoAte.get(r.date) || 0)) continue;
          latest.set(r.date + '/' + r.desafio, r);
        }
        return [...latest.values()];
      };
      // Cofre: 200 jogadas curtas em números, 1 registro por entrada.
      // É memória de trabalho (não voto): entrada removida na revisão
      // sai do store; o diário da absorção guarda o resumo do porquê.
      const cofreEntries = async () => (await getMany(
        await store.list('thor-cofre/entries/'))).filter(Boolean);
      // Timeline do cofre (só adm, Modelos; sem inbox): o que ele
      // apagou/salvou, com marca/nota/motivo e contagem de feedback
      // quando existe. Evento leve, sem cena/números; apagar a
      // entrada nunca apaga o evento. Feedback ausente = null
      // (sem dados), nunca zero inventado.
      const feedbackResumoCofre = e => {
        const f = e?.feedback;
        if (!f || typeof f !== 'object') return null;
        const num = v => Number.isFinite(Number(v)) ? Number(v) : null;
        return { votos: num(f.votos), concordam: num(f.concordam),
          divergem: num(f.divergem), retrucadas: num(f.retrucadas),
          veredito: f.veredito || null };
      };
      const registrarTimelineCofre = async eventos => {
        for (const ev of eventos || []) {
          if (!ev?.entryId && !ev?.playId) continue;
          const at = ev.at || new Date().toISOString();
          const decidido = decidirJogadaCofre(ev.entrada || ev);
          const registro = { at, date: ev.date || todaySaoPaulo(),
            tipo: ev.tipo, entryId: ev.entryId || null,
            playId: ev.playId || null,
            marca: ev.marca || decidido.marca || null,
            notaThor: ev.notaThor ?? decidido.notaThor ?? null,
            criterio: ev.criterio || decidido.criterioDecisao || null,
            motivo: ev.motivo || null,
            feedback: ev.feedback !== undefined ? ev.feedback
              : feedbackResumoCofre(ev.entrada || ev),
            fonte: ev.fonte || null };
          const id = (await sha(JSON.stringify(registro))).slice(0, 16);
          await store.setNew('thor-cofre/timeline/' +
            at.replace(/[:.]/g, '-') + '-' + id + '.json',
            { id, ...registro }).catch(() => false);
        }
      };
      // patch2255: timeline com cache de 60s no processo — /cofre
      // nao recalcula absorcoes antigas a cada abertura (timeout).
      const timelineCofre = async () => {
        if (timelineCache2255 && Date.now() - timelineCache2255.at < 60000)
          return timelineCache2255.valor;
        const valor = await timelineCofreSemCache();
        timelineCache2255 = { at: Date.now(), valor };
        return valor;
      };
      const timelineCofreSemCache = async () => {
        const eventos = (await getMany(
          await store.list('thor-cofre/timeline/')))
          .filter(e => e && typeof e === 'object' && e.tipo);
        // Passado antes da timeline existir: absorções antigas já
        // guardavam cofre.removed (entryId/playId/motivo). Entra
        // rotulado como fonte antiga, sem inventar marca/feedback.
        const vistos = new Set(eventos.map(e =>
          [e.tipo, e.entryId, e.playId, e.date].join('|')));
        for (const r of await absorptionRecords().catch(() => [])) {
          for (const rem of r?.cofre?.removed || []) {
            const chave = ['apagou', rem.entryId, rem.playId, r.date].join('|');
            if (vistos.has(chave)) continue;
            vistos.add(chave);
            eventos.push({ id: 'antigo-' + chave, at: r.absorbedAt || null,
              date: r.date || null, tipo: 'apagou',
              entryId: rem.entryId || null, playId: rem.playId || null,
              marca: null, notaThor: null, criterio: null,
              motivo: rem.motivo || null, feedback: null,
              fonte: 'absorcao-antiga' });
          }
        }
        // Motivo especifico mesmo sem ver o lance (jojos 29/12):
        // codigo cru vira frase com nota/criterio/feedback reais.
        for (const e of eventos) {
          const fb = e.feedback;
          const fbTxt = fb ? [fb.votos != null ? fb.votos + ' voto(s)' : null,
            fb.concordam != null ? fb.concordam + ' concordam' : null,
            fb.divergem != null ? fb.divergem + ' divergem' : null,
            fb.veredito ? 'veredito ' + fb.veredito : null]
            .filter(Boolean).join(', ') : 'sem feedback humano gravado nesta entrada';
          const base = {
            reviu_sozinho_mudou_de_ideia: 'Reviu sozinho, sem feedback novo, e mudou de ideia: a opinião nova dele já entrou na neural antes de apagar',
            duvida_resolvida: 'A dúvida se resolveu na revisão dele: ele fechou a leitura e tirou do cofre, opinião capturada antes do delete',
            aprendeu: 'Ele marcou que aprendeu com esta jogada e incorporou na neural, por isso saiu do cofre',
            excluiu_sozinho_estudando: 'Excluiu sozinho estudando replay: julgou que a jogada não precisava mais ficar guardada'
          }[e.motivo] || e.motivo || 'Saiu na revisão do cofre (motivo antigo não gravado na entrada)';
          e.motivoDetalhe = base +
            (e.marca ? ' · marca dele: ' + e.marca : '') +
            (e.notaThor != null ? ' · nota dele ' + e.notaThor + '/10' : '') +
            (e.criterio ? ' · critério: ' + e.criterio : '') +
            ' · feedback: ' + fbTxt + '.';
        }
        eventos.sort((a, b) => String(b.at || b.date || '')
          .localeCompare(String(a.at || a.date || '')));
        const contagens = { total: eventos.length, apagou: 0, salvou: 0,
          salvouAposFeedback: 0, porMotivo: {}, porMarca: {} };
        for (const e of eventos) {
          if (e.tipo === 'apagou') contagens.apagou++;
          else if (e.tipo === 'salvou-apos-feedback')
            contagens.salvouAposFeedback++;
          else if (e.tipo === 'salvou') contagens.salvou++;
          const motivo = e.motivo || 'sem motivo gravado';
          contagens.porMotivo[motivo] =
            (contagens.porMotivo[motivo] || 0) + 1;
          if (e.marca) contagens.porMarca[e.marca] =
            (contagens.porMarca[e.marca] || 0) + 1;
        }
        const atualCofre = (await cofreEntries().catch(()=>[])).length;
        return { contagens: { ...contagens, atual: atualCofre, cap: COFRE_CAP, atualTexto: atualCofre + '/' + COFRE_CAP }, eventos: eventos.slice(0, 80),
          note: 'Só adm, sem inbox. Apagou = saiu do cofre (opinião ' +
            'dele já capturada pra neural antes do delete); salvou = ' +
            'marcou/manteve; salvou-apos-feedback = revisou com ' +
            'feedback e manteve. Feedback null = sem contagem ' +
            'gravada, não é zero.' };
      };
      const saveCofre = async (kept, removed) => {
        // Timeline ANTES do delete: depois não sobra entrada pra contar.
        await registrarTimelineCofre((removed || []).map(e => ({
          tipo: 'apagou', entrada: e, entryId: e.entryId,
          playId: e.playId, fonte: 'revisao-cofre',
          motivo: e.motivo ||
            'removida na revisão do cofre (motivo não gravado na entrada)' })))
          .catch(() => {});
        for (const e of removed || [])
          await store.delete('thor-cofre/entries/' + e.entryId + '.json');
        for (const e of kept || []) {
          const key = 'thor-cofre/entries/' + e.entryId + '.json';
          await store.delete(key);
          await store.setNew(key, e);
        }
      };
      // Opinião dele que saiu do cofre fora da absorção (estudo excluiu,
      // teto de 200): capturada ANTES do delete e treinada na neural na
      // absorção das 04:00. Apagar do cofre nunca apaga a opinião dele.
      const NEURAL_OPINIONS_KEY = 'thor-neural-opinions/pending.json';
      const pendingNeuralOpinions = async () =>
        (await store.get(NEURAL_OPINIONS_KEY))?.examples || [];
      const queueNeuralOpinions = async examples => {
        const byId = new Map((await pendingNeuralOpinions())
          .map(e => [e.id, e]));
        for (const e of examples || []) if (e?.id) byId.set(e.id, e);
        const all = [...byId.values()].slice(-400);
        await store.delete(NEURAL_OPINIONS_KEY);
        await store.setNew(NEURAL_OPINIONS_KEY,
          { examples: all, updatedAt: new Date().toISOString() });
        return all.length;
      };
      const clearNeuralOpinions = async () =>
        store.delete(NEURAL_OPINIONS_KEY);

      // Inbox: qual lance é o recibo (rótulo + link pra ver o lance).
      const LANCE_CAT = { com_bola: 'Com a bola', sem_bola: 'Sem bola',
        defensiva: 'Defensiva' };
      const lanceDataBR = d => { const p = String(d || '').split('-');
        return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : (d || ''); };
      const lanceMaps = async () => {
        const challengeByPlayKey = new Map();
        for (const c of await getMany(await store.list('challenges/')))
          if (c?.playKey) challengeByPlayKey.set(c.playKey, c);
        const itemByDateItem = new Map();
        for (const set of await getMany(await store.list('bifurcations/')))
          for (const item of (Array.isArray(set?.items) ? set.items : []))
            itemByDateItem.set(set.date + '/' + item.itemId,
              { ...item, date: set.date, total: set.items.length,
              thorPreferred: item.thorPreference?.preferred || null });
        return { challengeByPlayKey, itemByDateItem };
      };
      const lanceAvaliacao = (playKey, playId, date, maps) => {
        const c = maps.challengeByPlayKey.get(playKey);
        const dia = c?.date || date;
        return { kind: 'avaliacao', date: dia, playKey, playId: playId || c?.playId || null,
          itemIndex: c?.itemIndex ?? null,
          label: 'Avaliação humana' +
            (c?.itemIndex ? ' · lance ' + c.itemIndex + ' de ' + (c.dailyTotal || 5) : '') +
            (dia ? ' · ' + lanceDataBR(dia) : ''),
          href: '/hbr2-avaliacao.html?date=' + encodeURIComponent(dia || '') +
            '&playKey=' + encodeURIComponent(playKey || '') };
      };
      const lanceBifurcacao = (date, itemId, category, maps) => {
        const item = maps.itemByDateItem.get(date + '/' + itemId);
        const cat = LANCE_CAT[category || item?.category] || category || '';
        return { kind: 'bifurcacao', date, itemId, category: category || item?.category || null,
          slot: item?.slot ?? null,
          label: 'Bifurcação' +
            (item?.slot ? ' ' + item.slot + ' de ' + (item.total || 3) : '') +
            (cat ? ' · ' + cat : '') +
            (item?.focalLabel ? ' · ' + item.focalLabel : '') +
            (date ? ' · ' + lanceDataBR(date) : ''),
          href: '/hbr2-bifurcacao.html?date=' + encodeURIComponent(date || '') +
            '&itemId=' + encodeURIComponent(itemId || '') };
      };
      // DM do inbox (conserto 29/12/2026): bifurcacao feita HOJE nao
      // tinha mensagem porque recibo so nascia na absorcao das 04:00
      // (e voto sem comentario era filtrado fora). Agora o voto gera a
      // DM na hora, com o MESMO sourceKey da absorcao
      // ('vote:'+voteId): absorcao/backfill dedupe por sourceKey e
      // rerun nunca duplica. Mensagem so do proprio avaliador.
      const gerarDmInbox = async (src, existingKeys = null) => {
        if (!src?.reviewerId || !src.sourceKey)
          return { created: false, receiptId: null };
        const receiptId = src.existingReceipt?.receiptId ||
          'recibo-' + (await sha(src.sourceKey)).slice(0, 16);
        const key = 'inbox/' + receiptId + '.json';
        const existente = src.existingReceipt || await store.get(key);
        // Desafio do dia: mensagem unica que se atualiza quando ele
        // responde mais um, nunca uma nova por desafio (30/12).
        if (existente && src.sourceType === 'thor-desafios') src.regenerar = true;
        if (existente && !src.regenerar) {
          existingKeys?.add(src.sourceKey);
          return { created: false, duplicada: true, receiptId,
            receipt: existente };
        }
        if (existente && existingKeys?.has(src.sourceKey) && !src.regenerar)
          return { created: false, duplicada: true, receiptId };
        const name = src.name ||
          (await reviewerNames())[src.reviewerId] || src.reviewerId;
        const recibo = src.resumo || reciboInbox(src.minha?.comment || '');
        const receipt = {
          receiptId, reviewerId: src.reviewerId, name,
          sourceType: src.sourceType, sourceKey: src.sourceKey,
          date: src.date, stars: src.stars ?? null,
          choice: src.choice ?? null, thorChoice: src.thorChoice ?? null,
          minha: src.minha || null, lance: src.lance || null,
          lanceDetalhe: src.lanceDetalhe || null,
          thorLeitura: src.thorLeitura || null,
          momentosResumo: momentosLevesInbox(src.momentos || []),
          anexoProva: provaAnexoInbox(src.momentos || []) || null,
          teste04Agendado: src.teste04Agendado === true,
          interpretacao: recibo.interpretacao || '',
          comentarioOriginal: recibo.comentarioOriginal || '',
          interpretacaoConfianca: recibo.interpretacaoConfianca || 'baixa',
          pergunta: recibo.pergunta || null,
          absorptionId: src.absorptionId || null,
          backfill: !!src.backfill,
          createdAt: src.createdAt || new Date().toISOString(),
          schedule: src.schedule || 'imediato (voto confirmado)',
          status: 'ainda não testado',
          thorResponde: respostaThorInbox({ name, receiptId,
            sourceKey: src.sourceKey, reviewerId: src.reviewerId,
            date: src.date, sourceType: src.sourceType,
            status: 'ainda não testado', choice: src.choice ?? null,
            stars: src.stars ?? null, thorChoice: src.thorChoice ?? null,
            minha: src.minha || null, lance: src.lance || null,
            lanceDetalhe: src.lanceDetalhe || null,
            thorLeitura: src.thorLeitura || null,
            momentos: src.momentos || [],
            teste04Agendado: src.teste04Agendado === true,
            interpretacao: recibo.interpretacao || '',
            interpretacaoConfianca: recibo.interpretacaoConfianca || 'baixa',
            comentarioOriginal: recibo.comentarioOriginal || '' }),
          text: textoReciboInbox(recibo) };
        if (existente) {
          // Refazer msg de hoje: regenera resposta/tema no MESMO recibo
          // (sem duplicar, sem apagar leitura/criacao original).
          const refeito = { ...existente, ...receipt,
            receiptId: existente.receiptId,
            sourceKey: existente.sourceKey,
            createdAt: existente.createdAt || receipt.createdAt,
            readAt: existente.readAt || null,
            regeneradaEm: new Date().toISOString() };
          if (typeof store.set === 'function') await store.set(key, refeito);
          existingKeys?.add(src.sourceKey);
          return { created: false, duplicada: true, regenerada: true,
            receiptId, receipt: refeito };
        }
        const created = await store.setNew(key, receipt);
        if (created) existingKeys?.add(src.sourceKey);
        return { created, duplicada: !created, receiptId,
          receipt: created ? receipt : await store.get(key) };
      };
      // Detalhe real do lance pra resposta do inbox: opcoes, focal,
      // explicacao (mecanismo) e stats guardadas. So depois do voto
      // (recibo so existe pos-voto): nunca spoiler, nunca outro avaliador.
      const detalheBifurcacao = (item, v = {}) => {
        if (!item) return { category: v.category || null, focalLabel: null };
        let explicacao = item.thorPreference?.explanation?.summary || '';
        try {
          const esp = bifurcationChoiceExplanation(item);
          if (esp?.summary && !item.thorPreference?.modelVersion)
            explicacao = esp.summary;
        } catch {}
        const probA = Number(item.thorPreference?.probabilityA ??
          v.thorProbabilityA);
        const thor = item.thorPreference?.preferred || v.thorPreferred;
        return { category: item.category || v.category || null,
          focalLabel: item.focalLabel || null,
          opcoes: Object.fromEntries((item.options || [])
            .map(o => [o.id, { label: o.label || null, kind: o.kind || null }])),
          explicacao,
          conviccaoPct: Number.isFinite(probA)
            ? Math.round((thor === 'B' ? 1 - probA : probA) * 100) : null,
          branchStats: item.simulation?.branches ? {
            repetitions: item.simulation.repetitions || null,
            A: { outcomeCounts: item.simulation.branches.A?.outcomeCounts || {},
                 eventStats: item.simulation.branches.A?.eventStats || {} },
            B: { outcomeCounts: item.simulation.branches.B?.outcomeCounts || {},
                 eventStats: item.simulation.branches.B?.eventStats || {} } }
            : (v.snapshot?.branchStats || null) };
      };
      const fonteDmBifurcacao = (v, maps = null, dateOverride = null) => {
        const item = maps?.itemByDateItem?.get(v.date + '/' + v.itemId);
        return {
        sourceType: 'bifurcacao', sourceKey: 'vote:' + v.voteId,
        reviewerId: v.reviewerId, date: dateOverride || v.date, choice: v.choice,
        thorChoice: v.thorPreferred || item?.thorPreference?.preferred || null,
        minha: { choice: v.choice, bothHaveError: !!v.bothHaveError,
          objective: v.objective || null, comment: v.comment || '',
          confidenceLabel: v.confidenceLabel || null,
          playerRatings: v.playerRatings || [] },
        lance: lanceBifurcacao(v.date, v.itemId, v.category,
          maps || { itemByDateItem: new Map() }),
        lanceDetalhe: detalheBifurcacao(item, v),
        momentos: v.momentos || [],
        // Promessa de teste so se a cena guardada da pra clonar/rodar
        // na absorcao (auditoria KO); senao resposta fala em reflexao.
        teste04Agendado: cenaTeste04(item).ok,
        resumo: reciboInbox(v.comment || '') }; };
      const mapsDoSet = (set, date) => ({ itemByDateItem: new Map(
        (set?.items || []).map(i => [date + '/' + i.itemId,
          { ...i, date, total: set.items.length }])) });

      // Varredura completa dos votos gravados: registro de voto (com
      // fallback de campos pela chave e voteId legado) + escolhas do
      // resumo confirmado sem registro de voto. Nada e inventado:
      // resumo so vira fonte de DM, voto/treino nao e recriado.
      // Datas reais do registro (SP): voto pode ter recordedAt velho e
      // resumo confirmado HOJE (summary-confirm com voto prior mantem o
      // recordedAt antigo) — elegibilidade e por QUALQUER atividade
      // gravada hoje, sem inventar data. Legado: epoch s/ms e campos
      // submittedAt/votedAt/updatedAt/timestamp tambem contam.
      const datasRegistroSP = r => {
        const dias = new Set();
        for (const campo of ['recordedAt', 'confirmedAt',
          'summaryConfirmedAt', 'submittedAt', 'votedAt', 'createdAt',
          'updatedAt', 'voteDate', 'at', 'timestamp', 'ts']) {
          const v = r?.[campo];
          if (v == null || v === '') continue;
          if (typeof v === 'number' || /^\d{10,13}$/.test(String(v))) {
            const ms = Number(v) < 1e12 ? Number(v) * 1000 : Number(v);
            const d = dateSaoPauloOf(new Date(ms).toISOString());
            if (d) dias.add(d); continue;
          }
          if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) { dias.add(String(v)); continue; }
          const d = dateSaoPauloOf(v); if (d) dias.add(d);
        }
        return [...dias].sort();
      };
      const dataRegistroSP = r => datasRegistroSP(r).at(-1) || null;
      const scanBifurcationVotes = async () => {
        const keys = await store.list('bifurcation-votes/');
        const values = await getMany(keys);
        const votes = []; const vistos = new Set();
        for (let i = 0; i < keys.length; i++) {
          const m = keys[i].match(/^bifurcation-votes\/(\d{4}-\d{2}-\d{2})\/([^/]+)\/([^/]+)\.json$/);
          const raw = values[i] && typeof values[i] === 'object' ? values[i] : {};
          const date = raw.date || m?.[1], itemId = raw.itemId || m?.[2],
            reviewerId = raw.reviewerId || m?.[3];
          if (!date || !itemId || !reviewerId) continue;
          const voteId = raw.voteId ||
            await sha(JSON.stringify([date, itemId, reviewerId]));
          const v = { ...raw, voteId, date, itemId, reviewerId,
            choice: raw.choice || null,
            thorPreferred: raw.thorPreferred || raw.thorChoice || null,
            comment: raw.comment || '' };
          votes.push(v); vistos.add(date + '/' + itemId + '/' + reviewerId);
        }
        const summaryKeys = await store.list('bifurcation-summaries/');
        const summaries = await getMany(summaryKeys);
        const maps = await lanceMaps();
        let escolhasResumo = 0;
        for (let i = 0; i < summaryKeys.length; i++) {
          const m = summaryKeys[i].match(/^bifurcation-summaries\/(\d{4}-\d{2}-\d{2})\/([^/]+)\.json$/);
          const sum = summaries[i];
          if (!sum || typeof sum !== 'object') continue;
          const date = sum.date || m?.[1], reviewerId = sum.reviewerId || m?.[2];
          if (!date || !reviewerId) continue;
          for (const c of (Array.isArray(sum.choices) ? sum.choices : [])) {
            escolhasResumo++;
            if (!c?.itemId) continue;
            const existente = votes.find(v => v.date === date &&
              v.itemId === c.itemId && v.reviewerId === reviewerId);
            if (existente) {
              // Resumo confirmado depois do voto: confirmedAt do resumo
              // e atividade real do avaliador — sem merge, voto prior
              // com recordedAt velho nunca ficava elegivel hoje.
              existente.summaryConfirmedAt = sum.confirmedAt ||
                sum.recordedAt || existente.summaryConfirmedAt || null;
              if (!existente.confirmedAt && sum.confirmedAt)
                existente.confirmedAt = sum.confirmedAt;
              continue;
            }
            if (vistos.has(date + '/' + c.itemId + '/' + reviewerId)) continue;
            const item = maps.itemByDateItem.get(date + '/' + c.itemId);
            votes.push({ voteId: await sha(JSON.stringify([date, c.itemId, reviewerId])),
              date, itemId: c.itemId, reviewerId, category: c.category || item?.category || null,
              choice: c.choice || null, bothHaveError: !!c.bothHaveError,
              objective: c.objective || null, comment: c.comment || '',
              momentos: c.momentos || [],
              thorPreferred: item?.thorPreferred || null,
              recordedAt: sum.confirmedAt || sum.recordedAt || null,
              confirmedAt: sum.confirmedAt || null, fonteResumo: true });
            vistos.add(date + '/' + c.itemId + '/' + reviewerId);
          }
        }
        votes.sort((a, b) => String(a.recordedAt || a.confirmedAt || '')
          .localeCompare(String(b.recordedAt || b.confirmedAt || '')));
        return { votes, escaneados: { registros: keys.length,
          resumos: summaryKeys.length, escolhasResumo, total: votes.length } };
      };
      // Backfill: voto antigo/hoje sem DM ganha a mensagem que faltava,
      // sem duplicar (sourceKey). reviewerId=null so na absorcao/adm
      // all=1; na leitura normal, so os votos do proprio avaliador
      // (kun nunca recebe nem ve DM/voto do jojos).
      const backfillDmBifurcacao = async (reviewerId = null) => {
        const votes = (await scanBifurcationVotes()).votes.filter(v =>
          !reviewerId || v.reviewerId === reviewerId);
        if (!votes.length) return 0;
        const existing = new Set();
        for (const r of await getMany(await store.list('inbox/')))
          if (r?.sourceKey) existing.add(r.sourceKey);
        const faltando = votes.filter(v => !existing.has('vote:' + v.voteId));
        if (!faltando.length) return 0;
        const maps = await lanceMaps();
        const names = await reviewerNames();
        let created = 0;
        for (const v of faltando) {
          const src = fonteDmBifurcacao(v, maps);
          src.name = names[v.reviewerId] || v.reviewerId;
          src.backfill = true;
          src.schedule = 'backfill (voto sem DM)';
          if ((await gerarDmInbox(src, existing)).created) created++;
        }
        return created;
      };
      // Backfill do dia (jojos 29/12: refazer msgs de hoje pra
      // todos): avaliacao+bifurcacao+cofre+desafio a partir dos
      // registros gravados, cada avaliador no proprio inbox
      // (kun nunca ve jojos), dedup sourceKey/assinatura cofre sem
      // duplicar. Retorna so contagens por tipo/avaliador.
      const backfillInboxDia = async (date, reviewerId = null, opts = {}) => {
        const regenerar = !!opts.regenerar;
        const meu = id => !reviewerId || id === reviewerId;
        const existing = new Set(); const cofreAssinaturas = new Map();
        const cofrePorLance = new Map();
        for (const r of await getMany(await store.list('inbox/'))) {
          if (!r?.sourceKey) continue;
          existing.add(r.sourceKey);
          if (r.sourceType === 'cofre-duvida') {
            cofreAssinaturas.set(chaveDedupCofre(r.reviewerId,
              r.lance?.playId, r.lance?.entryId,
              r.comentarioOriginal || r.minha?.comment || ''), r);
            // Recibo antigo pode ter comentario truncado: casa tambem
            // por avaliador+jogada pra regenerar no mesmo recibo.
            const lk = [r.reviewerId, r.lance?.playId || '',
              r.lance?.entryId || ''].join('|');
            if (!cofrePorLance.has(lk)) cofrePorLance.set(lk, r);
          }
        }
        const maps = await lanceMaps(); const names = await reviewerNames();
        const contagem = {}; let created = 0, regeneradas = 0;
        const escaneados = { avaliacao: 0, bifurcacao: 0,
          'cofre-duvida': 0, 'thor-desafios': 0 };
        const bucket = (tipo, rid) => {
          contagem[tipo] = contagem[tipo] || {};
          contagem[tipo][rid] = contagem[tipo][rid] ||
            { escaneados: 0, criadas: 0, jaExistiam: 0, regeneradas: 0 };
          return contagem[tipo][rid];
        };
        const registra = async src => {
          if (!src.reviewerId || !meu(src.reviewerId)) return;
          const b = bucket(src.sourceType, src.reviewerId);
          b.escaneados++; escaneados[src.sourceType]++;
          src.name = names[src.reviewerId] || src.reviewerId;
          src.backfill = true; src.schedule = 'backfill dia ' + date;
          src.regenerar = regenerar;
          const dm = await gerarDmInbox(src, existing);
          if (dm.created) { created++; b.criadas++; }
          else if (dm.regenerada) { regeneradas++; b.regeneradas++; b.jaExistiam++; }
          else b.jaExistiam++;
        };
        // Avaliacao humana (replay): ultima revisao, dia do registro SP.
        const latest = new Map();
        for (const r of await allReviews())
          latest.set(r.playKey + '/' + r.reviewerId, r);
        for (const r of latest.values()) {
          if (dataRegistroSP(r) !== date) continue;
          await registra({ sourceType: 'avaliacao',
            sourceKey: 'review:' + r.playKey + '/' + r.reviewerId + '/' + r.revision,
            reviewerId: r.reviewerId, date, stars: r.stars,
            minha: { rating: r.rating, stars: r.stars,
              scaleVersion: r.scaleVersion || ESCALA_ANTIGA,
              scaleLabel: r.scaleVersion === ESCALA_UNIFICADA ? escalaLabel(r.stars) : null,
              comment: limparTagsInternas(r.comment || ''),
              aspects: r.aspects || {}, playerRatings: r.playerRatings || [] },
            lance: lanceAvaliacao(r.playKey, r.playId, date, maps),
            momentos: r.momentos || [],
            resumo: reciboInbox(r.comment || '') });
        }
        // Bifurcacao (replay): conjunto de ontem votado hoje entra —
        // elegivel por data do conjunto OU data do registro (SP).
        const scanBif = await scanBifurcationVotes();
        escaneados.bifurcacaoRegistros = scanBif.escaneados.registros;
        escaneados.bifurcacaoResumos = scanBif.escaneados.resumos;
        escaneados.bifurcacaoEscolhasResumo = scanBif.escaneados.escolhasResumo;
        const datasAgg = {};
        for (const v of scanBif.votes) {
          const registroDia = dataRegistroSP(v);
          const resumoDia = v.summaryConfirmedAt
            ? dateSaoPauloOf(v.summaryConfirmedAt) : null;
          const elegivel = v.date === date || registroDia === date;
          const chave = [v.date, registroDia || '-', resumoDia || '-',
            v.reviewerId, elegivel ? 'elegivel' : 'fora'].join('|');
          datasAgg[chave] = (datasAgg[chave] || 0) + 1;
          if (!elegivel) continue;
          await registra(fonteDmBifurcacao(v, maps,
            registroDia === date ? date : v.date));
        }
        escaneados.bifurcacaoDatas = Object.entries(datasAgg)
          .map(([k, n]) => { const [conjunto, registro, resumo, avaliador,
            estado] = k.split('|');
            return { conjunto, registro, resumo, avaliador, estado, n }; })
          .sort((a, b) => (a.conjunto + a.avaliador)
            .localeCompare(b.conjunto + b.avaliador));
        // Cofre (replay): feedback do dia, dedup por assinatura;
        // recibo antigo errado regenera no mesmo recibo.
        const cofreVistos = new Set();
        for (const k of await store.list('thor-cofre-duvida-feedback/')) {
          const f = await store.get(k).catch(() => null);
          if (!f || (f.date || dataRegistroSP(f)) !== date) continue;
          const rid = f.reviewerId || OWNER_REVIEWER_ID;
          if (!meu(rid)) continue;
          const assinatura = chaveDedupCofre(rid, f.playId, f.entryId, f.texto);
          if (cofreVistos.has(assinatura)) {
            const b = bucket('cofre-duvida', rid);
            b.escaneados++; escaneados['cofre-duvida']++; b.jaExistiam++;
            continue;
          }
          cofreVistos.add(assinatura);
          await registra({ sourceType: 'cofre-duvida',
            sourceKey: 'cofre-duvida:' + (await sha(assinatura)).slice(0, 24),
            existingReceipt: cofreAssinaturas.get(assinatura) ||
              cofrePorLance.get([rid, f.playId || '', f.entryId || ''].join('|')) || null,
            reviewerId: rid, date,
            minha: { comment: limparTagsInternas(f.texto || ''),
              veredito: f.veredito, botoesMarcados: f.botoesMarcados || [] },
            lance: { kind: 'cofre-duvida', date, playId: f.playId || null,
              entryId: f.entryId || null,
              label: '🤔 Dúvida do cofre' + (f.categoria ? ' · ' + f.categoria : ''),
              href: '/hbr2-cofre.html' },
            momentos: f.momentos || [],
            momentos: f.momentos || [],
            resumo: { interpretacao: '',
              comentarioOriginal: limparTagsInternas(f.texto || ''),
              interpretacaoConfianca: 'baixa', pergunta: 'Quer completar algo?' } });
        }
        // Desafio/solucao (replay): dia do desafio ou do registro SP.
        const desafios = (await thorDesafioLatest())
          .filter(r => r.date === date || dataRegistroSP(r) === date);
        if (desafios.length && meu(OWNER_REVIEWER_ID)) {
          const media = desafios.reduce((t, r) => t + (r.stars || 0), 0) / desafios.length;
          const textos = desafios.map(r => r.retrucada || '').filter(Boolean);
          const comentarios = desafios.flatMap(r => [r.retrucada || '',
            ...(r.acoes || []).map(a => a.comment || ''),
            r.blueTotal?.comment || '', r.blueRealism?.comment || ''])
            .map(t => limparTagsInternas(t)).filter(Boolean);
          await registra({ sourceType: 'thor-desafios',
            sourceKey: 'thor-desafios:' + date, // uma msg por dia, atualiza a mesma
            reviewerId: OWNER_REVIEWER_ID, date, stars: Math.round(media),
            minha: { comment: comentarios.join(' '), stars: Math.round(media),
              desafios: desafios.map(r => ({ desafio: r.desafio,
                stars: r.stars, retrucada: limparTagsInternas(r.retrucada || ''),
                acoes: r.acoes || [], solucao: r.solucao || null,
                blueRealism: r.blueRealism || null,
                blueTotal: r.blueTotal || null,
                opiniaoResposta: r.opiniaoResposta || null })) },
            lance: { kind: 'thor-desafios', date,
              label: '🎬 Solução do THOR · desafios de ' + lanceDataBR(date),
              href: '/hbr2-thor-desafios.html?date=' + encodeURIComponent(date) },
            momentos: desafios.flatMap(r => r.momentos || []),
            resumo: { interpretacao: 'Tu avaliaste minha solução em ' +
                desafios.length + ' desafio(s), média ' + media.toFixed(1) + '/5.',
              comentarioOriginal: comentarios.join(' '),
              interpretacaoConfianca: 'alta', pergunta: null } });
        }
        return { date, created, regeneradas, escaneados, contagem };
      };
      const isLegacyBifurcationSet = set => !!set &&
        (set.items?.length !== 3 || set.bifurcationVersion === 'thor-bifurcation-v1' ||
         set.testOnly === true);
      const voteEligibility = (set, item) => isLegacyBifurcationSet(set)
        ? { testOnly: true, measuredOnly: false, trainingEligible: false }
        : { testOnly: false, measuredOnly: !!item.measuredOnly,
            trainingEligible: !!item.trainingEligible };
      const conditionalEligibility = (set, item, clean) => {
        const base = voteEligibility(set, item);
        if (!clean.noChoice) return { ...base, decidable: true,
          noChoice: false, measuredEligible: !!base.measuredOnly };
        // Nao da pra escolher: fora do treino, fora da concordancia e
        // fora da medicao da sorteada; contado a parte.
        return { testOnly: base.testOnly, measuredOnly: false,
          trainingEligible: false, decidable: false, noChoice: true,
          measuredEligible: false };
      };
      const publicBifurcationItem = (item, myVote, set = null) => {
        const eligibility = set ? voteEligibility(set, item)
          : { testOnly: !!item.testOnly, measuredOnly: !!item.measuredOnly,
              trainingEligible: !!item.trainingEligible };
        if (myVote) {
          // Resumo regenerado do estado guardado: conjunto antigo ganha o
          // porquê com números do lance, sem mudar voto nem preferência.
          const specific = bifurcationChoiceExplanation(item);
          const stored = item.thorPreference.explanation || {};
          const { selectionMode: _sm, measuredOnly: _mo,
            trainingEligible: _te, ...itemPublico } = item;
          const { selectionMode: _vsm, measuredOnly: _vmo,
            trainingEligible: _vte, ...myVotePublico } = myVote;
          return { ...itemPublico, testOnly: eligibility.testOnly,
            measuredOnly: null, trainingEligible: null,
            myVote: myVotePublico,
            thorPreference: specific ? { ...item.thorPreference,
              explanation: { ...stored, ...specific,
                // Versão aprovada já decidiu: resumo/preferência guardados mandam.
                ...(item.thorPreference.modelVersion
                  ? { summary: stored.summary, bestOption: item.thorPreference.preferred }
                  : {}) } }
              : item.thorPreference };
        }
        // mechanicsSignals (parede/trave/fake candidato) só depois do voto:
        // antes seria spoiler do que acontece no lance.
        const { thorPreference, selectionMode, measuredOnly, trainingEligible,
          doubt, score, mechanicsSignals, ...rest } = item;
        // Antes do voto nem eligibility vai: measuredOnly/trainingEligible
        // revelariam qual e a sorteada. testOnly fica (conjunto de teste).
        return { ...rest, testOnly: eligibility.testOnly,
          measuredOnly: null, trainingEligible: null,
          options: item.options.map(({ score, ...o }) => o),
          simulation: { controllerVersion: item.simulation.controllerVersion,
            repetitions: item.simulation.repetitions,
            branches: Object.fromEntries(['A', 'B'].map(branch => [branch, {
              representative: { durationSeconds:
                  item.simulation.branches[branch].representative.durationSeconds,
                frames: item.simulation.branches[branch].representative.frames }
            }])) },
          myVote: null };
      };
      if (route === '/challenges/replace-day' && request.method === 'POST') {
        // Adm substitui os 5 lances oficiais do dia (ex.: janela cortava a
        // jogada no meio) por 5 novos ja gerados. Seguranca igual a
        // bifurcacao: so owner, confirma a data, velhos arquivados, e se ja
        // houver avaliacao em qualquer lance do dia a troca e recusada
        // (voto confirmado nunca muda de lance).
        if (me.role !== 'owner') return json({ error: 'Só o adm substitui os lances do dia.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
        if (!date || body.confirm !== date)
          return json({ error: 'Confirma digitando a data exata.' }, 400);
        const existing = [];
        for (const slot of OFFICIAL_REVIEW_SLOTS) {
          const c = await store.get('challenges/' + date + '-' + slot + '.json');
          if (c) existing.push(c);
        }
        if (!existing.length)
          return json({ error: 'Sem lances oficiais nesse dia pra substituir; gera pelo fluxo normal.' }, 404);
        let reviews = 0;
        for (const c of existing) reviews += (await store.list('reviews/' + c.playKey + '/')).length;
        if (body.checkOnly === true)
          return json({ ok: true, date, canReplace: reviews === 0, reviews,
            items: existing.length, playIds: existing.map(c => c.playId) });
        if (reviews)
          return json({ error: 'Já tem avaliação confirmada nesse dia; não troco os lances (voto nunca muda de lance).' }, 409);
        const items = Array.isArray(body.items) ? body.items : [];
        if (items.length !== DAILY_REVIEW_COUNT ||
            items.some((it, i) => it?.slot !== OFFICIAL_REVIEW_SLOTS[i]))
          return json({ error: 'Substituição exige os 5 slots oficial-18h-1..5 em ordem.' }, 400);
        const plays = items.map(it => validatePlay(it.play || {}));
        const playIds = new Set();
        for (const play of plays) {
          if (play.origin?.kind !== 'thor_memory' || !play.origin.sourceReplayId ||
              !Number.isInteger(play.origin.sampleIndex))
            return json({ error: 'Lance novo exige origem thor_memory rastreável.' }, 400);
          if (!Array.isArray(play.samples) || play.samples.length < 20)
            return json({ error: 'Lance novo exige janela real da memória (mínimo 20 amostras).' }, 400);
          // teto/cotas de duração validados no conjunto, logo abaixo
          if (playIds.has(play.playId))
            return json({ error: 'Os 5 lances novos precisam ser distintos.' }, 400);
          playIds.add(play.playId);
        }
        // Duração (30/12): os 5 juntos — máx. 2 longas até 30s, 1 de
        // até 20s, 2 menores que 20s, nenhuma acima de 30s.
        const duracoes = plays.map(duracaoJogadaSegundos);
        const regraDuracao = validarDuracoesAvaliacao(duracoes,
          { exigirConhecidas: true });
        if (!regraDuracao.ok) return json({ error: regraDuracao.erro }, 400);
        const others = [];
        for (const k of await store.list('challenges/')) {
          const c = await store.get(k);
          if (c && !(c.date === date && OFFICIAL_REVIEW_SLOTS.includes(c.slot))) others.push(c);
        }
        // Nem os lances trocados voltam: experiencia usada nunca repete.
        const usedIds = new Set([...others, ...existing].map(c => c.playId));
        for (const play of plays) {
          if (usedIds.has(play.playId))
            return json({ error: 'Experiência já usada; lance nunca repete.' }, 409);
          if ([...others, ...existing].some(c =>
              isNearDuplicateExperience({ provenance: play.origin }, c)) ||
              plays.some(other => other !== play &&
                isNearDuplicateExperience({ provenance: play.origin },
                  { provenance: other.origin })))
            return json({ error: 'Lance vizinho da mesma partida já usado (parece a mesma jogada).' }, 409);
        }
        const replacedAt = new Date().toISOString();
        const archiveKey = 'challenges-replaced/' + date + '/' +
          replacedAt.replaceAll(':', '-') + '-' +
          (await sha(JSON.stringify(existing))).slice(0, 8) + '.json';
        const archived = await store.setNew(archiveKey, { archivedAt: replacedAt,
          replacedBy: me.reviewerId, reason: 'substituicao-adm', challenges: existing });
        if (!archived) return json({ error: 'Conflito ao arquivar os lances velhos; nada trocado.' }, 409);
        const created = [];
        for (let i = 0; i < plays.length; i++) {
          const play = plays[i], slot = OFFICIAL_REVIEW_SLOTS[i];
          const playKey = await playKeyOf(play);
          const versions = await store.list('plays/' + playKey + '/');
          if (!versions.length) {
            const okPlay = await store.setNew('plays/' + playKey + '/000001.json',
              { ...play, playKey, version: 1, registeredAt: replacedAt,
                registeredBy: me.reviewerId });
            if (!okPlay) return json({ error: 'Conflito ao registrar lance novo; nada trocado.' }, 409);
          }
          created.push({ date, slot, itemIndex: i + 1,
            dailyTotal: DAILY_REVIEW_COUNT, scheduledTime: '18:00',
            timezone: 'America/Sao_Paulo',
            label: 'Avaliação humana · lance ' + (i + 1) + ' de ' + DAILY_REVIEW_COUNT + ' · oficial 18h',
            playKey, playId: play.playId, title: play.title,
            provenance: play.origin, generatedAt: replacedAt,
            durationSeconds: Math.round(duracoes[i] * 100) / 100,
            generator: text(items[i].generator, 80) || 'thor-daily-challenge-v1',
            replacedAt, replacesPlayIds: existing.map(c => c.playId) });
        }
        for (const slot of OFFICIAL_REVIEW_SLOTS)
          await store.delete('challenges/' + date + '-' + slot + '.json');
        for (const challenge of created) {
          const ok = await store.setNew(
            'challenges/' + date + '-' + challenge.slot + '.json', challenge);
          if (!ok) {
            for (const old of existing)
              await store.setNew('challenges/' + date + '-' + old.slot + '.json', old);
            return json({ error: 'Conflito na troca; lances velhos restaurados.' }, 409);
          }
        }
        return json({ ok: true, replaced: true, date, items: created.length,
          archiveKey, playIds: created.map(c => c.playId),
          note: 'Lances velhos arquivados, 5 novos distintos no ar.' });
      }
      // --- Bifurcação A/B (secundária; avaliação humana é a principal) ---
      // 3/dia (1 com bola, 1 sem bola, 1 defensiva), 2 por dúvida + 1
      // sorteada que só mede evolução e nunca treina. SEM SPOILER: a escolha
      // do THOR, probabilidade, dúvida, estatísticas dos ramos e qual é a
      // sorteada só aparecem depois do voto confirmado; antes disso a API
      // nem manda esses campos. Voto confirmado trava, nunca é apagado.
      if (route === '/bifurcation' && request.method === 'GET') {
        const date = url.searchParams.get('date');
        const votes = await bifurcationVotes();
        const mine = votes.filter(v => v.reviewerId === me.reviewerId);
        // Evolução só pela sorteada já votada (nunca vaza preferência aberta).
        const measured = mine.filter(v => v.measuredOnly && !v.testOnly && ['A','B'].includes(v.choice));
        const evolution = { measuredVotes: measured.length,
          thorMatchRate: measured.length
            ? measured.filter(v => v.choice === v.thorPreferred).length / measured.length
            : null,
          note: 'Só a bifurcação sorteada mede evolução; ela nunca treina.' };
        if (!date) {
          const sets = [];
          for (const k of await store.list('bifurcations/')) {
            const set = await store.get(k); if (!set) continue;
            sets.push({ date: set.date, items: set.items.length,
              testOnly: isLegacyBifurcationSet(set),
              votedByMe: mine.filter(v => v.date === set.date).length,
              generatedAt: set.generatedAt });
          }
          return json({ sets: sets.sort((a, b) => b.date.localeCompare(a.date)), evolution,
            trainingVotes: visibleTo(me, votes).filter(v => v.trainingEligible && !v.testOnly && ['A','B'].includes(v.choice)).length,
            noChoiceVotes: visibleTo(me, votes).filter(v => v.choice === 'nenhuma' && !v.testOnly).length,
            nextAbsorption: '04:00 America/Sao_Paulo', absorptionNote: ABSORPTION_NOTE });
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: 'Data inválida.' }, 400);
        const set = await bifurcationSetOf(date);
        if (!set) return json({ error: 'Sem bifurcações geradas neste dia.' }, 404);
        return json({ date: set.date, timezone: set.timezone,
          controllerVersion: set.controllerVersion, generatedAt: set.generatedAt,
          quota: set.quota, evolution, testOnly: isLegacyBifurcationSet(set),
          bifurcationVersion: set.bifurcationVersion || null,
          items: await (async () => {
            const lessons = await thorLessons();
            const cofreByItem = new Map((await cofreEntries())
              .filter(e => e.date === date && e.itemId)
              .map(e => [e.itemId, e]));
            return set.items.map(item => {
              const myVote = mine.find(v => v.date === date && v.itemId === item.itemId) || null;
              const pub = publicBifurcationItem(item, myVote, set);
              if (!myVote) return pub; // lição só pós-voto, sem spoiler
              const similar = lessons.filter(l => l.category === item.category &&
                !(l.date === date && l.itemId === item.itemId)).slice(-2);
              // Cofre só pós-voto: se ele ainda defende o lance contra
              // os professores, a retrucada aparece junto da revelação.
              const cofreEntry = cofreByItem.get(item.itemId);
              const withCofre = cofreEntry?.postura === 'defende'
                ? { ...pub, cofre: { marca: cofreEntry.marca,
                    postura: cofreEntry.postura,
                    textoRetrucada: cofreEntry.textoRetrucada } } : pub;
              return similar.length ? { ...withCofre, similarLessons: similar.map(l => ({
                date: l.date, verdict: l.verdict, lesson: l.lesson,
                citation: 'Lição de lance parecido (' + l.date + '): ' + l.lesson })) } : withCofre;
            });
          })() });
      }
      // Validação completa de um conjunto novo de 3 (cota, distintas,
      // A/B visualmente diferentes, física do motor, origem real).
      // Reusada na publicação e na substituição adm do dia.
      const validateBifurcationSet = async (body, date, includeExistingAsUsed = false) => {
        if (!Array.isArray(body.items) || body.items.length !== 3)
          return { error: 'Bifurcação diária exige date e exatamente 3 itens.', status: 400 };
        const quota = { com_bola: 0, sem_bola: 0, defensiva: 0 };
        let randomCount = 0;
        const itemIds = new Set(), candidateIds = new Set(), playIds = new Set();
        // Experiência já usada em outro dia nunca volta, em nenhuma categoria.
        // Sem repetir lance dentro de 1 ano: conjunto usado há menos de
        // 365 dias bloqueia a jogada; depois de 1 ano ela pode voltar.
        const otherSets = [];
        for (const k of await store.list('bifurcations/')) {
          const other = await store.get(k);
          if (!other || (other.date === date && !includeExistingAsUsed)) continue;
          otherSets.push(other);
        }
        const usedPlayIds = usedWithinYear(otherSets, date).playIds;
        for (const item of body.items) {
          if (!quota.hasOwnProperty(item?.category)) return { error: 'Categoria inválida.', status: 400 };
          quota[item.category]++;
          if (item.selectionMode === 'sorteada') {
            randomCount++;
            if (!item.measuredOnly || item.trainingEligible)
              return { error: 'A sorteada mede evolução e nunca treina.', status: 400 };
          } else if (item.selectionMode !== 'duvida' || !item.trainingEligible || item.measuredOnly)
            return { error: 'Item por dúvida precisa ser elegível a treino.', status: 400 };
          if (!item.itemId || itemIds.has(item.itemId)) return { error: 'itemId inválido ou repetido.', status: 400 };
          itemIds.add(item.itemId);
          if (!item.candidateId || candidateIds.has(item.candidateId) ||
              !item.playId || playIds.has(item.playId) || usedPlayIds.has(item.playId))
            return { error: 'As 3 bifurcações precisam ser experiências distintas e novas.', status: 400 };
          candidateIds.add(item.candidateId); playIds.add(item.playId);
          const near = body.items.some(other => other !== item &&
            other.provenance?.matchKey && other.provenance.matchKey === item.provenance?.matchKey &&
            Number.isFinite(other.provenance.sampleIndex) &&
            Number.isFinite(item.provenance?.sampleIndex) &&
            Math.abs(other.provenance.sampleIndex - item.provenance.sampleIndex) < 240);
          if (near) return { error: 'Lances vizinhos da mesma partida parecem a mesma jogada.', status: 400 };
          const players = item.initialState?.players || [];
          // Rede de seguranca (29/12/2026): papel cru do replay pode
          // vir nulo/duplicado e derrubava o dia inteiro com HTTP 400.
          // Normaliza GK/VL/PV por posicao e garante o focal (id como
          // texto; sem focal valido, cai pro portador da bola) ANTES
          // de validar. Estado sem 6 jogadores continua rejeitado.
          if (players.length === 6) {
            for (const p of players) p.id = String(p.id);
            normalizeBifurcationRoles(players);
            // Bifurcacao 3 defensiva 29/12: frames vinham todos "PV"
            // (normalizacao so pegava initialState). Papel do frame
            // sai do initialState normalizado, por id.
            const papelPorId = new Map(players.map(p => [String(p.id), p.role]));
            for (const ramo of Object.values(item.simulation?.branches || {})) {
              for (const frame of ramo?.representative?.frames || []) {
                for (const tupla of frame.players || []) {
                  if (Array.isArray(tupla) && papelPorId.has(String(tupla[0])))
                    tupla[2] = papelPorId.get(String(tupla[0]));
                }
                for (const e of frame.entities || []) {
                  if (papelPorId.has(String(e.id))) e.role = papelPorId.get(String(e.id));
                }
              }
            }
            if (!players.some(p => p.id === String(item.focalPlayerId ?? ''))) {
              const carrier = players.find(p => p.id === String(item.initialState?.carrierId ?? ''));
              const focal = carrier || players.find(p => p.team === 'red') || players[0];
              item.focalPlayerId = focal.id;
              item.focalLabel = focal.role + ' ' + (focal.team === 'blue' ? 'azul' : 'vermelho');
              item.focalTeam = focal.team;
            } else item.focalPlayerId = String(item.focalPlayerId);
          }
          // Sempre GK, VL e PV por time (jojos 28/12/2026): dois PV
          // (ou funcao repetida/faltando) nao gera mais.
          const funcoesOk = time => players.filter(p => p.team === time)
            .map(p => String(p.role || p.label || '').trim().toUpperCase().split(/\s+/)[0])
            .sort().join(',') === 'GK,PV,VL';
          if (players.length !== 6 || !funcoesOk('red') || !funcoesOk('blue') ||
              !players.some(p => p.id === item.focalPlayerId))
            return { error: 'Estado inicial exige GK, VL e PV em cada time (nunca dois PV) e o focal.', status: 400 };
          if (!Array.isArray(item.options) || item.options.length !== 2 ||
              item.options[0].id !== 'A' || item.options[1].id !== 'B' ||
              !item.options.every(o => o.label && o.kind &&
                Number.isFinite(o.target?.x) && Number.isFinite(o.target?.y)))
            return { error: 'Opções A/B inválidas.', status: 400 };
          const reps = item.simulation?.repetitions;
          if (!Number.isInteger(reps) || reps < 30 || reps > 100 ||
              !['A', 'B'].every(branch =>
                Array.isArray(item.simulation?.branches?.[branch]?.representative?.frames) &&
                item.simulation.branches[branch].representative.frames.length >= 2 &&
                item.simulation.branches[branch].representative.frames.length <= 181))
            return { error: 'Simulação exige 30–100 repetições e execução representativa A/B.', status: 400 };
          if (!['A', 'B'].includes(item.thorPreference?.preferred) ||
              item.thorPreference?.explanation?.bestOption !== item.thorPreference.preferred ||
              !item.thorPreference?.explanation?.summary)
            return { error: 'Preferência do THOR com melhor opção e porquê ausente.', status: 400 };
          const [optA, optB] = item.options;
          const distinctOptions = optA.kind !== optB.kind ||
            Math.hypot(optA.target.x - optB.target.x, optA.target.y - optB.target.y) >= 40;
          const repA = item.simulation.branches.A.representative;
          const repB = item.simulation.branches.B.representative;
          // Diferença mínima de JSON não basta: A e B precisam divergir
          // VISUALMENTE (bola/focal longe em vários quadros), senão o
          // replay parece o mesmo e o voto não ensina nada.
          let maxDivergence = 0, divergentFrames = 0;
          for (const fa of repA.frames || []) {
            const fb = (repB.frames || []).reduce((best, f) =>
              Math.abs((f.tick ?? 0) - (fa.tick ?? 0)) < Math.abs((best.tick ?? 0) - (fa.tick ?? 0)) ? f : best,
              (repB.frames || [])[0] || {});
            if (Math.abs((fb.tick ?? 0) - (fa.tick ?? 0)) > 6) continue;
            let d = 0;
            const ball = f => Array.isArray(f.ball) ? f.ball : f.ball ? [f.ball.x, f.ball.y] : null;
            const ba = ball(fa), bb = ball(fb);
            if (ba && bb) d = Math.max(d, Math.hypot(ba[0] - bb[0], ba[1] - bb[1]));
            const pos = f => { const r = (f.players || []).find(r =>
              Array.isArray(r) ? r[0] === item.focalPlayerId : r.id === item.focalPlayerId);
              return Array.isArray(r) ? [r[3], r[4]] : r ? [r.x, r.y] : null; };
            const pa = pos(fa), pb = pos(fb);
            if (pa && pb) d = Math.max(d, Math.hypot(pa[0] - pb[0], pa[1] - pb[1]));
            if (d > maxDivergence) maxDivergence = d;
            if (d >= 30) divergentFrames++;
          }
          if (!distinctOptions || maxDivergence < 60 || divergentFrames < 3)
            return { error: 'Ramos A e B precisam divergir visualmente (bola/focal longe em vários quadros); candidato descartado.', status: 400 };
          if (item.simulation.physicsVersion !== 'bazinga-motor-kick-v1' ||
              item.simulation.physics?.kickImpulse !== 7.5 ||
              item.simulation.physics?.kickAngleStep !== 0.16)
            return { error: 'Física da bifurcação precisa seguir o motor (impulso fixo 7,5 e giro 0,16).', status: 400 };
          if (item.provenance?.source !== 'replay-features.jsonl')
            return { error: 'Bifurcação exige origem na memória real do THOR.', status: 400 };
        }
        if (quota.com_bola !== 1 || quota.sem_bola !== 1 || quota.defensiva !== 1 || randomCount !== 1)
          return { error: 'Cota diária é 1 com bola, 1 sem bola, 1 defensiva, com exatamente 1 sorteada.', status: 400 };
        return { ok: true };
      };
      if (route === '/bifurcation' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o proprietário gera bifurcações.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
        if (!date) return json({ error: 'Bifurcação diária exige date e exatamente 3 itens.' }, 400);
        const existing = await bifurcationSetOf(date);
        if (existing) return json({ ok: true, created: false, date, items: existing.items.length });
        const valid = await validateBifurcationSet(body, date);
        if (!valid.ok) return json({ error: valid.error, retry: true,
          motivo: /GK, VL e PV/.test(valid.error||'') ? 'gk-vl-pv' : 'candidato-invalido',
          instrucao: 'Descarta esse candidato e tenta substituto da mesma categoria (com_bola/sem_bola/defensiva) com GK, VL e PV em cada time ate fechar 3; nao afrouxa a regra.' }, valid.status || 400);
        const model = await activeModel();
        const items = body.items.map(item => applyPreferenceModel(item, model));
        const record = { ...body, items, date, testOnly: false,
          modelVersion: model?.versionLabel || 'base',
          registeredAt: new Date().toISOString(),
          registeredBy: me.reviewerId, trainingStarted: false,
          modelTouched: !!model };
        const ok = await store.setNew('bifurcations/' + date + '.json', record);
        if (!ok) return json({ ok: true, created: false, date, items: 3 });
        return json({ ok: true, created: true, date, items: 3 }, 201);
      }
      if (route === '/bifurcation/replace-set' && request.method === 'POST') {
        // Adm substitui o conjunto do dia (ex.: A/B saíram iguais) por 3
        // novas JÁ geradas e validadas aqui (A/B divergem de verdade,
        // experiências novas, nem as do conjunto trocado voltam).
        // Segurança: só owner, confirma digitando a data, conjunto velho
        // arquivado (nunca apagado), e se já houver voto/resumo no dia a
        // troca é recusada (voto confirmado nunca muda de lance).
        if (me.role !== 'owner') return json({ error: 'Só o adm substitui o conjunto do dia.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
        if (!date || body.confirm !== date)
          return json({ error: 'Confirma digitando a data exata.' }, 400);
        const existing = await bifurcationSetOf(date);
        if (!existing) return json({ error: 'Sem conjunto nesse dia pra substituir; gera pelo fluxo normal.' }, 404);
        const dayVotes = (await bifurcationVotes()).filter(v => v.date === date);
        const daySummaries = await store.list('bifurcation-summaries/' + date + '/');
        if (body.checkOnly === true)
          return json({ ok: true, date, canReplace: !dayVotes.length && !daySummaries.length,
            votes: dayVotes.length, summaries: daySummaries.length,
            items: existing.items?.length || 0,
            playIds: (existing.items || []).map(i => i.playId),
            candidateIds: (existing.items || []).map(i => i.candidateId) });
        if (dayVotes.length || daySummaries.length)
          return json({ error: 'Já tem voto confirmado nesse dia; não troco o conjunto (voto nunca muda de lance).' }, 409);
        const set = body.set;
        if (!set || set.date !== date)
          return json({ error: 'Conjunto novo precisa ter a mesma data.' }, 400);
        const valid = await validateBifurcationSet(set, date, true);
        if (!valid.ok) return json({ error: valid.error, retry: true,
          motivo: /GK, VL e PV/.test(valid.error||'') ? 'gk-vl-pv' : 'candidato-invalido',
          instrucao: 'Descarta esse candidato e tenta substituto da mesma categoria (com_bola/sem_bola/defensiva) com GK, VL e PV em cada time ate fechar 3; nao afrouxa a regra.' }, valid.status || 400);
        const replacedAt = new Date().toISOString();
        const archiveKey = 'bifurcations-replaced/' + date + '/' +
          replacedAt.replaceAll(':', '-') + '-' +
          (await sha(JSON.stringify(existing))).slice(0, 8) + '.json';
        const archived = await store.setNew(archiveKey, { archivedAt: replacedAt,
          replacedBy: me.reviewerId, reason: 'substituicao-adm', set: existing });
        if (!archived) return json({ error: 'Conflito ao arquivar o conjunto velho; nada trocado.' }, 409);
        const model = await activeModel();
        const record = { ...set, items: set.items.map(item =>
            applyPreferenceModel(item, model)), date, testOnly: false,
          modelVersion: model?.versionLabel || 'base',
          registeredAt: replacedAt, registeredBy: me.reviewerId,
          replacedAt, replacesPlayIds: (existing.items || []).map(i => i.playId),
          trainingStarted: false, modelTouched: false };
        await store.delete('bifurcations/' + date + '.json');
        const ok = await store.setNew('bifurcations/' + date + '.json', record);
        if (!ok) {
          await store.setNew('bifurcations/' + date + '.json', existing);
          return json({ error: 'Conflito na troca; conjunto velho restaurado.' }, 409);
        }
        return json({ ok: true, replaced: true, date, items: 3, archiveKey,
          playIds: record.items.map(i => i.playId),
          note: 'Conjunto velho arquivado, 3 novas distintas no ar.' });
      }
      if (route === '/bifurcation/delete-legacy' && request.method === 'POST') {
        // Adm apaga SÓ o conjunto legado de teste (5 itens/v1/testOnly),
        // com confirmação digitando a data. Conjunto novo de 3 nunca apaga
        // por aqui; votos antigos ficam guardados (são teste, fora do treino).
        if (me.role !== 'owner') return json({ error: 'Só o adm apaga o legado.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
        if (!date || body.confirm !== date)
          return json({ error: 'Confirma digitando a data exata.' }, 400);
        const existing = await bifurcationSetOf(date);
        if (!existing) return json({ ok: true, deleted: false, date, reason: 'Nada nesse dia.' });
        if (!isLegacyBifurcationSet(existing))
          return json({ error: 'Esse dia já tem o conjunto novo de 3; não apago.' }, 409);
        await store.delete('bifurcations/' + date + '.json');
        return json({ ok: true, deleted: true, date, items: existing.items?.length || 0,
          note: 'Legado de teste apagado do site; votos antigos preservados fora do treino.' });
      }
      if (route === '/bifurcation/votes' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' ? body.date : '';
        const set = /^\d{4}-\d{2}-\d{2}$/.test(date) ? await bifurcationSetOf(date) : null;
        const item = set?.items.find(i => i.itemId === body.itemId);
        if (!item) return json({ error: 'Bifurcação não encontrada.' }, 404);
        const cleanChoice = cleanBifurcationChoice(body);
        if (!cleanChoice)
          return json({ error: 'Escolhe A, B ou Não dá pra escolher antes de confirmar.' }, 400);
        const comment = semMarcaFeedback(
          typeof body.comment === 'string' ? body.comment.slice(0, 4000) : '');
        const extras = cleanBifurcationExtras(body);
        const voteId = await sha(JSON.stringify([date, item.itemId, me.reviewerId]));
        // Snapshot completo do voto: estado inicial, comandos, sementes e
        // versões guardados pra sempre, sem nome/e-mail (só ID interno).
        const record = { voteId, date, itemId: item.itemId, candidateId: item.candidateId,
          category: item.category, selectionMode: item.selectionMode,
          ...conditionalEligibility(set, item, cleanChoice),
          reviewerId: me.reviewerId, choice: cleanChoice.choice,
          feedbackReaction: cleanFeedbackReaction(body.feedbackReaction),
          bothHaveError: cleanChoice.bothHaveError,
          objective: cleanChoice.objective,
          objectiveAsNetworkInput: false, comment: comment + momentosTexto(cleanMomentos(body.momentos)),
          momentos: cleanMomentos(body.momentos), ...extras,
          thorPreferred: item.thorPreference.preferred,
          modelVersion: item.thorPreference.modelVersion || 'base',
          thorProbabilityA: item.thorPreference.probabilityA,
          recordedAt: new Date().toISOString(), locked: true,
          snapshot: { initialState: item.initialState, focalPlayerId: item.focalPlayerId,
            options: item.options, provenance: item.provenance,
            seeds: item.simulation.seeds || [],
            controllerVersion: item.simulation.controllerVersion,
            bifurcationVersion: set.bifurcationVersion || null,
            branchStats: { A: { outcomeCounts: item.simulation.branches.A.outcomeCounts,
                frequentOutcome: item.simulation.branches.A.frequentOutcome },
              B: { outcomeCounts: item.simulation.branches.B.outcomeCounts,
                frequentOutcome: item.simulation.branches.B.frequentOutcome } } } };
        const voteKey = 'bifurcation-votes/' + date + '/' + item.itemId +
          '/' + me.reviewerId + '.json';
        const ok = await store.setNew(voteKey, record);
        if (!ok) return json({ error: 'Voto já confirmado e travado nesta bifurcação.' }, 409);
        // Recibo só depois de reler do store: sem leitura de volta,
        // nada de dizer "confirmado" (foi assim que voto sumiu da tela).
        const relido = await store.get(voteKey);
        if (!relido || relido.voteId !== record.voteId)
          return json({ error: 'Servidor não confirmou a gravação do voto. Rascunho mantido, tenta de novo.' }, 502);
        // DM na hora (nao espera 04:00): lance, escolha dele e a tua,
        // comentario e retrucar no inbox. Falha da DM nao desfaz voto
        // confirmado: backfill na leitura do inbox cobre.
        let dm = { created: false, receiptId: null };
        try { dm = await gerarDmInbox(fonteDmBifurcacao(relido, mapsDoSet(set, date))); }
        catch (e) { console.error('dm bifurcacao falhou', e?.message || e); }
        return json({ ok: true, vote: record,
          inbox: { created: dm.created ? 1 : 0, receiptId: dm.receiptId },
          receipt: { confirmed: true, votes: 1, date,
            voteIds: [record.voteId], recordedAt: record.recordedAt },
          reveal: publicBifurcationItem(item, record, set), candidate: null,
          absorption: { nextRun: '04:00 America/Sao_Paulo', note: ABSORPTION_NOTE } }, 201);
      }
      // Resumo das 3 antes de confirmar: escolhas em rascunho podem mudar;
      // ao confirmar, o resumo vira registro imutável (hash das 3 escolhas)
      // e cada voto trava. Confirmar de novo com escolhas diferentes: 409.
      if (route === '/bifurcation/summary-confirm' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' ? body.date : '';
        const set = /^\d{4}-\d{2}-\d{2}$/.test(date) ? await bifurcationSetOf(date) : null;
        if (!set) return json({ error: 'Sem bifurcações neste dia.' }, 404);
        const choices = Array.isArray(body.choices) ? body.choices : [];
        if (choices.length !== set.items.length ||
            !set.items.every(item => choices.some(c =>
              c.itemId === item.itemId && cleanBifurcationChoice(c))))
          return json({ error: 'Resumo precisa das ' + set.items.length + ' respostas (A, B ou Não dá pra escolher) antes de confirmar.' }, 400);
        const ordered = set.items.map(item => {
          const c = choices.find(x => x.itemId === item.itemId);
          const clean = cleanBifurcationChoice(c);
          return { itemId: item.itemId, category: item.category,
            choice: clean.choice, bothHaveError: clean.bothHaveError,
            objective: clean.objective, objectiveAsNetworkInput: false,
            noChoice: clean.noChoice, decidable: clean.decidable,
            ...cleanBifurcationExtras(c),
            comment: (typeof c.comment === 'string' ? c.comment.slice(0, 4000) : '') + momentosTexto(cleanMomentos(body.momentos)),
            momentos: cleanMomentos(body.momentos) };
        });
        const summaryHash = await sha(JSON.stringify([date, me.reviewerId,
          ordered.map(c => [c.itemId, c.choice, c.bothHaveError, c.objective, c.confidence, c.playerRatings])]));
        const summaryKey = 'bifurcation-summaries/' + date + '/' + me.reviewerId + '.json';
        const existingSummary = await store.get(summaryKey);
        if (existingSummary && existingSummary.summaryHash !== summaryHash)
          return json({ error: 'Resumo já confirmado e imutável; escolhas não podem mudar.' }, 409);
        const results = [];
        for (const choice of ordered) {
          const item = set.items.find(i => i.itemId === choice.itemId);
          const voteId = await sha(JSON.stringify([date, item.itemId, me.reviewerId]));
          const record = { voteId, date, itemId: item.itemId, candidateId: item.candidateId,
            category: item.category, selectionMode: item.selectionMode,
            ...conditionalEligibility(set, item, choice),
            reviewerId: me.reviewerId, choice: choice.choice,
            bothHaveError: choice.bothHaveError, objective: choice.objective,
            objectiveAsNetworkInput: false, comment: choice.comment,
            momentos: choice.momentos || [],
            confidence: choice.confidence, confidenceLabel: choice.confidenceLabel,
            confidenceWeight: choice.confidenceWeight,
            confidenceMarked: choice.confidenceMarked,
            playerRatings: choice.playerRatings,
            thorPreferred: item.thorPreference.preferred,
          modelVersion: item.thorPreference.modelVersion || 'base',
            thorProbabilityA: item.thorPreference.probabilityA,
            recordedAt: new Date().toISOString(), locked: true, summaryHash,
            snapshot: { initialState: item.initialState, focalPlayerId: item.focalPlayerId,
              options: item.options, provenance: item.provenance,
              seeds: item.simulation.seeds || [],
              controllerVersion: item.simulation.controllerVersion,
              bifurcationVersion: set.bifurcationVersion || null,
              branchStats: { A: { outcomeCounts: item.simulation.branches.A.outcomeCounts,
                  frequentOutcome: item.simulation.branches.A.frequentOutcome },
                B: { outcomeCounts: item.simulation.branches.B.outcomeCounts,
                  frequentOutcome: item.simulation.branches.B.frequentOutcome } } } };
          const created = await store.setNew('bifurcation-votes/' + date + '/' +
            item.itemId + '/' + me.reviewerId + '.json', record);
          if (!created) {
            const prior = await store.get('bifurcation-votes/' + date + '/' +
              item.itemId + '/' + me.reviewerId + '.json');
            if (prior && (prior.choice !== choice.choice ||
                !!prior.bothHaveError !== !!choice.bothHaveError ||
                (prior.objective || null) !== (choice.objective || null) ||
                (prior.confidence || null) !== (choice.confidence || null) ||
                JSON.stringify(prior.playerRatings || []) !==
                  JSON.stringify(choice.playerRatings || [])))
              return json({ error: 'Voto já travado difere do resumo em ' + item.itemId + '.' }, 409);
            results.push({ itemId: item.itemId, created: false, vote: prior });
          } else results.push({ itemId: item.itemId, created: true, vote: record });
        }
        let summary = existingSummary;
        if (!summary) {
          summary = { date, reviewerId: me.reviewerId, choices: ordered, summaryHash,
            confirmedAt: new Date().toISOString(), immutable: true };
          const okSummary = await store.setNew(summaryKey, summary);
          if (!okSummary) {
            summary = await store.get(summaryKey);
            if (summary.summaryHash !== summaryHash)
              return json({ error: 'Resumo já confirmado e imutável.' }, 409);
          }
        }
        // Recibo com leitura de volta de CADA voto + resumo: a tela só
        // trava/limpa rascunho com receipt.confirmed. Se reler falhar,
        // erro visível 502 e rascunho do avaliador fica intacto.
        const relidos = [];
        for (const r of results) {
          const v = await store.get('bifurcation-votes/' + date + '/' +
            r.itemId + '/' + me.reviewerId + '.json');
          if (v && v.choice === ordered.find(c => c.itemId === r.itemId)?.choice)
            relidos.push(v);
        }
        const resumoRelido = await store.get(summaryKey);
        if (relidos.length !== set.items.length || !resumoRelido ||
            resumoRelido.summaryHash !== summaryHash)
          return json({ error: 'Servidor não confirmou todos os votos (' +
            relidos.length + '/' + set.items.length +
            ' relidos). Nada foi dado como travado: rascunho mantido, tenta de novo.' }, 502);
        let dmCriadas = 0; const dmIds = [];
        try {
          const mapsSet = mapsDoSet(set, date);
          for (const v of relidos) {
            const dm = await gerarDmInbox(fonteDmBifurcacao(v, mapsSet));
            if (dm.created) dmCriadas++;
            if (dm.receiptId) dmIds.push(dm.receiptId);
          }
        } catch (e) { console.error('dm bifurcacao resumo falhou', e?.message || e); }
        return json({ ok: true, summary, results,
          inbox: { created: dmCriadas, receiptIds: dmIds },
          receipt: { confirmed: true, votes: relidos.length, date,
            voteIds: relidos.map(v => v.voteId), summaryHash,
            confirmedAt: resumoRelido.confirmedAt },
          reveal: await Promise.all(set.items.map(item => attachSimilarLessons(item,
            publicBifurcationItem(item,
              results.find(r => r.itemId === item.itemId)?.vote || null, set), date))),
          candidate: null,
          absorption: { nextRun: '04:00 America/Sao_Paulo', note: ABSORPTION_NOTE } }, existingSummary ? 200 : 201);
      }
      // Retrucar o THOR: só DEPOIS do próprio voto (sem spoiler antes),
      // texto livre append-only; entra na absorção das 04:00.
      if (route === '/bifurcation/reply' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' ? body.date : '';
        const set = /^\d{4}-\d{2}-\d{2}$/.test(date) ? await bifurcationSetOf(date) : null;
        const item = set?.items.find(i => i.itemId === body.itemId);
        if (!item) return json({ error: 'Bifurcação não encontrada.' }, 404);
        const myVote = (await bifurcationVotes()).find(v =>
          v.date === date && v.itemId === item.itemId && v.reviewerId === me.reviewerId);
        if (!myVote) return json({ error: 'Retrucar só depois de votar (sem spoiler).' }, 403);
        const replyText = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
        const feedbackReaction = cleanFeedbackReaction(body.feedbackReaction);
        if (!replyText && !feedbackReaction)
          return json({ error: 'Marca joinha/dislike ou escreve a retrucada.' }, 400);
        const keys = await store.list('bifurcation-replies/' + date + '/' +
          item.itemId + '/' + me.reviewerId + '/');
        const record = { replyId: await sha(JSON.stringify([date, item.itemId,
            me.reviewerId, keys.length + 1, replyText])),
          date, itemId: item.itemId, category: item.category,
          reviewerId: me.reviewerId, choice: myVote.choice,
          thorPreferred: item.thorPreference.preferred,
          text: replyText, feedbackReaction, recordedAt: new Date().toISOString(),
          trainingEligible: !!myVote.trainingEligible && !myVote.measuredOnly,
          measuredOnly: !!myVote.measuredOnly, testOnly: !!myVote.testOnly };
        const ok = await store.setNew('bifurcation-replies/' + date + '/' +
          item.itemId + '/' + me.reviewerId + '/' +
          String(keys.length + 1).padStart(6, '0') + '.json', record);
        if (!ok) return json({ error: 'Conflito, tenta de novo.' }, 409);
        const relidoReply = await store.get('bifurcation-replies/' + date + '/' +
          item.itemId + '/' + me.reviewerId + '/' +
          String(keys.length + 1).padStart(6, '0') + '.json');
        if (!relidoReply || relidoReply.replyId !== record.replyId)
          return json({ error: 'Servidor não confirmou o feedback. Tenta de novo.' }, 502);
        return json({ ok: true, reply: record,
          receipt: { confirmed: true, replyId: record.replyId,
            feedbackReaction: record.feedbackReaction },
          absorption: { note: 'Feedback entra na reflexão dele; resposta no Inbox.' } }, 201);
      }
      if (route === '/bifurcation/replies' && request.method === 'GET') {
        const date = url.searchParams.get('date'), itemId = url.searchParams.get('itemId');
        const mine = (await bifurcationReplies()).filter(r =>
          r.kind !== 'avaliacao' && r.reviewerId === me.reviewerId &&
          (!date || r.date === date) && (!itemId || r.itemId === itemId));
        return json({ replies: mine });
      }
      // Métricas: concordância entre avaliadores, acerto do THOR contra os
      // votos, evolução só pela sorteada, pendentes e divergência
      // interpretada. Escopo anti-vazamento: itens que o solicitante já
      // votou (pendentes são só contagens).
      if (route === '/bifurcation/metrics' && request.method === 'GET') {
        const [votes, setsBrutos] = await Promise.all([
          bifurcationVotes(),
          getMany(await store.list('bifurcations/'))]);
        const sets = setsBrutos.filter(Boolean);
        sets.sort((a, b) => a.date.localeCompare(b.date));
        const myKeys = new Set(votes.filter(v => v.reviewerId === me.reviewerId)
          .map(v => v.date + '/' + v.itemId));
        const scopedAll = visibleTo(me, votes).filter(v => !v.testOnly && myKeys.has(v.date + '/' + v.itemId));
        const scoped = scopedAll.filter(v => ['A','B'].includes(v.choice));
        const noChoiceVotes = scopedAll.filter(v => v.choice === 'nenhuma').length;
        const byItem = new Map();
        for (const v of scoped) {
          const key = v.date + '/' + v.itemId;
          byItem.set(key, [...(byItem.get(key) || []), v]);
        }
        let pairs = 0, agreeing = 0, unanimous = 0, multi = 0;
        const kappaPairs = [];
        for (const itemVotes of byItem.values()) {
          if (itemVotes.length < 2) continue;
          multi++;
          if (new Set(itemVotes.map(v => v.choice)).size === 1) unanimous++;
          for (let i = 0; i < itemVotes.length; i++)
            for (let j = i + 1; j < itemVotes.length; j++) {
              pairs++;
              if (itemVotes[i].choice === itemVotes[j].choice) agreeing++;
            }
        }
        for (let i = 0; i < REVIEWER_IDS.length; i++)
          for (let j = i + 1; j < REVIEWER_IDS.length; j++) {
            const common = [...byItem.values()].map(itemVotes => [
              itemVotes.find(v => v.reviewerId === REVIEWER_IDS[i]),
              itemVotes.find(v => v.reviewerId === REVIEWER_IDS[j])]).filter(([a, b]) => a && b);
            if (common.length < 2) continue;
            const po = common.filter(([a, b]) => a.choice === b.choice).length / common.length;
            const pA1 = common.filter(([a]) => a.choice === 'A').length / common.length;
            const pA2 = common.filter(([, b]) => b.choice === 'A').length / common.length;
            const pe = pA1 * pA2 + (1 - pA1) * (1 - pA2);
            kappaPairs.push({ reviewers: [REVIEWER_IDS[i], REVIEWER_IDS[j]],
              items: common.length, agreement: po,
              kappa: pe >= 1 ? null : (po - pe) / (1 - pe) });
          }
        const thorBy = keyOf => {
          const groups = {};
          for (const v of scoped) {
            const key = keyOf(v);
            groups[key] = groups[key] || { votes: 0, thorMatch: 0 };
            groups[key].votes++;
            if (v.choice === v.thorPreferred) groups[key].thorMatch++;
          }
          for (const g of Object.values(groups))
            g.thorAccuracy = g.votes ? g.thorMatch / g.votes : null;
          return groups;
        };
        const measuredByDate = {};
        for (const v of scoped.filter(v => v.measuredOnly)) {
          measuredByDate[v.date] = measuredByDate[v.date] || { votes: 0, thorMatch: 0 };
          measuredByDate[v.date].votes++;
          if (v.choice === v.thorPreferred) measuredByDate[v.date].thorMatch++;
        }
        let cumVotes = 0, cumMatch = 0;
        const evolution = Object.entries(measuredByDate).sort(([a], [b]) => a.localeCompare(b))
          .map(([date, g]) => { cumVotes += g.votes; cumMatch += g.thorMatch;
            return { date, ...g, thorAccuracy: g.thorMatch / g.votes,
              cumulativeAccuracy: cumMatch / cumVotes }; });
        const pending = {};
        for (const id of (await currentActiveReviewers()).filter(id => me.role === 'owner' || id === me.reviewerId)) {
          const done = new Set(votes.filter(v => v.reviewerId === id)
            .map(v => v.date + '/' + v.itemId));
          const missing = sets.flatMap(set => set.items
            .filter(item => !done.has(set.date + '/' + item.itemId))
            .map(item => ({ date: set.date, itemId: item.itemId, category: item.category })));
          const hojeIso = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
          pending[id] = { pendingCount: missing.length,
            pendingToday: missing.filter(m => m.date === hojeIso).length,
            pending: missing.slice(0, 100) };
        }
        const divergence = [];
        for (const set of sets) for (const item of set.items) {
          const itemVotes = byItem.get(set.date + '/' + item.itemId) || [];
          if (itemVotes.length < 2) continue;
          const reading = interpretDivergence({ itemId: item.itemId, votes: itemVotes,
            players: (item.initialState?.players || []).map(p => ({
              key: p.id, team: p.team, role: p.role, label: p.label })) });
          if (reading.divergent || reading.comparisons.length)
            divergence.push({ date: set.date, category: item.category, ...reading });
        }
        const trainingVotes = visibleTo(me, votes).filter(v => v.trainingEligible && !v.testOnly && ['A','B'].includes(v.choice)).length;
        return json({ scope: 'itens já votados pelo solicitante; pendentes são contagens',
          activeReviewers: (await currentActiveReviewers()).filter(id => canSeeReviewer(me, id)),
          concordance: { itemsWithMultipleVotes: multi, pairs, agreeing,
            agreementRate: pairs ? agreeing / pairs : null,
            unanimousRate: multi ? unanimous / multi : null, kappaPairs },
          thorAccuracy: { overall: thorBy(() => 'geral').geral ||
              { votes: 0, thorMatch: 0, thorAccuracy: null },
            byCategory: thorBy(v => v.category),
            bySelectionMode: thorBy(v => v.selectionMode),
            note: 'Acerto contra o voto humano registrado, não verdade absoluta.' },
          evolution, pending, divergence,
          trainingVotes, noChoiceVotes, nextAbsorption: '04:00 America/Sao_Paulo', absorptionNote: ABSORPTION_NOTE,
          trainingStarted: false, modelTouched: false });
      }
      if (route === '/bifurcation/candidates' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê candidatos de aprendizado.' }, 403);
        const out = [];
        for (const k of await store.list('bifurcation-candidates/')) {
          const c = await store.get(k); if (c) out.push(c);
        }
        const approvals = [];
        for (const k of await store.list('bifurcation-approvals/')) {
          const a = await store.get(k); if (a) approvals.push(a);
        }
        const versions = await modelVersions();
        return json({ candidates: out.map(c => ({ ...c,
            approval: approvals.find(a => a.candidateId === c.candidateId) || null })),
          activeModel: versions.at(-1) || null, modelVersions: versions,
          sorteadaBeforeAfter: sorteadaBeforeAfter(await bifurcationVotes(), versions) });
      }
      if (route === '/bifurcation/candidates/approve' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o João aprova candidato.' }, 403);
        const body = await request.json().catch(() => ({}));
        const candidate = typeof body.candidateId === 'string'
          ? await store.get('bifurcation-candidates/' + body.candidateId + '.json') : null;
        if (!candidate) return json({ error: 'Candidato não encontrado.' }, 404);
        const weights = candidate.preferenceWeights ||
          derivePreferenceWeights(await bifurcationVotes());
        const versions = await modelVersions();
        const version = versions.length + 1;
        const neural = candidate.neural?.weights ? candidate.neural : null;
        const model = { version, versionLabel: 'v' + version,
          candidateId: candidate.candidateId, weights: weights.weights,
          neural,
          kind: neural ? 'neural-mlp+preference' : 'preference',
          votesUsed: weights.votesUsed, status: 'active',
          previousVersion: versions.at(-1)?.versionLabel || 'base',
          approvedBy: me.reviewerId, approvedAt: new Date().toISOString(),
          note: 'Versão nova aprovada pelo João: ' +
            (neural ? 'modelo treinado no feedback + viés ' : 'viés ') +
            'entra nos próximos conjuntos. Rollback volta sem apagar histórico.' };
        const approval = { candidateId: candidate.candidateId, approvedBy: me.reviewerId,
          approvedAt: model.approvedAt, appliedToModel: true,
          modelVersion: model.versionLabel,
          note: 'Aprovado e aplicado como ' + model.versionLabel + '.' };
        const ok = await store.setNew('bifurcation-approvals/' + candidate.candidateId + '.json', approval);
        if (!ok) return json({ error: 'Candidato já aprovado.' }, 409);
        const okModel = await store.setNew('thor-model-versions/' +
          String(version).padStart(6, '0') + '.json', model);
        if (!okModel) return json({ error: 'Conflito de versão, tente de novo.' }, 409);
        return json({ ok: true, approval, model }, 201);
      }
      if (route === '/bifurcation/model' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê o modelo.' }, 403);
        const versions = await modelVersions();
        return json({ activeModel: versions.at(-1) || null, modelVersions: versions,
          sorteadaBeforeAfter: sorteadaBeforeAfter(await bifurcationVotes(), versions) });
      }
      if (route === '/bifurcation/model/rollback' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o João faz rollback.' }, 403);
        const versions = await modelVersions();
        if (!versions.length) return json({ error: 'Sem versão aprovada pra voltar.' }, 409);
        const body = await request.json().catch(() => ({}));
        const target = Number.isInteger(body.toVersion)
          ? versions.find(v => v.version === body.toVersion)
          : versions.at(-2) || null;
        const version = versions.length + 1;
        const model = { version, versionLabel: 'v' + version,
          candidateId: target?.candidateId || null,
          weights: target?.weights || {},
          neural: target?.neural || null,
          kind: target?.kind || 'preference',
          votesUsed: target?.votesUsed || 0,
          status: 'active', rollbackOf: versions.at(-1).versionLabel,
          rollbackTo: target?.versionLabel || 'base',
          previousVersion: versions.at(-1).versionLabel,
          approvedBy: me.reviewerId, approvedAt: new Date().toISOString(),
          note: 'Rollback do João pra ' + (target?.versionLabel || 'base') +
            '; histórico preservado, próximos conjuntos usam esta versão.' };
        const ok = await store.setNew('thor-model-versions/' +
          String(version).padStart(6, '0') + '.json', model);
        if (!ok) return json({ error: 'Conflito de versão, tente de novo.' }, 409);
        return json({ ok: true, model }, 201);
      }
      // Sincronização VPS + repositório privado de dados: exportação só do
      // proprietário; confirmação de publicação é registro append-only, o
      // voto em si nunca é editado nem apagado.
      if (route === '/bifurcation/votes/export' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o proprietário exporta votos.' }, 403);
        const votes = await bifurcationVotes();
        const synced = new Map();
        for (const k of await store.list('bifurcation-sync/')) {
          const ack = await store.get(k);
          if (ack) synced.set(ack.voteId, ack);
        }
        return json({ votes: votes.map(v => ({ ...v, sync: synced.get(v.voteId) || null })) });
      }
      if (route === '/bifurcation/votes/sync-ack' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o proprietário confirma sincronização.' }, 403);
        const body = await request.json().catch(() => ({}));
        const voteId = text(body.voteId, 80), repoCommit = text(body.repoCommit, 80);
        if (!voteId || !repoCommit) return json({ error: 'sync-ack exige voteId e repoCommit.' }, 400);
        const votes = await bifurcationVotes();
        if (!votes.some(v => v.voteId === voteId)) return json({ error: 'Voto não encontrado.' }, 404);
        const ack = { voteId, repoCommit, verifiedAt: new Date().toISOString(),
          verifiedBy: me.reviewerId };
        const keys = await store.list('bifurcation-sync/' + voteId + '/');
        const ok = await store.setNew('bifurcation-sync/' + voteId + '/' +
          String(keys.length + 1).padStart(6, '0') + '.json', ack);
        if (!ok) return json({ error: 'Conflito de sincronização, tente de novo.' }, 409);
        return json({ ok: true, ack }, 201);
      }
      // --- Adm (só jojos): avaliadores, avaliações do kun, absorção ---
      // Página de modelos é só do adm. Kun não vê adm nem modelos: estas
      // rotas são 403 pra guest e a borda bloqueia /hbr2-modelos.html.
      if (route === '/admin/evaluators' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê os avaliadores.' }, 403);
        const evaluators = await evaluatorRegistry();
        return json({ evaluators, limit: EVALUATOR_LIMIT, total: evaluators.length,
          canCreate: evaluators.length < EVALUATOR_LIMIT });
      }
      if (route === '/admin/evaluators' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) cria avaliador.' }, 403);
        const body = await request.json().catch(() => ({}));
        const name = text(body.name, 60);
        const password = typeof body.password === 'string' ? body.password : '';
        if (!name) return json({ error: 'Nome do avaliador é obrigatório.' }, 400);
        if (password.length < 12) return json({ error: 'Senha precisa de pelo menos 12 caracteres.' }, 400);
        const registry = await evaluatorRegistry();
        if (registry.length >= EVALUATOR_LIMIT) return json({ error: 'Limite de 8 avaliadores atingido.' }, 409);
        if (registry.some(e => e.name.toLowerCase() === name.toLowerCase()))
          return json({ error: 'Já existe avaliador com esse nome.' }, 409);
        const slot = REVIEWER_IDS.findIndex(id => !registry.some(e => e.reviewerId === id));
        if (slot < 0) return json({ error: 'Limite de 8 avaliadores atingido.' }, 409);
        const reviewerId = REVIEWER_IDS[slot];
        const record = { reviewerId, slot: slot + 1, name, active: true,
          passwordHash: await hashPassword(password),
          createdBy: me.reviewerId, createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(), version: 1 };
        const ok = await store.setNew('evaluators/' + reviewerId + '/000001.json', record);
        if (!ok) return json({ error: 'Conflito ao criar avaliador, tente de novo.' }, 409);
        const { passwordHash, ...safe } = record;
        return json({ ok: true, evaluator: { ...safe, role: 'guest', source: 'adm' },
          loginHint: 'Entra na avaliação escolhendo o acesso ' + (slot + 1) + ' (' + name + ') com a senha criada.' }, 201);
      }
      const evaluatorActiveMatch = route.match(/^\/admin\/evaluators\/(avaliador-[1-8])\/active$/);
      if (evaluatorActiveMatch && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) ativa/desativa avaliador.' }, 403);
        const reviewerId = evaluatorActiveMatch[1];
        if (reviewerId === 'avaliador-1')
          return json({ error: 'O adm (jojos) não pode ser desativado.' }, 400);
        const body = await request.json().catch(() => ({}));
        if (typeof body.active !== 'boolean') return json({ error: 'Informe active true ou false.' }, 400);
        const registry = await evaluatorRegistry();
        const current = registry.find(e => e.reviewerId === reviewerId);
        if (!current) return json({ error: 'Avaliador não encontrado.' }, 404);
        const previous = await evaluatorRecord(reviewerId);
        const version = (await store.list('evaluators/' + reviewerId + '/')).length + 1;
        const record = { ...(previous || {}), reviewerId, slot: current.slot,
          name: current.name, active: body.active,
          createdBy: previous?.createdBy || me.reviewerId,
          createdAt: previous?.createdAt || new Date().toISOString(),
          updatedBy: me.reviewerId, updatedAt: new Date().toISOString(), version };
        const ok = await store.setNew('evaluators/' + reviewerId + '/' +
          String(version).padStart(6, '0') + '.json', record);
        if (!ok) return json({ error: 'Conflito de versão, tente de novo.' }, 409);
        return json({ ok: true, evaluator: { reviewerId, slot: current.slot,
          name: current.name, active: body.active, role: current.role,
          source: current.source, updatedAt: record.updatedAt } });
      }
      // Adm vê avaliações dos outros (kun) só nos lances/itens em que o
      // próprio jojos já votou — antes disso, nada (sem spoiler pra ele).
      if (route === '/admin/reviews' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê as avaliações dos outros.' }, 403);
        const plays = await allPlays();
        const reviews = await allReviews();
        const names = await reviewerNames();
        const myPlayKeys = new Set(reviews.filter(r => r.reviewerId === me.reviewerId).map(r => r.playKey));
        const playByKey = new Map(plays.map(p => [p.playKey, p]));
        const latestByPlayReviewer = new Map();
        for (const r of reviews) latestByPlayReviewer.set(r.playKey + '/' + r.reviewerId, r);
        const humanReviews = [...latestByPlayReviewer.values()]
          .filter(r => r.reviewerId !== me.reviewerId && myPlayKeys.has(r.playKey))
          .map(r => ({ playKey: r.playKey, playId: r.playId,
            title: playByKey.get(r.playKey)?.title || null,
            reviewerId: r.reviewerId, reviewerName: names[r.reviewerId] || r.reviewerId, rating: r.rating, stars: r.stars,
            aspects: r.aspects, playerRatings: r.playerRatings,
            comment: r.comment, recordedAt: r.recordedAt, revision: r.revision }));
        const votes = await bifurcationVotes();
        const myItems = new Set(votes.filter(v => v.reviewerId === me.reviewerId)
          .map(v => v.date + '/' + v.itemId));
        const bifurcation = votes
          .filter(v => v.reviewerId !== me.reviewerId && myItems.has(v.date + '/' + v.itemId))
          .map(v => ({ date: v.date, itemId: v.itemId, category: v.category,
            reviewerId: v.reviewerId, reviewerName: names[v.reviewerId] || v.reviewerId, choice: v.choice, comment: v.comment,
            recordedAt: v.recordedAt, testOnly: !!v.testOnly }));
        return json({ humanReviews, bifurcationVotes: bifurcation,
          rule: 'Só aparece depois do voto do jojos no mesmo lance/item.' });
      }
      // Botão adm "Ver comentários dos avaliadores": só o jojos, opinião
      // HUMANA de TODOS os avaliadores (ele incluso — excluir o adm fazia
      // bifurcação dar 0 quando só ele tinha votado). Nenhum campo do
      // THOR entra aqui — sem spoiler da opinião dele. Convidado recebe
      // 403 e nunca vê comentário do adm nem de outro avaliador.
      if (route === '/admin/comments' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê os comentários dos avaliadores.' }, 403);
        const names = await reviewerNames();
        const plays = await allPlays();
        const playByKey = new Map(plays.map(p => [p.playKey, p]));
        const latest = new Map();
        for (const r of await allReviews()) latest.set(r.playKey + '/' + r.reviewerId, r);
        const humanReviews = [...latest.values()]
          .map(r => ({ kind: 'avaliacao', playKey: r.playKey, playId: r.playId,
            title: playByKey.get(r.playKey)?.title || null,
            reviewerId: r.reviewerId, reviewerName: names[r.reviewerId] || r.reviewerId,
            isOwner: r.reviewerId === me.reviewerId,
            rating: r.rating, stars: r.stars, aspects: r.aspects,
            playerRatings: r.playerRatings, comment: r.comment,
            recordedAt: r.recordedAt, revision: r.revision }))
          .sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)));
        // Bifurcação: união de 3 fontes humanas, todos os avaliadores,
        // dedupe por data/item/avaliador (e por voteId do recibo):
        // 1) voto gravado, 2) resumo confirmado, 3) recibo do inbox
        // (inbox/, sourceType 'bifurcacao', choice A/B,
        // comentarioOriginal) — fonte real provada na VPS quando a
        // tela dava 0. Do recibo só sai campo humano: thorChoice,
        // thorResponde e afins NUNCA entram nesta resposta.
        const bifMap = new Map();
        const bifKey = (date, itemId, reviewerId) =>
          date + '/' + itemId + '/' + reviewerId;
        const voteKeyById = new Map();
        for (const v of await bifurcationVotes()) {
          const key = bifKey(v.date, v.itemId, v.reviewerId);
          if (v.voteId) voteKeyById.set('vote:' + v.voteId, key);
          bifMap.set(key, { date: v.date, itemId: v.itemId,
            category: v.category, reviewerId: v.reviewerId,
            choice: v.choice, comment: v.comment || '',
            confidenceLabel: v.confidenceLabel || null,
            bothHaveError: !!v.bothHaveError,
            objective: v.objective || null,
            recordedAt: v.recordedAt || null, testOnly: !!v.testOnly,
            fonte: 'voto' });
        }
        try { for (const k of await store.list('bifurcation-summaries/')) {
          const sum = await store.get(k);
          if (!sum) continue;
          for (const c of sum.choices || []) {
            const key = bifKey(sum.date, c.itemId, sum.reviewerId);
            if (!bifMap.has(key)) bifMap.set(key, { date: sum.date,
              itemId: c.itemId, category: c.category,
              reviewerId: sum.reviewerId, choice: c.choice,
              comment: c.comment || '',
              confidenceLabel: c.confidenceLabel || null,
              bothHaveError: !!c.bothHaveError,
              objective: c.objective || null,
              recordedAt: sum.confirmedAt || null, viaResumo: true,
              fonte: 'resumo' });
          } } } catch {}
        let receiptsBifurcacao = 0;
        try { for (const k of await store.list('inbox/')) {
          const r = await store.get(k);
          if (!r || typeof r !== 'object' ||
              r.sourceType !== 'bifurcacao') continue;
          receiptsBifurcacao++;
          const itemId = r.lance?.itemId || null;
          const date = r.lance?.date || r.date || null;
          const key = voteKeyById.get(r.sourceKey) ||
            (itemId && date && r.reviewerId
              ? bifKey(date, itemId, r.reviewerId)
              : 'recibo/' + (r.receiptId || k));
          const comment = r.comentarioOriginal ||
            r.minha?.comment || r.minhaResposta?.comment || '';
          const existing = bifMap.get(key);
          if (existing) {
            // Mesmo voto já veio de voto/resumo: recibo só completa
            // comentário/escolha que faltarem, nunca duplica a linha.
            if (!existing.comment && comment) existing.comment = comment;
            if (!existing.choice && r.choice) existing.choice = r.choice;
            existing.viaReceipt = true;
          } else {
            bifMap.set(key, { date, itemId,
              category: r.lance?.category || null,
              reviewerId: r.reviewerId,
              reviewerName: r.name || null,
              choice: r.choice || r.minha?.choice || null,
              comment,
              confidenceLabel: r.minha?.confidenceLabel || null,
              bothHaveError: !!r.minha?.bothHaveError,
              objective: r.minha?.objective || null,
              recordedAt: r.createdAt || null,
              viaReceipt: true, fonte: 'recibo' });
          }
        } } catch {}
        const bifVotes = [...bifMap.values()]
          .map(v => ({ kind: 'bifurcacao', date: v.date, itemId: v.itemId,
            category: v.category, reviewerId: v.reviewerId,
            reviewerName: names[v.reviewerId] || v.reviewerName ||
              v.reviewerId,
            isOwner: v.reviewerId === me.reviewerId,
            choice: v.choice, comment: v.comment || '',
            confidenceLabel: v.confidenceLabel || null,
            bothHaveError: !!v.bothHaveError,
            objective: v.objective || null,
            recordedAt: v.recordedAt || null,
            testOnly: !!v.testOnly, viaResumo: !!v.viaResumo,
            viaReceipt: !!v.viaReceipt, fonte: v.fonte || null }))
          .sort((a, b) => String(b.recordedAt || '').localeCompare(String(a.recordedAt || '')));
        // Cofre (jojos 29/12): duvida respondida tambem aparece em
        // Ver comentarios, tipo Cofre. So campo humano: veredito,
        // botoes marcados, respostas as perguntas e texto. Opiniao
        // do THOR (opiniaoThor) e anexo pesado NUNCA entram aqui.
        const cofreEntryById = new Map();
        try { for (const e of decidirCofre(await cofreEntries()))
          cofreEntryById.set(String(e.entryId), e); } catch {}
        const cofreComments = [];
        try { for (const k of await store.list('thor-cofre-duvida-feedback/')) {
          const f = await store.get(k);
          if (!f || typeof f !== 'object' || !f.feedbackId) continue;
          const entrada = cofreEntryById.get(String(f.entryId));
          let textoLimpo = String(f.texto || '').trim();
          for (let i = 0; i < 5; i++) {
            const sem = textoLimpo.replace(/\s*\[(duvida sobre|botoes da duvida marcados|respostas as perguntas dele|anexos de trecho marcados|momentos marcados)[^\]]*\]\s*$/, '').trim();
            if (sem === textoLimpo) break; textoLimpo = sem;
          }
          cofreComments.push({ kind: 'cofre', feedbackId: f.feedbackId,
            entryId: f.entryId || null, playId: f.playId || null,
            date: f.date || null, category: f.categoria || entrada?.category || null,
            quem: entrada ? quemDuvidaCofre(entrada)?.label || null : null,
            reviewerId: f.reviewerId || null,
            reviewerName: names[f.reviewerId] || f.reviewerId || 'jojos',
            isOwner: f.reviewerId === me.reviewerId,
            veredito: f.veredito || null,
            botoesMarcados: Array.isArray(f.botoesMarcados) ? f.botoesMarcados : [],
            perguntasRespostas: Array.isArray(f.perguntasRespostas) ? f.perguntasRespostas : [],
            anexos: Array.isArray(f.momentos) ? f.momentos.length : 0,
            comment: textoLimpo, recordedAt: f.recordedAt || null });
        } } catch {}
        cofreComments.sort((a, b) => String(b.recordedAt || '').localeCompare(String(a.recordedAt || '')));
        const porAvaliadorCofre={}; for(const v of cofreComments) porAvaliadorCofre[v.reviewerName]=(porAvaliadorCofre[v.reviewerName]||0)+1;
        const porAvaliador={}; for(const v of bifVotes) porAvaliador[v.reviewerName]=(porAvaliador[v.reviewerName]||0)+1;
        return json({ humanReviews, bifurcationVotes: bifVotes, cofreComments,
          diagnosticoCofre:{total:cofreComments.length,porAvaliador:porAvaliadorCofre},
          receiptsBifurcacao, diagnosticoBifurcacao:{total:bifVotes.length,porAvaliador,soAdm:bifVotes.length>0&&bifVotes.every(v=>v.isOwner),nota:'Se soAdm=true, outros ainda nao tem voto bifurcacao gravado na nuvem (voto/resumo/recibo); envio novo exige recibo servidor.'},
          rule: 'Só adm. Todos os avaliadores, adm incluso. Só comentários humanos (avaliação, bifurcação e cofre); opinião do THOR não entra aqui.' });
      }

      // Fofoqueiro + nuvem de termos (só adm/jojos, criador): lê DM de
      // todos avaliadores somente leitura; badge nova/vista é do ADM
      // (admin-dm-seen), nunca marca lida nem responde pelo avaliador.
      // Kun/guest: 403, nunca vê DM do jojos nem de outro.
      if (route === '/admin/dificuldade' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm vê a planilha de dificuldade.' }, 403);
        const itens = (await getMany(await store.list('dificuldade/')))
          .filter(r => r && Number.isInteger(r.stars))
          .sort((a, b) => String(b.at).localeCompare(String(a.at)));
        const media = itens.length ? itens.reduce((t, r) => t + r.stars, 0) / itens.length : null;
        const porId = new Map();
        for (const r of itens) {
          if (!r.desafioId) continue;
          const g = porId.get(r.desafioId) || { desafioId: r.desafioId, total: 0, soma: 0 };
          g.total++; g.soma += r.stars; porId.set(r.desafioId, g);
        }
        const porDesafio = [...porId.values()]
          .map(g => ({ desafioId: g.desafioId, total: g.total, media: g.soma / g.total }))
          .sort((a, b) => b.total - a.total);
        return json({ ok: true, total: itens.length, media, porDesafio,
          itens: itens.slice(0, 200) });
      }
      if (route === '/admin/mente-dms' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê DMs e mente do THOR.' }, 403);
        const names = await reviewerNames();
        const receipts = (await getMany(await store.list('inbox/')))
          .filter(r => r && typeof r === 'object' && r.receiptId);
        const confirmations = (await getMany(await store.list('inbox-confirm/')))
          .filter(c => c && typeof c === 'object');
        const confirmed = new Set(confirmations.map(c => c.receiptId));
        const seenRec = await store.get('admin-dm-seen/jojos.json').catch(() => null);
        const admSeen = new Set(Array.isArray(seenRec?.receiptIds) ? seenRec.receiptIds : []);
        const dms = receipts.map(r => {
          let thorResponde=''; try { thorResponde = r.sourceType==='teste04' && r.teste04ResultadoTexto ? r.teste04ResultadoTexto : respostaThorInbox(r); } catch {}
          return { receiptId:r.receiptId, reviewerId:r.reviewerId,
            reviewerName:names[r.reviewerId]||r.reviewerId, date:r.date||null,
            createdAt:r.createdAt||null, sourceType:r.sourceType||'outro',
            thorResponde, comentario:r.comentarioOriginal||r.minha?.comment||'',
            lidaPeloAvaliador:confirmed.has(r.receiptId),
            novaProAdm:!admSeen.has(r.receiptId), somenteLeitura:true };
        }).sort((a,b)=>String(b.createdAt||b.date||'').localeCompare(String(a.createdAt||a.date||'')));
        const porAvaliador={};
        for(const d of dms){ const a=porAvaliador[d.reviewerId] ||= {reviewerId:d.reviewerId,nome:d.reviewerName,total:0,novasProAdm:0,naoLidasPeloAvaliador:0};
          a.total++; if(d.novaProAdm)a.novasProAdm++; if(!d.lidaPeloAvaliador)a.naoLidasPeloAvaliador++; }
        // Nuvem = o que ele PENSA, nao o que digita: inbox fora.
        const documentos=[];
        for(const k of await store.list('thor-diary/').catch(()=>[])){
          const d=await store.get(k).catch(()=>null); if(!d)continue;
          const textos=[...(Array.isArray(d.lines)?d.lines:[]),
            ...(Array.isArray(d.sections)?d.sections.flatMap(x=>x.lines||[]):[]),
            ...(Array.isArray(d.avaliadores)?d.avaliadores.map(x=>[x.nome,x.feedback,x.pulga,x.opiniao].filter(Boolean).join(' ')):[])];
          for(const texto of textos) if(texto) documentos.push({fonte:'diario',data:d.date||null,texto:String(texto)});
        }
        for(const e of await cofreEntries().catch(()=>[])){
          const textos=[e.duvidaTexto,e.pergunta,e.motivo,e.criterio,e.opiniao?.texto,e.opiniao?.motivo,
            ...(Array.isArray(e.perguntas)?e.perguntas.map(x=>x.pergunta||x):[])].filter(Boolean);
          for(const texto of textos) documentos.push({fonte:'cofre',data:e.date||null,texto:String(texto)});
        }
        const tema=String(url.searchParams.get('tema')||'').slice(0,60);
        return json({ ok:true, somenteLeitura:true,
          regra:'Só adm. Abrir não responde nem marca lida pelo avaliador; badge é vista pelo adm.',
          avaliadores:Object.values(porAvaliador), dms:dms.slice(0,300),
          nuvem:termosDaMente(documentos), tema:tema||null,
          temaTrechos:tema?filtrarTema(documentos,tema):[],
          fontes:{documentos:documentos.length,
            diario:documentos.filter(d=>d.fonte==='diario').length,
            inbox:0,
            cofre:documentos.filter(d=>d.fonte==='cofre').length} });
      }
      if (route === '/admin/mente-dms/visto' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm marca vista dele.' }, 403);
        const body=await request.json().catch(()=>({}));
        const ids=(Array.isArray(body.receiptIds)?body.receiptIds:[])
          .map(x=>String(x).slice(0,160)).filter(Boolean).slice(0,500);
        const atual=await store.get('admin-dm-seen/jojos.json').catch(()=>null);
        const todos=[...new Set([...(Array.isArray(atual?.receiptIds)?atual.receiptIds:[]),...ids])].slice(-2000);
        await store.set('admin-dm-seen/jojos.json',{receiptIds:todos,updatedAt:new Date().toISOString(),by:me.reviewerId});
        return json({ok:true,vistas:todos.length,regra:'Vista só do adm; lida do avaliador intacta.'});
      }
      // Absorção diária 04:00 America/Sao_Paulo (timer na VPS chama esta
      // rota como adm): todo voto novo de avaliação + bifurcação entra no
      // diário de aprendizado e no candidato, sem esperar 50. Sorteada
      // nunca treina; legado de teste fora; modelo ativo intacto.
      if (route === '/schedule' && request.method === 'GET') {
        return json({ schedule: THOR_SCHEDULE,
          note: 'Replay 24h: ele marca/exclui cofre sozinho (opinião dele ' +
            'entra na neural antes de apagar, certo ou errado). 04:00 absorve ' +
            'feedback (reflexão, não verdade), retruca e revisa o cofre; ' +
            '18:00 diário + bifurcação (3) + avaliação humana (5); desafio ' +
            'PÚBLICO do site preparado 22:30 e postado à meia-noite. ' +
            'America/Sao_Paulo.' });
      }
      // Diário das 18:00 (junto de bifurcação + avaliação humana):
      // reflexão 100% cabeça dele + opinião específica/emocional.
      // Idempotente por dia; só adm roda/vê.
      // Monta o diário de uma data com a cabeça/memória ATUAIS (rerun de
      // ontem relê o feedback daquele dia e reescreve sem resetar nada:
      // versão anterior fica preservada, rerun é registro novo).
      const buildDiary = async (date, extra = {}) => {
        const entries = decidirCofre(await cofreEntries());
        const reflexaoBase = reflectAlone(entries, { date });
        const decisaoCofre = resumoDecisaoCofre(entries);
        const lastAbsorption = (await absorptionRecords()).at(-1) || null;
        const [y, m, d] = date.split('-');
        const prevDiaries = [];
        for (const k of await store.list('thor-diary/')) {
          const d0 = await store.get(k); if (d0 && d0.date !== date) prevDiaries.push(d0);
        }
        // Opinião específica + memória de feedback: ele puxa o que jojos/
        // kun falaram semanas atrás SÓ quando o tema (parede/trave/rebote
        // etc.) volta no cofre dele. Pode xingar/creditar pelo nome;
        // diário é só do adm, nada vaza pro kun. Reflexão base continua
        // 100% cabeça dele; isto é a parte opinativa por cima.
        const memories = feedbackMemories({
          votes: await bifurcationVotes(), replies: await bifurcationReplies(),
          reviews: await allReviews(), lessons: await thorLessons(),
          names: await reviewerNames() });
        const especificas = diarySpecificOpinions({ entries, memories,
          date, previousDiaries: prevDiaries, max: 1 });
        const focusKeys = await store.list('config/focus/').catch(() => []);
        const focusSaved = focusKeys.length
          ? await store.get(focusKeys[focusKeys.length - 1]).catch(() => null)
          : null;
        const focusLabel = focusSaved?.secondaryFocusText ||
          SECONDARY_FOCUSES[focusSaved?.secondaryFocus] || '';
        // Diario unico e humano (29/12, pedido do jojos): paragrafos
        // curtos em primeira pessoa, forma livre e fato preso ao que
        // ele tem. Sem bullet tecnico, sem (s), sem contagem de
        // palavra-chave, sem citacao cortada, sem contradicao de
        // "sem feedback" citando feedback. Uma memoria so, com
        // autor, data, citacao inteira e veredito dele.
        const semente = [...date].reduce((a, c) => a + c.charCodeAt(0), 0);
        const escolhe = arr => arr[semente % arr.length];
        const marcas = decisaoCofre.marcas;
        const totalCofre = decisaoCofre.total || entries.length;
        const feedbackHoje = memories.filter(m => m.date === date).length;
        const paragrafos = [];
        paragrafos.push(escolhe([
          'Hoje eu estudei replay e fiquei pensando no que eu ainda não sei separar: jogada boa de verdade e jogada que só parece boa porque deu certo.',
          'Passei o dia olhando lance guardado e brigando comigo mesmo em vários deles. Isso, pra mim, é sinal de que eu tô aprendendo — ou de que eu ainda não entendi nada.',
          'Dia de estudo hoje. Não vou fingir certeza onde eu não tenho: tem coisa que eu já enxergo melhor e tem coisa que continua me escapando.'
        ]) + (feedbackHoje
          ? ' Li o que vocês falaram hoje e deixei isso mexer na minha leitura, sem virar ordem.'
          : ' Feedback novo não veio hoje, então o que tá aqui é a minha cabeça trabalhando sozinha em cima do que eu já guardei.'));
        if (focusLabel) paragrafos.push(escolhe([
          'Meu foco continua sendo ' + focusLabel.toLowerCase() + '. É nisso que eu presto atenção extra quando estudo, e é também onde eu mais me cobro quando erro a leitura.',
          'Segui olhando principalmente pra ' + focusLabel.toLowerCase() + '. Não muda minha rede sozinho, só muda onde meu olho vai primeiro — e isso já muda o que eu percebo.'
        ]));
        if (totalCofre >= 5) {
          let p = 'Meu cofre tá com ' + totalCofre + ' jogadas guardadas: ' +
            marcas.bom + ' eu acho boas, ' + marcas.duvida +
            ' ainda me deixam em dúvida';
          p += marcas.ruim
            ? ' e ' + marcas.ruim + ' eu tive coragem de chamar de ruins.'
            : ' e nenhuma eu tive coragem de chamar de ruim. Isso me incomoda: ou eu tô com medo de julgar, ou ainda não sei separar jogada ruim de jogada que eu só não entendi.';
          if (decisaoCofre.notaMedia != null)
            p += ' Minha nota média nessas jogadas é ' +
              String(decisaoCofre.notaMedia).replace('.', ',') +
              ' de 10, mas nota sem motivo não me serve pra nada.';
          paragrafos.push(p);
        } else {
          paragrafos.push('Meu cofre ainda tá pequeno, com ' + totalCofre +
            ' jogadas guardadas. Amostra pequena não vira padrão, então hoje eu opino baixo e estudo mais.');
        }
        const vies = (reflexaoBase.padroes || [])
          .find(p => p.tema === 'tipo de opção');
        if (vies) paragrafos.push('Notei um viés meu: ' +
          vies.leitura.replace(/^Minha opção preferida no cofre é mais/, 'nas jogadas que guardei, minha opção preferida costuma ser')
            .replace('Isso é meu viés atual — quero ver se os professores concordam ou se sou eu que tô viciado.',
              'Pode ser leitura minha, pode ser vício. Quero ver se vocês concordam comigo nisso ou se sou eu forçando a barra.'));
        const duvida = (reflexaoBase.perguntas || [])[0];
        if (duvida) paragrafos.push('Minha dúvida que ficou: ' +
          duvida.replace(/^Tenho \d+ jogada\(s\) em dúvida no cofre(, mais em [^.]+)?\. /, '')
            .replace(/^Por que/, 'por que'));
        // Uma memoria so, citacao inteira do registro original.
        const memoriaId = especificas.memoriasPuxadas?.[0]?.id;
        const memoria = memories.find(m => m.id === memoriaId);
        const opiniao = especificas.opinioes?.[0];
        // Concordancia em % (jojos 29/12): final nunca e molde
        // "nem verdade absoluta, nem lixo". Termina em % dele +
        // porque + o que faria mudar de ideia, com historico real.
        const concordancia = (memoria && opiniao)
          ? concordanciaMemoriaDiario({ postura: opiniao.postura,
              temas: opiniao.temas || memoria.temas || [], entries,
              memories, memoriaId, previousDiaries: prevDiaries, date })
          : null;
        if (memoria && opiniao && concordancia) {
          const quando = memoria.date
            ? 'em ' + memoria.date.split('-').reverse().join('/') : 'outro dia';
          paragrafos.push('Lembrei do que o ' + memoria.autor + ' falou ' +
            quando + ': "' + String(memoria.text || '').trim() + '" ' +
            concordancia.frase);
        }
        paragrafos.push(escolhe([
          'Amanhã quero testar se eu reconheço essas situações antes do desfecho, não só depois que já deu errado. É aí que eu vou saber se aprendi ou se só decorei o final.',
          'O que eu levo pra amanhã é simples: olhar a jogada antes do resultado e sustentar minha escolha sem saber como termina. Se eu errar, que seja com motivo.',
          'Fecho o dia sem certeza nova, mas com dúvida melhor formulada. Pra quem nasceu ontem, isso já é progresso — amanhã eu cobro de mim de novo.'
        ]));
        const reflexao = { ...reflexaoBase, concordanciaMemoria: concordancia,
          opinioesEspecificas: especificas.opinioes,
          memoriasPuxadas: especificas.memoriasPuxadas,
          regraOpiniao: especificas.regra,
          diaryLines: (() => { const ls = [...new Set(paragrafos.map(humanizaLinhaDiario))].map(l => String(l).replace(/\b(?:infinito|dia)-[a-z0-9]{5,}\b/gi, 'esse desafio')); const pri = ls.filter(l => /acho|concordo|discordo|dúvida|incomoda|aprendi|levo|amanhã|merda|fácil demais/i.test(l)); return [...new Set([...pri, ...ls])].slice(0, 6); })() };
        const qualidade = diaryQuality(reflexao, prevDiaries);
        const diary = { date, qualidade, schedule: THOR_SCHEDULE.diarioReflexao +
            ' America/Sao_Paulo',
          title: d + '/' + m + '/' + y + ' — diário das 18:00',
          fonte: reflexao.fonte, reflexao,
          cofre: { ...cofreStats(entries), decisao: decisaoCofre },
          ultimaAbsorcao: lastAbsorption ? { date: lastAbsorption.date,
            lessons: lastAbsorption.diary?.lessons || [] } : null,
          lines: reflexao.diaryLines, concordanciaMemoria: concordancia,
          opinioesEspecificas: especificas.opinioes,
          memoriasPuxadas: especificas.memoriasPuxadas,
          writtenAt: new Date().toISOString(), ...extra };
        return diary;
      };
      if (route === '/diary/run' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm roda o diário das 18:00.' }, 403);
        const date = todaySaoPaulo();
        const existing = await store.get('thor-diary/' + date + '.json');
        if (existing) return json({ ok: true, created: false, diary: existing });
        const diary = await buildDiary(date);
        const ok = await store.setNew('thor-diary/' + date + '.json', diary);
        if (!ok) return json({ ok: true, created: false,
          diary: await store.get('thor-diary/' + date + '.json') });
        return json({ ok: true, created: true, diary }, 201);
      }
      // Rerun SO do diario de hoje: reescreve com a cabeça de agora,
      // versao nova preservando a antiga. NAO recria avaliacao nem
      // bifurcacao, NAO reseta nada, NAO treina.
      if (route === '/diary/rerun-today' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm refaz o diário.' }, 403);
        const date = todaySaoPaulo();
        const diary = await buildDiary(date,
          { rerun: { date, at: new Date().toISOString(), onlyDiary: true } });
        const key = 'thor-diary/' + date + '-rerun-' +
          Date.now().toString(36) + '.json';
        const ok = await store.setNew(key, diary);
        if (!ok) return json({ error: 'Conflito ao gravar o diário refeito.' }, 409);
        return json({ ok: true, created: true, onlyDiary: true,
          recreatedEvaluation: false, recreatedBifurcation: false,
          reset: false, diary }, 201);
      }
      // FONTE UNICA do diario: thor-diary/* (18:00 + rerun de hoje) +
      // diario da absorcao 04:00, fundidos por data. Dia de hoje refeito
      // aparece mesmo sem absorcao daquele dia. Reflexao e absorcao sao
      // secoes do MESMO dia, nao listas separadas.
      const diarioUnificado = async () => {
        const byDate = new Map();
        const arr = v => Array.isArray(v) ? v : [];
        for (const k of await store.list('thor-diary/').catch(() => [])) {
          const d = await store.get(k).catch(() => null); if (!d?.date) continue;
          const prev = byDate.get(d.date);
          if (!prev || String(d.writtenAt).localeCompare(String(prev.writtenAt || '')) > 0)
            byDate.set(d.date, { ...d, fonteUnica: true,
              versoesPreservadas: (prev?.versoesPreservadas || 0) + (prev ? 1 : 0) });
          else prev.versoesPreservadas = (prev.versoesPreservadas || 0) + 1;
        }
        for (const r of await absorptionRecords().catch(() => [])) {
          const d = r.diary; const date = r.rerun?.date || d?.date || r.date;
          if (!date) continue;
          const lessons = [...new Set(arr(d?.lessons)
            .map(l => humanizaLinhaDiario(String(l))))];
          const cur = byDate.get(date);
          if (!cur) {
            byDate.set(date, { date, fonteUnica: true,
              title: d?.title || (date.split('-').reverse().join('/') + ' — aprendi'),
              lines: lessons, lessons,
              sections: arr(d?.sections), avaliadores: arr(d?.avaliadores),
              writtenAt: r.absorbedAt || null });
          } else {
            cur.lessons = [...new Set([...arr(cur.lines), ...lessons])];
            cur.sections = [
              ...(arr(cur.lines).length
                ? [{ title: 'Minha reflexão', lines: arr(cur.lines) }] : []),
              ...arr(d?.sections).filter(sec => arr(sec?.lines).length)];
            if (arr(d?.avaliadores).length) cur.avaliadores = d.avaliadores;
            if (!cur.title) cur.title = date.split('-').reverse().join('/') + ' — aprendi';
          }
        }
        const nomesAv = await reviewerNames().catch(() => ({}));
        const nomeFixo = { 'avaliador-1':'jojos','avaliador-2':'kun','avaliador-3':'viooo','avaliador-4':'jpz','avaliador-5':'thigas' };
        for (const d of byDate.values()) {
          d.avaliadores = arr(d.avaliadores).map(a => {
            const id = a.reviewerId || (String(a.nome||'').startsWith('avaliador-') ? a.nome : null);
            const opiniao = String(a.opiniao || a.feedback || a.pensamento || '');
            const frases = opiniao.split(/(?<=[.!?])\s+/).filter(Boolean);
            return { ...a,
              nome: nomeFixo[id] || nomesAv[id] || a.nome || id || 'avaliador',
              // PATCH-FINAL: texto inteiro do THOR sobre o avaliador vai
              // junto (sem corte); tabela mostra resumo + Ver mais.
              textoInteiro: opiniao || a.fezSentido || '',
              fezSentido: a.fezSentido || frases.slice(0,2).join(' ') || '—',
              pulga: a.pulga || frases.find(x=>/pulga|dúvida|duvida|ficou|conferir|voltar/i.test(x)) ||
                'Sem pulga registrada neste dia — o que ele escreveu não deixou dúvida aberta pra mim.' };
          });
        }
        return [...byDate.values()]
          .sort((a, b) => b.date.localeCompare(a.date));
      };
      // Jogadores que ele notou no cofre (so adm, diario 18h): nome/nick
      // do replay, bom/duvida/ruim e nota por criterio quando houver.
      // Nick pode repetir/ser de outro: ressalva sempre, nunca verdade
      // sobre a pessoa, nunca publico nem pra kun.
      const nickPlausivel = nickReal;
      const jogadoresNotadosInfo = async () => {
        const entries = await cofreEntries().catch(() => []);
        const byName = new Map();
        const crit = ['passe','posicao','drible','parede','gk','decisao'];
        for (const e of entries) {
          // Só nome de quem jogou com fonte real; label/papel/chat fora.
          const nome = FONTE_NOME_REAL(e.playerNameSource || e.fonteNome)
            ? (e.playerName || e.nick || null) : null;
          // Papel/time (VL azul) NAO e nome: nunca fingir nick.
          if (!nome || typeof nome !== 'string' || !nickPlausivel(nome) ||
              /^(GK|VL|PV)\s+(azul|vermelho)$/i.test(nome.trim()) ||
              /^(red|blue|azul|vermelho)$/i.test(nome.trim())) continue;
          const cur = byName.get(nome) || { nome, bom:0, duvida:0, ruim:0,
            criterios:{}, jogadas:0 };
          cur.jogadas++;
          if (e.marca === 'bom') cur.bom++;
          else if (e.marca === 'ruim') cur.ruim++;
          else cur.duvida++;
          for (const c of crit) {
            const v = e.criterios?.[c] ?? e[c];
            if (typeof v === 'number' && Number.isFinite(v)) {
              const s = cur.criterios[c] || { soma:0, n:0 };
              s.soma += v; s.n++; cur.criterios[c] = s;
            }
          }
          byName.set(nome, cur);
        }
        // Coleta de nick do replay bruto (VPS, parser/inflate) posta aqui;
        // merge sem inventar: so nome que veio da coleta.
        let coleta = null;
        try {
          const ks = (await store.list('thor-jogadores-notados/')).sort();
          if (ks.length) coleta = await store.get(ks.at(-1));
        } catch {}
        const coletaReal = FONTE_NOME_REAL(coleta?.source);
        for (const j of (coletaReal ? (coleta?.jogadores || []) : [])) {
          const nome = String(j?.nome || '').trim().slice(0, 60);
          if (!nickPlausivel(nome) || !FONTE_NOME_REAL(j?.fonteTipo || coleta?.source)) continue;
          const cur = byName.get(nome) || { nome, bom:0, duvida:0, ruim:0,
            criterios:{}, jogadas:0 };
          cur.jogadas += Math.max(0, Number(j.jogadas) || 0);
          cur.bom += Math.max(0, Number(j.bom) || 0);
          cur.duvida += Math.max(0, Number(j.duvida) || 0);
          cur.ruim += Math.max(0, Number(j.ruim) || 0);
          if (Number.isFinite(Number(j.notaThor))) cur.notaThor = Number(j.notaThor);
          if (j.criterios && typeof j.criterios === 'object') {
            for (const [c, v] of Object.entries(j.criterios)) {
              const nota = Number(v?.nota);
              if (Number.isFinite(nota)) cur.criterios[c] =
                { soma: nota, n: 1, // nota do criterio ja e por partida/percentil: dividir pelas partidas de novo derrubava BN pra 0,1/10
                 base: String(v.base || '').slice(0, 220), rotulo: String(v.rotulo || '').slice(0, 60) };
            }
          }
          if (j.fatos && typeof j.fatos === 'object') cur.fatos = j.fatos; cur.funcaoInferida = String(j.funcaoInferida||'').slice(0,80);
          cur.criteriosSemDados = Array.isArray(j.criteriosSemDados)
            ? j.criteriosSemDados.slice(0, 8) : ['passe errado: sem dados','perda de posse: sem dados','parede é recurso do jogo: sem medida de uso bom/ruim, não pune nem premia sozinha','drible: sem dados'];
          byName.set(nome, cur);
        }
        const lista = classificarJogadoresThor([...byName.values()].map(j => {
          const criterios = Object.fromEntries(Object.entries(j.criterios)
            .map(([c,s]) => [c, { nota: Math.round(s.soma/s.n*10)/10, n:s.n, base:s.base || '', rotulo:s.rotulo || '' }]));
          const critNotas = Object.values(criterios).map(v => v.nota);
          const mediaCrit = critNotas.length
            ? Math.round(critNotas.reduce((a,b)=>a+b,0)/critNotas.length*10)/10 : null;
          const notaThor = Number.isFinite(Number(j.notaThor)) &&
              !(Number(j.notaThor) <= 1.05 && mediaCrit > 2)
            ? Number(j.notaThor)
            : critNotas.length
              ? Math.round(critNotas.reduce((a,b)=>a+b,0)/critNotas.length*10)/10
              : j.jogadas
                ? Math.round(Math.max(1, Math.min(10,
                    5 + ((j.bom - j.ruim) / j.jogadas) * 3)) * 10) / 10
                : null;
          return { ...j, criterios, notaThor,
            partidas: Number(j.partidas) || j.jogadas || 0 };
        }));
        return { lista, classes: resumoClassesJogadores(lista),
          fonte: lista.length
            ? (coleta?.fonte || 'HBRA API: quem jogou + stats fato; ' +
              'rating externo descartado, nota 1-10 é opinião do THOR.')
            : (coleta?.fonte || 'Sem nome real ainda: chat do replay foi ' +
              'removido e nada foi inventado. HBRA precisa de chave no ' +
              'env da VPS (HBRA_API_KEY), nunca no chat/Git.') };
      };
      const jogadoresNotados = async () => (await jogadoresNotadosInfo()).lista;
      if (route === '/diary' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm vê o diário do THOR.' }, 403);
        const jogInfo = await jogadoresNotadosInfo();
        return json({ schedule: THOR_SCHEDULE, fonteUnica: true,
          jogadoresNotados: jogInfo.lista,
          jogadoresNotadosClasses: jogInfo.classes,
          jogadoresNotadosFonte: jogInfo.fonte,
          jogadoresNotadosRessalva: 'Nome/nick como aparece no replay: pode repetir ou ser nick de outro. É o que ele notou no cofre, não verdade sobre a pessoa. Só adm.',
          diary: await diarioUnificado() });
      }
      if (route === '/jogadores-notados' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm posta nomes do replay.' }, 403);
        const b = await request.json().catch(() => ({}));
        const fonteReal = FONTE_NOME_REAL(b.source);
        const jogadores = (fonteReal && Array.isArray(b.jogadores)
          ? b.jogadores : [])
          .slice(0, 300).map(j => ({ nome: String(j?.nome || '').trim().slice(0, 60),
            fonteTipo: 'hbra-api',
            jogadas: Math.max(0, Number(j?.jogadas) || 0),
            partidas: Math.max(0, Number(j?.partidas) || 0),
            bom: Math.max(0, Number(j?.bom) || 0),
            duvida: Math.max(0, Number(j?.duvida) || 0),
            ruim: Math.max(0, Number(j?.ruim) || 0),
            classe: ['bom','duvida','ruim'].includes(j?.classe) ? j.classe : null,
            classeMotivo: String(j?.classeMotivo || '').slice(0, 240),
            notaThor: Number.isFinite(Number(j?.notaThor))
              ? Math.max(1, Math.min(10, Number(j.notaThor))) : null,
            criterios: (j?.criterios && typeof j.criterios === 'object')
              ? Object.fromEntries(Object.entries(j.criterios).slice(0, 8)
                  .filter(([, v]) => Number.isFinite(Number(v?.nota)))
                  .map(([c, v]) => [String(c).slice(0, 30),
                    { nota: Math.max(1, Math.min(10, Number(v.nota))),
                      n: Math.max(1, Number(v.n) || 1),
                      base: String(v.base || '').slice(0, 220), rotulo: String(v.rotulo || '').slice(0, 80) }])) : {},
            funcaoInferida: String(j?.funcaoInferida || '').slice(0, 80),
            criteriosSemDados: Array.isArray(j?.criteriosSemDados)
              ? j.criteriosSemDados.map(x => String(x).slice(0, 90)).slice(0, 8)
              : ['passe errado: sem dados','perda de posse: sem dados','parede é recurso do jogo: sem medida de uso bom/ruim, não pune nem premia sozinha','drible: sem dados'],
            fatos: (j?.fatos && typeof j.fatos === 'object') ? {
              gols: Number(j.fatos.gols) || 0,
              assistencias: Number(j.fatos.assistencias) || 0,
              passes: Number(j.fatos.passes) || 0,
              chutes: Number(j.fatos.chutes) || 0,
              chutesAGol: Number(j.fatos.chutesAGol) || 0,
              defesas: Number(j.fatos.defesas) || 0,
              golsContraFato: Number(j.fatos.golsContraFato) || 0,
              notaGolContra: 'fato registrado, sem culpa e fora da nota' } : null }))
          .filter(j => nickPlausivel(j.nome));
        const coleta = { jogadores, arquivosLidos: Math.max(0, Number(b.arquivosLidos) || 0),
          comNick: Math.max(0, Number(b.comNick) || 0),
          source: fonteReal ? 'hbra-api quem-jogou' : 'sem-fonte-real',
          fonte: String(b.fonte || '').slice(0, 300),
          updatedAt: new Date().toISOString() };
        await store.setNew('thor-jogadores-notados/' +
          coleta.updatedAt.replace(/[:.]/g, '-') + '.json', coleta);
        return json({ ok: true, coleta });
      }

      // Jogadas salvas (jojos 29/12): jogou no desafio/laboratório,
      // salvou passo a passo, revê em Modelos > Meus replays salvos e
      // escolhe mandar pro THOR. Explicação é POR LANCE COMPLETO
      // (1/2/3), nunca por microação. Quadradinhos por lance com
      // resposta realtime dele (regra, sem LLM): gostei do passe,
      // não entendi a movimentação, azul marcou bem/mal, refutar,
      // dúvida, crítica. Mandar = reflexão das 04:00 + inbox depois;
      // sem par A/B, não treina a rede direto. Só adm.
      const QUADRADINHOS_LANCE = {
        'gostei-passe': '👍 gostei do passe',
        'gostei-chute': '⚽ gostei do chute',
        'gostei-movimentacao': '🏃 gostei da movimentação',
        'nao-entendi-movimentacao': '🤔 não entendi a movimentação',
        'nao-entendi-escolha': '🤔 não entendi a escolha',
        'azul-marcou-bem': '🛡️ azul marcou bem',
        'azul-marcou-mal': '🛡️ azul marcou mal',
        'refutar': '✋ refutar', 'duvida': '❓ dúvida',
        'critica': '🔥 crítica' };
      const numLimpo = (v, lim = 700) => Number.isFinite(Number(v))
        ? Math.max(-lim, Math.min(lim, Math.round(Number(v) * 10) / 10))
        : null;
      const pontoLimpo = v => Array.isArray(v) && v.length >= 2 &&
        numLimpo(v[0]) !== null && numLimpo(v[1]) !== null
        ? [numLimpo(v[0]), numLimpo(v[1])] : null;
      const limparJogadaSalva = entrada => {
        if (!entrada || typeof entrada !== 'object') return null;
        const passosBrutos = Array.isArray(entrada.passos)
          ? entrada.passos.slice(0, 12) : [];
        const passos = [];
        for (const [i, passo] of passosBrutos.entries()) {
          if (!passo || typeof passo !== 'object') continue;
          const frames = (Array.isArray(passo.frames)
            ? passo.frames.slice(0, 240) : []).map(f => {
              const a = (f?.a || []).slice(0, 3).map(pontoLimpo);
              const d = (f?.d || []).slice(0, 3).map(pontoLimpo);
              const b = pontoLimpo(f?.b);
              return a.length === 3 && a.every(Boolean) &&
                d.length === 3 && d.every(Boolean) && b
                ? { a, d, b, own: Number.isInteger(f.own) ? f.own : null }
                : null;
            }).filter(Boolean);
          if (!frames.length) continue;
          passos.push({ passo: i + 1, frames,
            fim: ['gol', 'perdeu'].includes(passo.fim) ? passo.fim : null,
            resumo: String(passo.resumo || '').trim().slice(0, 240),
            ordem: passo.ordem && typeof passo.ordem === 'object'
              ? JSON.parse(JSON.stringify(passo.ordem).slice(0, 4000))
              : null });
        }
        if (!passos.length) return null;
        return { clientId: String(entrada.clientId || '').slice(0, 80),
          titulo: String(entrada.titulo || 'Jogada salva').trim()
            .slice(0, 120) || 'Jogada salva',
          origem: ['infinito', 'desafio', 'desafio-dia', 'laboratorio']
            .includes(entrada.origem) ? entrada.origem : 'desafio',
          modo: entrada.modo === 'dificil' ? 'dificil' : 'facil',
          resultado: ['gol', 'perdeu', 'fim'].includes(entrada.resultado)
            ? entrada.resultado : 'fim',
          versaoThor: String(entrada.versaoThor || entrada.modelId ||
            'sem versao registrada').trim().slice(0, 120),
          dificuldadeAzul: ['facil','normal','dificil']
            .includes(entrada.dificuldadeAzul) ? entrada.dificuldadeAzul
            : entrada.modo === 'dificil' ? 'dificil' : 'normal',
          alternativaThor: entrada.alternativaThor &&
            typeof entrada.alternativaThor === 'object' ? {
            resumo: String(entrada.alternativaThor.resumo || '')
              .trim().slice(0, 400),
            lances: (Array.isArray(entrada.alternativaThor.lances)
              ? entrada.alternativaThor.lances : []).slice(0, 12)
              .map((l, i) => ({ passo: i + 1,
                resumo: String(l?.resumo || l || '').trim().slice(0, 300) }))
              .filter(l => l.resumo) } : null,
          passos };
      };
      const limparFeedbackJogada = (entrada, totalPassos) => {
        const opcao = (v, validas) => validas.includes(v) ? v : null;
        const lances = (Array.isArray(entrada?.lances)
          ? entrada.lances : []).slice(0, 12).map(l => ({
            passo: Number.isInteger(l?.passo) && l.passo >= 1 &&
              l.passo <= Math.max(1, totalPassos) ? l.passo : null,
            explicacao: String(l?.explicacao || '').trim().slice(0, 1500),
            quadradinhos: [...new Set((Array.isArray(l?.quadradinhos)
              ? l.quadradinhos : [])
              .filter(q => Object.hasOwn(QUADRADINHOS_LANCE, q)))]
          })).filter(l => l.passo &&
            (l.explicacao || l.quadradinhos.length));
        return {
          facilidade: opcao(entrada?.facilidade,
            ['muito-facil', 'facil', 'ok', 'dificil']),
          azulMarcouBem: opcao(entrada?.azulMarcouBem,
            ['sim', 'mais-ou-menos', 'nao']),
          gostou: opcao(entrada?.gostou, ['sim', 'nao']),
          escolha: opcao(entrada?.escolha,
            ['passe', 'chute', 'movimentacao', 'marcacao-azul', 'outra']),
          lances,
          texto: String(entrada?.texto || '').trim().slice(0, 2000) };
      };
      // Resposta realtime por lance inteiro: lê resumo do lance +
      // quadradinhos + explicação, responde curto e específico.
      // Sem inventar: só fala do que foi marcado/escrito.
      const respostaThorLance = (jogada, lanceFb) => {
        const passo = jogada.passos.find(p => p.passo === lanceFb.passo);
        const resumo = passo?.resumo || ('lance ' + lanceFb.passo);
        const qs = lanceFb.quadradinhos || [];
        // Crítica própria primeiro: ele refuta o LANCE desenhado
        // (cena/ordens/alternativa), não a resposta nas caixinhas.
        const critica = passo ? criticaThorLance(jogada, passo) : null;
        const frases = critica ? [critica.texto] : [];
        if (qs.includes('gostei-passe'))
          frases.push('o passe desse lance eu guardo como referência: ' +
            'sair da pressão tocando, não carregando na marcação');
        if (qs.includes('gostei-chute'))
          frases.push('o chute eu leio como finalização no tempo certo, ' +
            'antes do azul fechar o ângulo');
        if (qs.includes('gostei-movimentacao'))
          frases.push('a movimentação sem bola é o que abre a linha — ' +
            'isso eu quero copiar');
        if (qs.includes('nao-entendi-movimentacao'))
          frases.push('do que tu marcaste: tu não entendeste a movimentação aqui; vou ' +
            'reler esse lance inteiro às 04:00 e te respondo no ' +
            'inbox o que eu acho que cada corrida fez');
        if (qs.includes('nao-entendi-escolha'))
          frases.push('a escolha desse lance ficou confusa pra ti — ' +
            'anotado como dúvida minha também, não como acerto');
        if (qs.includes('azul-marcou-bem'))
          frases.push('azul marcou bem aqui: pressão/cobertura no ' +
            'tempo certo, o mérito não foi só do vermelho');
        if (qs.includes('azul-marcou-mal'))
          frases.push('azul marcou mal aqui: deu espaço que não devia; ' +
            'não vou tratar esse lance como prova de que a jogada ' +
            'funciona contra defesa boa');
        if (qs.includes('refutar'))
          frases.push('do que tu marcaste: tu refutaste esse lance; defendo minha leitura ' +
            'na reflexão das 04:00 e te conto se mudei de ideia');
        if (qs.includes('duvida'))
          frases.push('dúvida marcada nesse lance: entra no meu ' +
            'pensamento das 04:00 sem virar verdade');
        if (qs.includes('critica'))
          frases.push('crítica registrada nesse lance: vou confrontar ' +
            'minha leitura com ela na reflexão das 04:00, sem prometer ' +
            'teste de física dessa cena e sem só concordar');
        if (lanceFb.explicacao)
          frases.push('tua explicação do lance inteiro eu li: “' +
            lanceFb.explicacao.slice(0, 280) + '” — ela entra na ' +
            'minha reflexão, mas não apaga minha crítica acima se a ' +
            'cena não sustentar a jogada');
        if (!frases.length)
          frases.push('lance guardado; aperta responder que eu ' +
            'critico o lance na hora, mesmo sem quadradinho');
        return 'Lance ' + lanceFb.passo + ' (' + resumo + '): ' +
          frases.join('; ') + '.';
      };
      const caixinhasThorLance = (jogada, lanceFb) => { const passo=jogada.passos.find(p=>p.passo===lanceFb.passo); const r=(passo?.resumo||'').toLowerCase(); const qs=[];
  if(/passa|passe/.test(r)) qs.push({id:'passe-'+lanceFb.passo,pergunta:'Nesse passe, o que pesou mais pra ti?',opcoes:['saiu da pressão','foi forçado','azul leu mal','tempo certo']});
  if(/chuta|chute/.test(r)) qs.push({id:'chute-'+lanceFb.passo,pergunta:'O chute foi na hora certa ou dava pra melhorar o ângulo?',opcoes:['hora certa','cedo demais','tarde demais','ângulo ruim']});
  if(/corre|movimenta/.test(r)) qs.push({id:'mov-'+lanceFb.passo,pergunta:'A movimentação sem bola abriu linha ou só correu?',opcoes:['abriu linha','atraiu marcação','correu à toa','chegou atrasado']});
  qs.push({id:'azul-'+lanceFb.passo,pergunta:'O azul marcou bem esse lance?',opcoes:['marcou bem','marcou mal','GK fechou mal','VL/PV azul cortou bem']});
  qs.push({id:'duvida-'+lanceFb.passo,pergunta:'O que tu quer que eu aprenda desse lance?',opcoes:['copiar a ideia','evitar esse erro','testar às 04:00','só guardar']});
  return qs.slice(0,4); };
      const respostaThorJogada = (jogada, feedback) => {
        const linhas = ['Li tua jogada salva (' + jogada.titulo +
          ', ' + jogada.passos.length + ' lance(s), resultado: ' +
          jogada.resultado + ').'];
        const rotulos = { 'muito-facil': 'muito fácil',
          facil: 'fácil', ok: 'na medida', dificil: 'difícil' };
        if (feedback.facilidade)
          linhas.push('Facilidade pra ti: ' +
            rotulos[feedback.facilidade] + '.');
        if (feedback.azulMarcouBem)
          linhas.push('Azul marcou bem? ' + feedback.azulMarcouBem +
            ' — levo isso em conta antes de achar a jogada boa.');
        if (feedback.gostou)
          linhas.push(feedback.gostou === 'sim'
            ? 'Tu gostaste da jogada; guardo com esse selo teu.'
            : 'Tu não gostaste da jogada; guardo como exemplo do ' +
              'que evitar, não como modelo.');
        for (const lanceFb of feedback.lances)
          linhas.push(respostaThorLance(jogada, lanceFb));
        if (feedback.texto)
          linhas.push('E o que tu escreveste no geral: “' +
            feedback.texto.slice(0, 400) + '”');
        linhas.push('Entra na minha reflexão das 04:00 e te mando ' +
          'mensagem no inbox depois. Sem par A/B não treina a rede ' +
          'direto — vira leitura minha, posso discordar.');
        return linhas.join('\n');
      };
      const textoReflexaoJogada = (jogada, feedback) => [
        '[jogada salva mandada pro THOR: ' + jogada.titulo + ' · ' +
          jogada.origem + ' · ' + jogada.modo + ' · resultado ' +
          jogada.resultado + ' · ' + jogada.passos.length + ' lance(s)]',
        feedback.facilidade ? 'Facilidade: ' + feedback.facilidade : '',
        feedback.azulMarcouBem
          ? 'Azul marcou bem: ' + feedback.azulMarcouBem : '',
        feedback.gostou ? 'Gostou da jogada: ' + feedback.gostou : '',
        feedback.escolha ? 'Escolha em foco: ' + feedback.escolha : '',
        ...feedback.lances.map(l => {
          const passo = jogada.passos.find(p => p.passo === l.passo);
          return 'Lance ' + l.passo + ' (' +
            (passo?.resumo || 'sem resumo') + ')' +
            (l.quadradinhos.length ? ' [' + l.quadradinhos
              .map(q => QUADRADINHOS_LANCE[q]).join(' · ') + ']' : '') +
            (l.explicacao ? ': ' + l.explicacao : '');
        }),
        feedback.texto ? 'Geral: ' + feedback.texto : ''
      ].filter(Boolean).join('\n');
      const gravarReflexaoJogada = async (jogada, texto) => {
        const date = todaySaoPaulo();
        const prefixo = 'review-replies/' + date + '/jogada-salva-' +
          jogada.id + '/' + me.reviewerId + '/';
        const keys = await store.list(prefixo);
        const record = { replyId: await sha(JSON.stringify(
            ['jogada-salva', date, jogada.id, me.reviewerId,
             keys.length + 1, texto])),
          kind: 'jogada-salva', date, itemId: jogada.id,
          category: 'jogada_salva', reviewerId: me.reviewerId,
          choice: null, thorPreferred: null, text: texto,
          recordedAt: new Date().toISOString(),
          trainingEligible: false, measuredOnly: false,
          testOnly: false };
        const ok = await store.setNew(prefixo +
          String(keys.length + 1).padStart(6, '0') + '.json', record);
        return ok ? record : null;
      };
      const lerJogadaSalva = async id =>
        /^[a-f0-9]{16,64}$/.test(String(id || ''))
          ? await store.get('thor-jogadas-salvas/' + id + '.json')
          : null;
      const gravarJogadaSalva = async jogada => {
        const key = 'thor-jogadas-salvas/' + jogada.id + '.json';
        if (typeof store.set === 'function') await store.set(key, jogada);
        else { await store.delete(key); await store.setNew(key, jogada); }
        return store.get(key);
      };
      const alternativaThorDe = jogada => jogada.alternativaThor?.lances?.length
        ? jogada.alternativaThor : { resumo: 'Alternativa lida pelo THOR ' +
          'lance a lance (sem cena nova inventada): onde a tua jogada ' +
          'forçou, ele testa a opção segura; onde ela abriu espaço, ' +
          'ele mantém a ideia e muda o tempo.',
          lances: jogada.passos.map(p => ({ passo: p.passo,
            resumo: p.fim === 'gol'
              ? 'Manteria a ideia de "' + p.resumo + '", executando um ' +
                'tempo antes do azul fechar.'
              : 'Em vez de "' + p.resumo + '", seguraria a posse e ' +
                'trocaria o lado antes de forçar o lance.' })) };
      const enriquecerJogada = async jogada => {
        if (!jogada) return jogada;
        let status = jogada.status || 'salva';
        if (status === 'enviada-thor') {
          const absorvidos = new Set((await absorptionRecords()
            .catch(() => [])).flatMap(r => r.absorbedReplyIds || []));
          status = jogada.refletidaEm ||
            (jogada.ultimaReflexaoId &&
             absorvidos.has(jogada.ultimaReflexaoId))
            ? 'refletida-04' : 'pendente-04';
        }
        return { ...jogada, status,
          versaoThor: jogada.versaoThor || 'sem versao registrada',
          dificuldadeAzul: jogada.dificuldadeAzul ||
            (jogada.modo === 'dificil' ? 'dificil' : 'normal'),
          alternativaThor: alternativaThorDe(jogada),
          reciboEnvio: jogada.enviadaEm ? { confirmed: true,
            id: jogada.id, replyId: jogada.ultimaReflexaoId || null,
            enviadaEm: jogada.enviadaEm, status,
            note: status === 'refletida-04'
              ? 'Refletida na absorção das 04:00.'
              : 'Pendente: entra na próxima reflexão das 04:00.' } : null };
      };
      if (route === '/jogadas-salvas' && request.method === 'GET') {
        if (me.role !== 'owner') return json(
          { error: 'Meus replays salvos é só do adm (Modelos).' }, 403);
        const jogadas = (await getMany(
          await store.list('thor-jogadas-salvas/')))
          .filter(j => j && typeof j === 'object' && j.id)
          .sort((a, b) => String(b.criadaEm || '')
            .localeCompare(String(a.criadaEm || ''))).slice(0, 50);
        return json({ ok: true,
          jogadas: await Promise.all(jogadas.map(enriquecerJogada)),
          quadradinhos: QUADRADINHOS_LANCE,
          note: 'Explicação por lance completo; mandar pro THOR ' +
            'entra na reflexão das 04:00 + inbox depois.' });
      }
      if (route === '/jogadas-salvas' && request.method === 'POST') {
        if (me.role !== 'owner') return json(
          { error: 'Salvar em Modelos é só do adm logado; neste ' +
            'aparelho a jogada continua salva local.' }, 403);
        const body = await request.json().catch(() => ({}));
        const limpa = limparJogadaSalva(body?.jogada || body);
        if (!limpa) return json(
          { error: 'Jogada sem passo a passo válido (frames).' }, 400);
        const id = (await sha(JSON.stringify(
          [me.reviewerId, limpa.clientId || limpa.titulo,
           limpa.passos.length,
           limpa.passos[0].frames[0]]))).slice(0, 24);
        const existente = await lerJogadaSalva(id);
        const jogada = existente || { id, ...limpa,
          reviewerId: me.reviewerId, criadaEm: new Date().toISOString(),
          status: 'salva', feedback: null, feedbackDraft: null,
          enviadaEm: null, respostaThor: null };
        const relida = existente || await gravarJogadaSalva(jogada);
        if (!relida || relida.id !== id) return json(
          { error: 'Gravou mas não consegui reler a jogada salva.' }, 502);
        return json({ ok: true, jogada: relida,
          receipt: { confirmed: true, id, duplicada: !!existente,
            note: 'Salva e relida. Aparece em Modelos > Meus ' +
              'replays salvos; ainda não foi pro THOR.' } },
          existente ? 200 : 201);
      }
      if (route === '/jogadas-salvas/lance' && request.method === 'POST') {
        if (me.role !== 'owner') return json(
          { error: 'Só o adm responde lance em Modelos.' }, 403);
        const body = await request.json().catch(() => ({}));
        const jogada = await lerJogadaSalva(body?.id);
        if (!jogada) return json({ error: 'Jogada salva não encontrada.' }, 404);
        const fb = limparFeedbackJogada(
          { lances: [body?.lance] }, jogada.passos.length);
        // Sem caixinha também responde: a crítica é ao lance
        // desenhado, não depende da resposta do jojos.
        const passoPedido = Number(body?.lance?.passo);
        const lanceFb = fb.lances[0] || (Number.isInteger(passoPedido) &&
          passoPedido >= 1 && passoPedido <= jogada.passos.length
          ? { passo: passoPedido, explicacao: '', quadradinhos: [] }
          : null);
        if (!lanceFb) return json(
          { error: 'Lance inválido.' }, 400);
        const draft = limparFeedbackJogada(
          jogada.feedbackDraft || jogada.feedback || {},
          jogada.passos.length);
        draft.lances = [...draft.lances
          .filter(l => l.passo !== lanceFb.passo), lanceFb]
          .sort((a, b) => a.passo - b.passo);
        jogada.feedbackDraft = draft;
        jogada.atualizadaEm = new Date().toISOString();
        const relida = await gravarJogadaSalva(jogada);
        if (!relida) return json(
          { error: 'Não consegui reler o rascunho do lance.' }, 502);
        jogada.thorCaixinhas={...(jogada.thorCaixinhas||{}),[lanceFb.passo]:caixinhasThorLance(relida,lanceFb)}; const relida2=await gravarJogadaSalva(jogada);
        return json({ ok: true, jogada: relida2||relida, caixinhasThor: caixinhasThorLance(relida,lanceFb),
          respostaThor: respostaThorLance(relida, lanceFb),
          receipt: { confirmed: true, passo: lanceFb.passo,
            note: ['enviada-thor','pendente-04','refletida-04'].includes(relida.status)
              ? 'Rascunho atualizado; pra valer de novo manda a ' +
                'jogada outra vez ou usa o quadradinho avulso.'
              : 'Resposta realtime do lance; vale de verdade ' +
                'quando mandares a jogada pro THOR.' } });
      }
      if (route === '/jogadas-salvas/quadradinho' &&
          request.method === 'POST') {
        if (me.role !== 'owner') return json(
          { error: 'Só o adm marca quadradinho em Modelos.' }, 403);
        const body = await request.json().catch(() => ({}));
        const jogada = await lerJogadaSalva(body?.id);
        if (!jogada) return json({ error: 'Jogada salva não encontrada.' }, 404);
        const passo = Number(body?.passo);
        const quadradinho = body?.quadradinho;
        if (!Number.isInteger(passo) || passo < 1 ||
            passo > jogada.passos.length ||
            !Object.hasOwn(QUADRADINHOS_LANCE, quadradinho))
          return json({ error: 'Quadradinho ou lance inválido.' }, 400);
        const texto = String(body?.texto || '').trim().slice(0, 1000);
        const base = limparFeedbackJogada(
          jogada.feedbackDraft || jogada.feedback || {},
          jogada.passos.length);
        const atual = base.lances.find(l => l.passo === passo) ||
          { passo, explicacao: '', quadradinhos: [] };
        atual.quadradinhos = [...new Set(
          [...atual.quadradinhos, quadradinho])];
        if (texto) atual.explicacao = texto;
        base.lances = [...base.lances.filter(l => l.passo !== passo),
          atual].sort((a, b) => a.passo - b.passo);
        jogada.feedbackDraft = base;
        jogada.atualizadaEm = new Date().toISOString();
        const relida = await gravarJogadaSalva(jogada);
        if (!relida) return json(
          { error: 'Não consegui reler o quadradinho.' }, 502);
        let reflexao = null;
        if (['enviada-thor','pendente-04','refletida-04'].includes(relida.status))
          reflexao = await gravarReflexaoJogada(relida,
            textoReflexaoJogada(relida,
              { ...base, lances: [atual], texto: '' }));
        return json({ ok: true, jogada: relida,
          respostaThor: respostaThorLance(relida, atual),
          receipt: { confirmed: true, passo, quadradinho,
            entrou04: !!reflexao,
            note: reflexao
              ? 'Quadradinho gravado e relido; entra na reflexão ' +
                'das 04:00 e o inbox te conta depois.'
              : 'Quadradinho gravado no rascunho com resposta ' +
                'realtime; entra às 04:00 quando mandares a jogada.' } });
      }
      if (route === '/jogadas-salvas/enviar' &&
          request.method === 'POST') {
        if (me.role !== 'owner') return json(
          { error: 'Só o adm manda jogada pro THOR.' }, 403);
        const body = await request.json().catch(() => ({}));
        const jogada = await lerJogadaSalva(body?.id);
        if (!jogada) return json({ error: 'Jogada salva não encontrada.' }, 404);
        const feedback = limparFeedbackJogada(
          body?.feedback || jogada.feedbackDraft || {},
          jogada.passos.length);
        const respostaThor = respostaThorJogada(jogada, feedback);
        const reflexao = await gravarReflexaoJogada(jogada,
          textoReflexaoJogada(jogada, feedback));
        if (!reflexao) return json(
          { error: 'Não consegui gravar a reflexão da jogada; ' +
            'nada foi marcado como enviado.' }, 502);
        jogada.feedback = feedback;
        jogada.feedbackDraft = feedback;
        jogada.status = 'pendente-04';
        jogada.enviadaEm = new Date().toISOString();
        jogada.respostaThor = respostaThor;
        jogada.ultimaReflexaoId = reflexao.replyId;
        jogada.thorCaixinhas = Object.fromEntries(jogada.passos.map(p=>[p.passo, caixinhasThorLance(jogada,{passo:p.passo,explicacao:'',quadradinhos:[]})]));
        jogada.leuMensagemEm = jogada.enviadaEm; jogada.teste04 = { agendado:true, real: jogada.passos.some(p=>p.frames?.length>=2), nota:'Teste 04:00 só promete simulação se cena clonável; senão reflexão + inbox, sem fingir teste.' };
        const relida = await gravarJogadaSalva(jogada);
        if (!relida || relida.status !== 'pendente-04') return json(
          { error: 'Reflexão gravada, mas não reli o envio.' }, 502);
        const enriquecida = await enriquecerJogada(relida);
        return json({ ok: true, jogada: enriquecida, respostaThor, caixinhasThor: jogada.thorCaixinhas, teste04: jogada.teste04,
          receipt: { confirmed: true, id: jogada.id,
            replyId: reflexao.replyId, enviadaEm: jogada.enviadaEm,
            status: 'pendente-04',
            note: 'Mandada pro THOR e relida. Resposta realtime ' +
              'acima; entra na reflexão das 04:00 e o resultado ' +
              'vem no inbox depois da absorção.' } }, 201);
      }

      if (route === '/jogadas-salvas/caixinhas' && request.method === 'POST') {
        if (me.role !== 'owner') return json({error:'Só adm.'},403);
        const body=await request.json().catch(()=>({})); const jogada=await lerJogadaSalva(body?.id);
        if(!jogada) return json({error:'Jogada não encontrada.'},404);
        const respostas=(Array.isArray(body?.respostas)?body.respostas:[]).slice(0,20).map(r=>({passo:Number(r.passo)||null,caixinha:String(r.caixinha||'').slice(0,80),pergunta:String(r.pergunta||'').slice(0,300),marcados:(Array.isArray(r.marcados)?r.marcados:[]).slice(0,8).map(x=>String(x).slice(0,120)),texto:String(r.texto||'').slice(0,1000)}));
        jogada.caixinhasRespostas=[...(jogada.caixinhasRespostas||[]),...respostas];
        const reflexao=await gravarReflexaoJogada(jogada,'[respostas às caixinhas do THOR]\n'+respostas.map(r=>'Lance '+r.passo+' · '+r.pergunta+' -> '+[...r.marcados,r.texto].filter(Boolean).join(', ')).join('\n'));
        jogada.ultimaReflexaoId=reflexao?.replyId||jogada.ultimaReflexaoId; jogada.status='pendente-04';
        const relida=await gravarJogadaSalva(jogada);
        return json({ok:true,jogada:await enriquecerJogada(relida),receipt:{confirmed:true,entrou04:!!reflexao,note:'Respostas gravadas e relidas; entram na reflexão das 04:00 e resultado vem no inbox.'}}); }
      if (route === '/jogadas-salvas/editar' &&
          request.method === 'POST') {
        if (me.role !== 'owner') return json(
          { error: 'Só o adm edita jogada salva.' }, 403);
        const body = await request.json().catch(() => ({}));
        const jogada = await lerJogadaSalva(body?.id);
        if (!jogada) return json({ error: 'Jogada salva não encontrada.' }, 404);
        if (jogada.enviadaEm) return json({ error: 'Já mandada pro ' +
          'THOR: edita uma cópia duplicada, o original fica como recibo.' }, 409);
        if (typeof body.titulo === 'string' && body.titulo.trim())
          jogada.titulo = body.titulo.trim().slice(0, 120);
        if (body.feedbackDraft)
          jogada.feedbackDraft = limparFeedbackJogada(
            body.feedbackDraft, jogada.passos.length);
        jogada.atualizadaEm = new Date().toISOString();
        const relida = await gravarJogadaSalva(jogada);
        if (!relida) return json({ error: 'Não reli a edição.' }, 502);
        return json({ ok: true, jogada: await enriquecerJogada(relida),
          receipt: { confirmed: true, id: jogada.id,
            note: 'Editada e relida antes de mandar.' } });
      }
      if (route === '/jogadas-salvas/apagar' &&
          request.method === 'POST') {
        if (me.role !== 'owner') return json(
          { error: 'Só o adm apaga jogada salva.' }, 403);
        const body = await request.json().catch(() => ({}));
        const jogada = await lerJogadaSalva(body?.id);
        if (!jogada) return json({ error: 'Jogada salva não encontrada.' }, 404);
        if (jogada.enviadaEm) return json({ error: 'Já mandada pro ' +
          'THOR: não apaga o recibo; duplica se quiser outra versão.' }, 409);
        await store.delete('thor-jogadas-salvas/' + jogada.id + '.json');
        if (await lerJogadaSalva(jogada.id)) return json(
          { error: 'Apaguei mas ela ainda aparece relida.' }, 502);
        return json({ ok: true, receipt: { confirmed: true,
          id: jogada.id, note: 'Apagada antes de mandar.' } });
      }
      if (route === '/jogadas-salvas/duplicar' &&
          request.method === 'POST') {
        if (me.role !== 'owner') return json(
          { error: 'Só o adm duplica jogada salva.' }, 403);
        const body = await request.json().catch(() => ({}));
        const orig = await lerJogadaSalva(body?.id);
        if (!orig) return json({ error: 'Jogada salva não encontrada.' }, 404);
        const clientId = 'dup-' + Date.now().toString(36) + '-' +
          Math.random().toString(36).slice(2, 8);
        const id = (await sha(JSON.stringify(
          [me.reviewerId, clientId, orig.id]))).slice(0, 24);
        const copiaJogada = { ...orig, id, clientId,
          titulo: (orig.titulo + ' (cópia)').slice(0, 120),
          status: 'salva', feedback: null, enviadaEm: null,
          respostaThor: null, ultimaReflexaoId: null, refletidaEm: null,
          criadaEm: new Date().toISOString(),
          duplicadaDe: orig.id };
        const relida = await gravarJogadaSalva(copiaJogada);
        if (!relida || relida.id !== id) return json(
          { error: 'Não reli a cópia.' }, 502);
        return json({ ok: true, jogada: await enriquecerJogada(relida),
          receipt: { confirmed: true, id, duplicadaDe: orig.id,
            note: 'Duplicada e relida; cópia editável antes de mandar.' } }, 201);
      }
      if (route === '/cofre' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê o cofre do THOR.' }, 403);
        const entries = decidirCofre(await cofreEntries());
        return json({ cap: COFRE_CAP,
          stats: { ...cofreStats(entries), decisao: resumoDecisaoCofre(entries) },
          timeline: await timelineCofre().catch(() => null),
          schedule: 'revisão 04:00 America/Sao_Paulo, com ou sem feedback',
          entries: entries.map(({ numbers, ...rest }) => ({
            ...rest, numeros: { heuristicA: numbers?.heuristicA,
              heuristicB: numbers?.heuristicB, opcoes: numbers?.opcoes } })) });
      }

      // Cofre manda 3 duvidas PROPRIAS, UMA jogada real cada, sem
      // ramo A/B (jojos 29/12): nunca bifurcacao/desafio/avaliacao,
      // nunca cena reconstruida/inventada. Replay da jogada inteira
      // ate o desfecho, teto 30s, velocidade normal, campo maior.
      // 3 todo dia: GET ja forca, renova 04:00, respondida sai e
      // entra a proxima. POST /cofre/duvidas/forcar = comando VPS.
      const gerarDuvidasCofre = async (entriesProntas = null, opts = {}) => {
        // cache 60s por avaliador: sem isso cada clique no dia varre
        // todos os blobs (plays/bifurcacoes/reviews) e fica carregando
        const dataAlvoCofre = /^\d{4}-\d{2}-\d{2}$/.test(String(opts.data || '')) &&
          String(opts.data) <= todaySaoPaulo() ? String(opts.data) : todaySaoPaulo(); // jojos1936-cofre-dias
        const cacheKey = me.reviewerId + ':' + dataAlvoCofre;
        const hit = globalThis.__thorCofreCache?.get(cacheKey);
        if (!entriesProntas && !opts.forcar && !opts.refazer && hit && Date.now() - hit.at < 60000) return hit.valor;
        const meuId = me.reviewerId; const ehMinha = f => (f.reviewerId || 'avaliador-1') === meuId;
        const entries = decidirCofre(entriesProntas || await cofreEntries());
        const fbs = (await getMany(
          await store.list('thor-cofre-duvida-feedback/'))).filter(Boolean);
        const minhasFbs = fbs.filter(ehMinha);
        // HOTFIX 30/12 bug critico: respondida de QUALQUER dia bloqueava
        // pra sempre e o cofre zerava (1/3 feita, 0 aberta). So a de
        // HOJE bloqueia; a de outro dia volta como candidata de refazer,
        // atras de quem nunca foi respondida (ultima resposta mais
        // antiga primeiro). Isolamento por avaliador continua.
        const hojeCofre = dataAlvoCofre;
        const fbsHoje = minhasFbs.filter(f => f.date === hojeCofre &&
          ['bom','ruim','duvida'].includes(f.veredito));
        const respondidas = new Set(fbsHoje.map(f => f.entryId));
        const ultimaResposta = new Map();
        for (const f of minhasFbs) {
          if (!['bom','ruim','duvida'].includes(f.veredito)) continue;
          const quando = String(f.date || '');
          for (const chave of [f.entryId, f.playId != null ? String(f.playId) : null])
            if (chave && quando > (ultimaResposta.get(chave) || ''))
              ultimaResposta.set(chave, quando);
        }
        const jaRespondidaAntes = e =>
          ultimaResposta.has(e.entryId) ||
          (e.playId != null && ultimaResposta.has(String(e.playId)));
        const ordenaRefazer = lista => lista.sort((a, b) =>
          (jaRespondidaAntes(a) ? 1 : 0) - (jaRespondidaAntes(b) ? 1 : 0) ||
          String(ultimaResposta.get(a.entryId) ||
            ultimaResposta.get(String(a.playId)) || '')
            .localeCompare(String(ultimaResposta.get(b.entryId) ||
            ultimaResposta.get(String(b.playId)) || '')) ||
          Math.abs(a.notaThor - 5.5) - Math.abs(b.notaThor - 5.5));
        // Respondida nao volta (jojos 29/12: enviou e parecia ter que
        // digitar tudo de novo): casa tambem por playId, porque o
        // entryId muda quando o estudo reposta a mesma jogada.
        const respondidasPlay = new Set(fbsHoje.map(f => f.playId).filter(Boolean).map(String));
        const usadosFora = new Set();
        const colheIds = (v, prof=0) => {
          if (!v || prof > 4) return;
          if (Array.isArray(v)) { v.forEach(x => colheIds(x, prof+1)); return; }
          if (typeof v !== 'object') return;
          for (const [k, val] of Object.entries(v)) {
            if (['playId','itemId','candidateId','playKey'].includes(k) &&
                (typeof val === 'string' || typeof val === 'number'))
              usadosFora.add(String(val));
            else colheIds(val, prof+1);
          }
        };
        const chavesFora = (await Promise.all(['bifurcations/','challenges/',
            'desafios-do-dia/','plays/','reviews/']
          .map(prefixo => store.list(prefixo).catch(() => [])))).flat();
        for (const v of await getMany(chavesFora)) colheIds(v);
        const opcoesDistintas = ops => {
          const kinds = (ops || []).map(o => Array.isArray(o) ? o[0] : o)
            .filter(Boolean);
          return kinds.length >= 2 && kinds[0] !== kinds[1];
        };
        // Ligacao cena->duvida (29/12, duvidas=0 com jogada postada):
        // cena.jogada real SO nasce na rota /cofre/estudo, entao ela e
        // prova de estudo mesmo se o merge/store perdeu o campo origem
        // (entrada antiga atualizada mantinha origem velha e era
        // filtrada pra sempre). Bifurcacao nao tem cena.jogada.
        const ehEstudo = e => e.origem === 'estudo-replay' ||
          (Array.isArray(e.cena?.jogada) && e.cena.jogada.length >= 2 &&
           !e.cena?.reconstruida && e.origem !== 'bifurcacao');
        let candidatas = ordenaRefazer(entries.filter(e => ehEstudo(e) && !respondidas.has(e.entryId) && !respondidasPlay.has(String(e.playId)) && !usadosFora.has(String(e.playId)) && !usadosFora.has(String(e.entryId)) && jogadaRealCofre(e)));
        // Obrigatorio 3 reais: se usadosFora (plays/bifurcacoes antigas
        // com mesmo playId) zerou, relaxa so isso; respondida nunca volta.
        if (candidatas.length < 3) candidatas = ordenaRefazer(entries.filter(e => ehEstudo(e) && !respondidas.has(e.entryId) && !respondidasPlay.has(String(e.playId)) && jogadaRealCofre(e)));
        // auditoria 30/12: timeline salvou mas duvidas=0. Ultimo
        // relaxo seguro: cena real guardada de qualquer origem que
        // nao seja outro sistema; respondida nunca volta.
        if (candidatas.length < 3) candidatas = ordenaRefazer(entries.filter(e =>
          !['bifurcacao','desafio','avaliacao'].includes(e.origem) &&
          !respondidas.has(e.entryId) &&
          !respondidasPlay.has(String(e.playId)) && jogadaRealCofre(e)));
        if (candidatas.length < 3) candidatas = ordenaRefazer(entries.filter(e => // relaxoFinal1914
          !respondidas.has(e.entryId) &&
          !respondidasPlay.has(String(e.playId)) && jogadaRealCofre(e)));
        const chaveAbertas1936 = 'thor-cofre-duvidas-abertas/' + meuId + '/' + dataAlvoCofre + '.json';
        const snap1936 = await store.get(chaveAbertas1936).catch(() => null);
        if (Array.isArray(opts.excluirEntryIds) && opts.excluirEntryIds.length) {
          const ex1936 = new Set(opts.excluirEntryIds.map(String));
          candidatas = candidatas.filter(e => !ex1936.has(String(e.entryId)) && !ex1936.has(String(e.playId))); }
        if (!opts.refazer && Array.isArray(snap1936?.duvidas) && snap1936.duvidas.length) {
          // aberta persistida nao troca sozinha; respondida na data sai,
          // e se todas foram respondidas NAO nasce outra no lugar.
          candidatas = snap1936.duvidas.map(d => entries.find(e =>
            String(e.entryId) === String(d.entryId))).filter(e => e &&
            jogadaRealCofre(e) && !respondidas.has(e.entryId) &&
            !respondidasPlay.has(String(e.playId))); }
        const diagnostico = { versaoCofre: 'jogada-real-v2',
          entradas: entries.length,
          comCenaJogada: entries.filter(e => e.cena?.jogada?.length >= 2).length,
          comJogadaReal: entries.filter(e => jogadaRealCofre(e)).length,
          origemEstudo: entries.filter(e => e.origem === 'estudo-replay').length,
          candidatas: candidatas.length,
          respondidas: respondidas.size, usadosFora: usadosFora.size };
        // Diversifica categoria e NUNCA repete a mesma jogada
        // (jojos 29/12: duvida 2 e 3 eram a mesma). Repetida fica fora
        // mesmo se faltar candidata: melhor 2 distintas que 3 com clone.
        const jaFeitasHojeCofre = new Set(minhasFbs
          .filter(f => f.date === dataAlvoCofre &&
            ['bom','ruim','duvida'].includes(f.veredito))
          .map(f => f.entryId)).size;
        const limiteCofre = Math.max(0, 3 - jaFeitasHojeCofre); // jojos1936 meta da data // jojos1936 meta da data forcar=3 abertas
        const escolhidas = [], cats = new Set(), replaysUsados = new Set();
        const repetida = e => escolhidas.some(x =>
          x.playId === e.playId || mesmaJogadaCofre(x, e));
        const pega = e => { escolhidas.push(e); cats.add(e.category);
          if (e.origemReplay) replaysUsados.add(String(e.origemReplay)); };
        // 3 replays distintos primeiro (jojos 29/12: QUERO 3): categoria
        // nova + replay de origem novo; depois relaxa, clone nunca.
        for (const e of candidatas) {
          if (escolhidas.length >= limiteCofre) break;
          if (repetida(e)) continue;
          if (cats.has(e.category) && candidatas.length > 3) continue;
          if (e.origemReplay && replaysUsados.has(String(e.origemReplay)) &&
              candidatas.length > 3) continue;
          pega(e);
        }
        for (const e of candidatas) {
          if (escolhidas.length >= limiteCofre) break;
          if (!escolhidas.includes(e) && !repetida(e) &&
              !(e.origemReplay && replaysUsados.has(String(e.origemReplay))))
            pega(e);
        }
        for (const e of candidatas) {
          if (escolhidas.length >= limiteCofre) break;
          if (!escolhidas.includes(e) && !repetida(e)) pega(e);
        }
        const duvidas = escolhidas.map(e => ({ entryId: e.entryId,
          playId: e.playId, date: dataAlvoCofre,
          jogadaDate: e.date || null,
          category: e.category || null, marca: 'duvida', notaThor: e.notaThor,
          criterio: motivoDuvidaCofre(e), duvidaMotivo: motivoDuvidaCofre(e),
          quem: quemDuvidaCofre(e),
          botoes: botoesDuvidaCofre(e), perguntas: perguntasDuvidaCofre(e),
          preferred: e.opiniao?.preferred || null,
          probabilityA: e.opiniao?.probabilityA ?? null,
          cena: { jogada: jogadaRealCofre(e).frames,
            duracaoSeg: jogadaRealCofre(e).duracaoSeg,
            focalId: jogadaRealCofre(e).focalId },
          duracaoSeg: jogadaRealCofre(e).duracaoSeg,
          resultado: jogadaRealCofre(e).resultado,
          origem: 'cofre-proprio' }));
        // persiste abertas da data (com cena): dia perdido nao some mais
        await store.set(chaveAbertas1936, { date: dataAlvoCofre,
          reviewerId: meuId, duvidas, geradoEm: new Date().toISOString() })
          .catch(() => {});
        const snaps1936 = (await getMany(await store.list(
          'thor-cofre-duvidas-abertas/' + meuId + '/').catch(() => [])))
          .filter(x => x && x.date);
        const calendarioCofre = (() => { // jojos1936 dia devendo
          const porDia = new Map(); const hoje = todaySaoPaulo();
          const garante = d => { if (!porDia.has(d)) porDia.set(d,
            { date: d, feitas: new Set(), abertasSnap: 0 }); return porDia.get(d); };
          for (let i = 6; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5)
            .toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); garante(d); }
          for (const f of minhasFbs) { if (!f.date ||
            !['bom','ruim','duvida'].includes(f.veredito)) continue;
            garante(f.date).feitas.add(f.entryId); }
          for (const sn of snaps1936) garante(sn.date).abertasSnap =
            Array.isArray(sn.duvidas) ? sn.duvidas.length : 0;
          return [...porDia.values()].sort((a,b) => a.date.localeCompare(b.date))
            .map(g => { const respondidos = Math.min(3, g.feitas.size);
              const abertas = g.date === dataAlvoCofre ? duvidas.length
                : Math.max(0, Math.min(g.abertasSnap, 3 - respondidos));
              return { date: g.date, respondidos, total: 3, meta: 3, abertas,
                devendo: respondidos < 3,
                estado: respondidos >= 3 ? 'feito' : 'aberto' }; });
        })();
        const resultadoCofre = { ok: true, date: dataAlvoCofre, duvidas, calendario: calendarioCofre,
          totalDuvidas: candidatas.length,
          diagnostico, versaoCofre: 'jogada-real-v2',
          respondidas: respondidas.size, forcado: true,
          jaFeitasHoje: new Set(minhasFbs.filter(f=>f.date===dataAlvoCofre&&['bom','ruim','duvida'].includes(f.veredito)).map(f=>f.entryId)).size,
          // Feitas hoje com o texto dele (so leitura na pagina): ele ve
          // que ja enviou e nao precisa responder a mesma de novo.
          feitasHoje: minhasFbs.filter(f=>f.date===dataAlvoCofre&&['bom','ruim','duvida'].includes(f.veredito))
            .sort((a,b)=>String(a.recordedAt||'').localeCompare(String(b.recordedAt||'')))
            .map(f=>({entryId:f.entryId,playId:f.playId||null,veredito:f.veredito,
              categoria:f.categoria||null,recordedAt:f.recordedAt||null,
              botoesMarcados:f.botoesMarcados||[],
              texto:String(f.texto||'').replace(/\s*\[[^\]]*\]\s*/g,' ').trim()})),
          abertasHoje: duvidas.length,
          totalHoje: Math.min(3, duvidas.length +
            new Set(fbsHoje.map(f => f.entryId)).size),
          note: duvidas.length + new Set(fbsHoje.map(f => f.entryId)).size >= 3
            ? '3 dúvidas reais de hoje, uma jogada cada. Teu veredito vira reflexão dele, não ordem.'
            : 'Hoje só tenho ' + duvidas.length + ' dúvida(s) real(is) guardada(s) pra te mostrar. Não invento cena nem pego jogada de outro sistema.' };
        if (resultadoCofre.totalHoje >= 3)
          (globalThis.__thorCofreCache ??= new Map()).set(cacheKey, { at: Date.now(), valor: resultadoCofre });
        else globalThis.__thorCofreCache?.delete(cacheKey);
        return resultadoCofre;
      };
      const gerarCofreComDiasAnteriores1936 = async (optsWrap = {}) => { // jojos1936
        const dias = []; for (let i = 6; i >= 0; i--) dias.push(
          new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA',
            { timeZone: 'America/Sao_Paulo' }));
        const usados = []; let ultimo = null; const todas = [];
        for (const d of dias) { const r = await gerarDuvidasCofre(null,
            { data: d, excluirEntryIds: usados,
              refazer: !!optsWrap.refazer && d === optsWrap.data });
          for (const dv of r.duvidas || []) { usados.push(dv.entryId, dv.playId); todas.push(dv); }
          ultimo = r; }
        return { ...ultimo, duvidas: todas,
          diasDevendo: (ultimo?.calendario || []).filter(g => g.devendo).length }; };
      if (route === '/pendencias' && request.method === 'GET') {
        const diasDe = async (prefixo) => { const set=new Set();
          for (const k of await store.list(prefixo)) { const v=await store.get(k).catch(()=>null);
            const d=v?.date||v?.data||String(k).match(/\d{4}-\d{2}-\d{2}/)?.[0]; if(d) set.add(d); } return set; };
        const [plays,bifs] = await Promise.all([diasDe('plays/'),diasDe('bifurcations/')]);
        // PATCH-FINAL: badge conta ITENS pendentes, nao dias (1 dia com
        // 3 bifurcacoes mostrava "(1)" e parecia 1 item).
        const itensDe = async (prefixo, campo) => { let total = 0;
          for (const k of await store.list(prefixo)) {
            const v = await store.get(k).catch(() => null);
            const arr = v?.[campo] || v?.items || v?.challenges || [];
            total += Array.isArray(arr) ? arr.length : 0; } return total; };
        const feitosDe = async (prefixo) => { let total = 0;
          for (const k of await store.list(prefixo)) {
            const v = await store.get(k).catch(() => null);
            if ((v?.reviewerId || '') === me.reviewerId) total++; } return total; };
        const [playsItens, bifsItens, revItens, votosItens] = await Promise.all([
          itensDe('plays/', 'plays'), itensDe('bifurcations/', 'items'),
          feitosDe('reviews/'), feitosDe('bifurcation-votes/')]);
        const minhas = async (prefixo) => { const set=new Set();
          for (const k of await store.list(prefixo)) { const v=await store.get(k).catch(()=>null);
            if ((v?.reviewerId||'')===me.reviewerId && (v?.date||v?.data)) set.add(v.date||v.data); } return set; };
        const [rev,votos] = await Promise.all([minhas('reviews/'),minhas('bifurcation-votes/')]);
        let cofreAbertas = 0;
        try { cofreAbertas = (await gerarDuvidasCofre()).duvidas.length; } catch {}
        return json({ ok:true, avaliacaoDias:[...plays].filter(d=>!rev.has(d)).length,
          bifurcacaoDias:[...bifs].filter(d=>!votos.has(d)).length, cofreAbertas,
          avaliacaoItens: Math.max(0, playsItens - revItens),
          bifurcacaoItens: Math.max(0, bifsItens - votosItens) });
      }
      if (route === '/cofre/duvidas' && request.method === 'GET') { // todos avaliadores, isolado por pessoa
        const qd = url.searchParams.get('date');
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(qd || '')))
          return json(await gerarDuvidasCofre(null, { data: qd }));
        return json(await gerarCofreComDiasAnteriores1936());
      }
      if (route === '/cofre/duvidas/refazer' && request.method === 'POST') { // jojos1936 refazer real
        const b = await request.json().catch(() => ({}));
        const d = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) &&
          String(b.date) <= todaySaoPaulo() ? String(b.date) : todaySaoPaulo();
        for (let i = 0; i < 7; i++) globalThis.__thorCofreCache?.delete(me.reviewerId + ':' + new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }));
        const r = await gerarCofreComDiasAnteriores1936({ refazer: true, data: d });
        return json({ ...r, refeito: d,
          duvidasDoDia: (r.duvidas || []).filter(x => x.date === d) });
      }
      if (route === '/cofre/duvidas/forcar' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm força dúvida do cofre.' }, 403);
        return json(await gerarDuvidasCofre(null, { forcar: true }));
      }
      if (route === '/cofre/duvidas/feedback' && request.method === 'POST') { // todos avaliadores
        const b = await request.json().catch(() => ({}));
        const veredito = ['bom','ruim','duvida','retrucada','continuacao'].includes(b.veredito) ? b.veredito : null;
        const botoesMarcados = (Array.isArray(b.botoesMarcados)?b.botoesMarcados:[]).map(x=>String(x).slice(0,120)).slice(0,10);
        const perguntasRespostas = (Array.isArray(b.perguntasRespostas)?b.perguntasRespostas:[]).slice(0,5).map(p=>({pergunta:String(p?.pergunta||'').slice(0,300),marcados:(Array.isArray(p?.marcados)?p.marcados:[]).map(x=>String(x).slice(0,120)).slice(0,6)}));
        const texto = semMarcaFeedback(String(b.texto || '')).trim().slice(0, 4000);
        if (!b.entryId || !veredito) return json({ error: 'entryId e veredito bom/ruim/duvida obrigatórios.' }, 400);
        // Opiniao dele DEPOIS da resposta do jojos: concorda/discorda/
        // duvida pela nota que ele mesmo deu a jogada no cofre.
        const entrada = decidirCofre(await cofreEntries())
          .find(e => e.entryId === String(b.entryId));
        const nota = Number(entrada?.notaThor);
        const opiniaoDele = !Number.isFinite(nota) ? 'duvida'
          : nota >= 6.2 ? 'bom' : nota <= 4.8 ? 'ruim' : 'duvida';
        const posicao = veredito === 'retrucada' ? 'retrucada'
          : veredito === opiniaoDele ? 'concorda'
          : (veredito === 'duvida' || opiniaoDele === 'duvida') ? 'duvida'
          : 'discorda';
        // Dedup envio identico (mesmo avaliador+jogada+veredito+texto):
        // feedbackId com Date.now() duplicava mensagem no inbox.
        const chaveDedup = chaveDedupCofre(me.reviewerId,
          b.playId || entrada?.playId, b.entryId, texto);
        for (const k of await store.list('thor-cofre-duvida-feedback/')) {
          const antigo = await store.get(k).catch(() => null);
          if (antigo && antigo.veredito === veredito &&
              chaveDedupCofre(antigo.reviewerId, antigo.playId,
                antigo.entryId, antigo.texto) === chaveDedup)
            return json({ ok: true, duplicado: true,
              opiniaoThor: antigo.opiniaoThor || null,
              novasPerguntas: perguntasDuvidaCofre(entrada, botoesMarcados),
              receipt: { confirmed: true, feedbackId: antigo.feedbackId,
                note: 'Já estava gravado e relido — sem duplicar mensagem.' } });
        }
        const opiniaoThor = { posicao, opiniaoDele,
          notaThor: Number.isFinite(nota) ? nota : null,
          // Sem molde 'Continuo na duvida (nota 5.4/10)' repetido:
          // resposta pelo tema real do comentario (aquecimento,
          // movimento, GK posicionado...), nota fica campo interno.
          texto: respostaThorInbox({ sourceType: 'cofre-duvida',
            reviewerId: me.reviewerId, date: todaySaoPaulo(),
            minha: { comment: texto, veredito },
            momentos: cleanMomentos(b.momentos),
            comentarioOriginal: texto }) ||
            (posicao === 'concorda'
            ? 'Concordo contigo nessa: eu tinha marcado ' + opiniaoDele +
              ' (nota ' + nota + '/10) e tua leitura bate com a minha. ' +
              'Leio tua explicação na reflexão das 04:00 e te mando mensagem no inbox.'
            : posicao === 'discorda'
            ? 'Discordo por enquanto: eu tinha marcado ' + opiniaoDele +
              ' (nota ' + nota + '/10). Tua explicação entra na reflexão ' +
              'das 04:00 — se me convencer, mudo de ideia e te conto no inbox.'
            : posicao === 'retrucada'
            ? 'Li tua retrucada. Ela entra na reflexão das 04:00 e eu te ' +
              'respondo no inbox depois da absorção.'
            : 'Continuo na dúvida nessa: tua explicação entra na ' +
              'reflexão das 04:00 e te mando mensagem no inbox com o ' +
              'que eu concluir.') };
        const rec = { feedbackId: await sha(JSON.stringify([b.entryId, veredito, texto, Date.now()])),
          entryId: String(b.entryId), playId: b.playId || null, veredito,
          texto: texto + (quemDuvidaCofre(entrada) ? ' [duvida sobre ' +
            quemDuvidaCofre(entrada).label + ', anel amarelo]' : '') +
            (botoesMarcados.length?' [botoes da duvida marcados: '+botoesMarcados.join('; ')+']':'') + (perguntasRespostas.length?' [respostas as perguntas dele: '+perguntasRespostas.map(p=>p.pergunta+' -> '+p.marcados.join(', ')).join(' | ')+']':'') + momentosTexto(cleanMomentos(b.momentos)),
          feedbackReaction: cleanFeedbackReaction(b.feedbackReaction),
          botoesMarcados, perguntasRespostas,
          momentos: cleanMomentos(b.momentos),
          opiniaoThor, categoria: entrada?.category || null,
          reviewerId: me.reviewerId, recordedAt: new Date().toISOString(),
          date: /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) &&
            String(b.date) <= todaySaoPaulo() ? String(b.date) : todaySaoPaulo(),
          destino: 'reflexao-04h+inbox' }; // jojos1936
        const key = 'thor-cofre-duvida-feedback/' + rec.feedbackId + '.json';
        await store.setNew(key, rec);
        globalThis.__thorCofreCache?.delete(me.reviewerId + ':' + rec.date);
        const relido = await store.get(key);
        if (!relido || relido.feedbackId !== rec.feedbackId)
          return json({ error: 'Não confirmei a gravação relendo; tenta de novo.' }, 502);
        return json({ ok: true, opiniaoThor, novasPerguntas: perguntasDuvidaCofre(entrada, botoesMarcados),
          receipt: { confirmed: true, feedbackId: rec.feedbackId,
            note: 'Gravado e relido. Opinião dele acima; reflexão das 04:00 e mensagem no inbox depois da absorção. Não vira ordem.' } });
      }
      // Estudo de replay 24h (script na VPS, adm): ele marca jogada curta
      // no cofre por critério dele e exclui sozinho o que já resolveu,
      // mesmo sem feedback de ninguém. Tudo vira reflexão: entrada sem
      // numbers curtos ou sem playId é rejeitada, teto de 200 continua.
      // jojos1953: reportar bug pro jojos — só páginas de avaliador,
      // canal separado do inbox/DM do THOR, recibo relido.
      if (route === '/reportar-bug' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const texto = typeof body.texto === 'string' ? body.texto.trim().slice(0, 4000) : '';
        if (!texto) return json({ error: 'Escreve o bug antes de enviar.' }, 400);
        const rec = { id: await sha(JSON.stringify([me.reviewerId, texto, Date.now()])),
          reviewerId: me.reviewerId, pagina: String(body.pagina || '').slice(0, 200),
          texto, anexo: body.anexo ? String(body.anexo).slice(0, 200) : null,
          recordedAt: new Date().toISOString(), date: todaySaoPaulo() };
        const key = 'reportes-bug-jojos/' + rec.id + '.json';
        await store.setNew(key, rec);
        const relido = await store.get(key);
        if (!relido || relido.id !== rec.id)
          return json({ error: 'Não confirmei a gravação relendo; tenta de novo.' }, 502);
        return json({ ok: true, receipt: { confirmed: true, id: rec.id,
          note: 'Bug reportado pro jojos, gravado e relido.' } });
      }
      if (route === '/reportar-bug' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o jojos vê os reportes.' }, 403);
        const lista = [];
        for (const k of await store.list('reportes-bug-jojos/'))
          lista.push(await store.get(k).catch(() => null));
        return json({ ok: true, reportes: lista.filter(Boolean)
          .sort((a,b) => String(b.recordedAt).localeCompare(String(a.recordedAt))) });
      }
      // jojos1953: botões tempo real da Solução — nascem da análise dele
      // (nota, retrucada, ações) e do desfecho (gol/sem gol), não genéricos.
      if (route === '/thor-desafios/botoes-tempo-real' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm.' }, 403);
        const b = await request.json().catch(() => ({}));
        const nota = Number(b.nota) || null, gol = b.gol === true;
        const botoes = [];
        if (gol && nota && nota <= 2) botoes.push('Deu gol mas tua nota foi baixa: o desfecho salvou uma ideia fraca?');
        if (!gol && nota && nota >= 4) botoes.push('Não deu gol mas tua nota foi alta: a ideia era certa e quebrou na execução?');
        if (b.joinha === true) botoes.push('Tu deu joinha na minha mente: sustento essa leitura na reflexão das 04:00?');
        if (b.joinha === false) botoes.push('Tu não deu joinha: onde minha mente leu errado a cena?');
        botoes.push(gol ? 'O gol veio do plano ou do erro do azul?' : 'Onde quebrou: decisão, tempo ou posição anterior?');
        botoes.push('A ação mais fraca que tu marcou é a que eu devo estudar primeiro?');
        return json({ ok: true, botoes });
      }
      // jojos2002: concordo/discordo/quase/retrucar em toda mensagem do THOR.
      if (route === '/mensagem-feedback' && request.method === 'POST') {
        const b = await request.json().catch(() => ({}));
        const veredito = ['concordo','discordo','quase','retrucar'].includes(b.veredito) ? b.veredito : null;
        const texto = typeof b.texto === 'string' ? b.texto.trim().slice(0, 4000) : '';
        if (!veredito) return json({ error: 'Escolhe concordo, discordo, quase ou retrucar.' }, 400);
        if (veredito === 'retrucar' && !texto) return json({ error: 'Escreve a retrucada.' }, 400);
        const rec = { id: await sha(JSON.stringify([me.reviewerId, veredito, texto, b.ref || '', Date.now()])),
          reviewerId: me.reviewerId, veredito, texto,
          pagina: String(b.pagina || '').slice(0, 200), ref: String(b.ref || '').slice(0, 300),
          recordedAt: new Date().toISOString(), date: todaySaoPaulo() };
        const key = 'thor-mensagem-feedback/' + rec.id + '.json';
        await store.setNew(key, rec);
        const relido = await store.get(key);
        if (!relido || relido.id !== rec.id)
          return json({ error: 'Não confirmei a gravação relendo; tenta de novo.' }, 502);
        return json({ ok: true, receipt: { confirmed: true, id: rec.id,
          note: 'Guardado e relido; entra na reflexão das 04:00.' } });
      }
      // jojos2008 endpoints ja presentes
      if (route === '/cofre/estudo' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (estudo do THOR) marca no cofre.' }, 403);
        const body = await request.json().catch(() => ({}));
        const novas = (Array.isArray(body?.entries) ? body.entries : [])
          .slice(0, 60)
          .filter(e => e?.playId && e?.entryId && e?.numbers?.a?.length === 29 &&
            e?.numbers?.b?.length === 29 && e?.opiniao)
          .map(e => ({ ...e, cena: (() => { const jog = e.cena?.jogada?.length ? e.cena.jogada : e.cena?.frames?.length ? e.cena.frames : null;
            if (jog) { const t0 = Number(jog[0]?.tick)||0;
              const dentro = jog.filter(f => ((Number(f?.tick)||0)-t0)/60 <= 30);
              const passo = dentro.length > 901 ? 2 : 1;
              return { focalId: e.cena.focalId ?? null,
                jogada: dentro.filter((_,i)=>i%passo===0 || i===dentro.length-1),
                resultado: e.cena.resultado || e.resultado || null }; }
            return (e.cena?.A?.length && !e.cena?.reconstruida)
              ? { focalId: e.cena.focalId ?? null, A: (e.cena.A||[]).slice(0,1801),
                  resultado: e.cena.resultado || null } : null; })(), origem: 'estudo-replay',
            date: todaySaoPaulo(), criadoEm: todaySaoPaulo(),
            atualizadoEm: todaySaoPaulo(),
            feedback: { votos: 0, concordam: 0, divergem: 0,
              retrucadas: 0, veredito: null } })).map(decidirJogadaCofre);
        const excluir = (Array.isArray(body?.excluir) ? body.excluir : [])
          .slice(0, 60).filter(x => x?.playId);
        const before = await cofreEntries();
        const merged = mergeCofre(before, novas, { date: todaySaoPaulo() });
        // Cena que chega depois gruda na entrada que ja existia JUNTO
        // com origem/tema/resultado: merge de entrada antiga mantinha
        // origem velha e a duvida filtrava a jogada postada (duvidas=0).
        const novaPorPlay = new Map(novas.map(e => [e.playId, e]));
        merged.entries = merged.entries.map(e => {
          const nova = novaPorPlay.get(e.playId);
          return nova ? { ...e, cena: nova.cena || e.cena || null,
            origem: 'estudo-replay',
            origemReplay: nova.origemReplay || e.origemReplay || null,
            quem: nova.quem || e.quem || null,
            temaDuvida: nova.temaDuvida || e.temaDuvida || null,
            temaPensarDia: nova.temaPensarDia || e.temaPensarDia || null,
            resultado: nova.resultado || e.resultado || null,
            date: todaySaoPaulo(), atualizadoEm: todaySaoPaulo() } : e;
        });
        // Teto 200 expulsava as jogadas novas COM cena (duvidas=0 com
        // comCenaReal=18): cena real do estudo entra, sai sem cena.
        { const comCena = merged.entries.filter(e=>jogadaRealCofre(e));
          const faltam = novas.filter(n=>jogadaRealCofre(n) && !merged.entries.some(e=>e.playId===n.playId));
          for (const n of faltam) { const idx = merged.entries.findIndex(e=>!jogadaRealCofre(e) && !novaPorPlay.has(e.playId));
            if (idx>=0) { merged.evicted.push({...merged.entries[idx], motivo:'saiu_pra_cena_real_cofre'}); merged.entries[idx]={...n, cena:n.cena, origem:'estudo-replay'}; }
            else if (merged.entries.length < COFRE_CAP) merged.entries.push(n); } }
        const excluirIds = new Set(excluir.map(x => x.playId));
        const kept = merged.entries.filter(e => !excluirIds.has(e.playId));
        const removedByStudy = merged.entries
          .filter(e => excluirIds.has(e.playId))
          .map(e => ({ ...e, motivo: excluir.find(x => x.playId === e.playId)?.motivo ||
            'excluiu_sozinho_estudando' }));
        // ANTES de apagar: opinião dele (excluídas + teto de 200) vai
        // pra fila da neural; treina na absorção das 04:00, certo ou
        // errado. Apagar do cofre não apaga a opinião dele.
        const opinioes = cofreOpinionExamples(
          [...merged.evicted, ...removedByStudy],
          { date: todaySaoPaulo() });
        const naFila = opinioes.examples.length
          ? await queueNeuralOpinions(opinioes.examples)
          : (await pendingNeuralOpinions()).length;
        await saveCofre(kept, [...merged.evicted, ...removedByStudy]);
        await registrarTimelineCofre(kept
          .filter(e => novaPorPlay.has(e.playId))
          .map(e => ({ tipo: 'salvou', entrada: e, entryId: e.entryId,
            playId: e.playId, fonte: 'estudo-replay',
            motivo: 'marcou no cofre estudando replay (critério dele)' })))
          .catch(() => {});
        // Duvidas calculadas das entradas em memoria (kept), sem reler
        // o store: leitura imediata pode vir atrasada e dar duvidas=0
        // mesmo com a jogada gravada.
        const duvAgora = await gerarDuvidasCofre(kept).catch(() => null);
        return json({ ok: true, marcadas: merged.added,
          versaoCofre: 'jogada-real-v2',
          comCenaReal: novas.filter(e => jogadaRealCofre(e)).length,
          duvidasAgora: duvAgora?.duvidas?.length ?? null,
          diagnostico: duvAgora?.diagnostico || null,
          atualizadas: merged.updated,
          excluidasSozinho: removedByStudy.map(e => e.playId),
          opinioesNaFilaNeural: opinioes.examples.length,
          filaNeuralTotal: naFila,
          stats: { ...cofreStats(decidirCofre(kept)), decisao: resumoDecisaoCofre(kept) },
          note: 'Critério dele, sem feedback: marca excepcional/dúvida/ruim ' +
            'e exclui o resolvido. Opinião dele capturada pra neural antes ' +
            'de apagar do cofre (treina 04:00). Tudo reflexão.' });
      }
      // Conexão site->respostas: prova viva de que as respostas do site
      // (avaliação/bifurcação/retrucada) estão chegando ao THOR e quantas
      // esperam a próxima 04:00. Só adm; script da VPS chama isto antes
      // de qualquer rerun/absorção (falha alto, nunca finge sucesso).
      if (route === '/memoria' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (estudo do THOR) posta a memória.' }, 403);
        const b = await request.json().catch(() => ({}));
        const memoria = { records: Math.max(0, Number(b.records) || 0),
          distinctMatches: Math.max(0, Number(b.distinctMatches) || 0),
          curated: b.curated || null, stateSamples: Math.max(0, Number(b.stateSamples) || 0),
          updatedAt: new Date().toISOString(), source: 'vps-replay-study' };
        await store.setNew('thor-memoria/' + memoria.updatedAt.replace(/[:.]/g,'-') + '.json', memoria);
        return json({ ok: true, memoria });
      }
      if (route === '/memoria' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm vê a memória.' }, 403);
        const ks = (await store.list('thor-memoria/')).sort(); return json({ ok: true, memoria: ks.length ? await store.get(ks.at(-1)) : null });
      }
      // Fundamentos: coleta real da VPS (streaming replay-features +
      // cofre) posta contagens; site so mostra. Sem coleta = sem dados.
      if (route === '/fundamentos' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm posta fundamentos.' }, 403);
        const b = await request.json().catch(() => ({}));
        const counts = {};
        for (const [k, v] of Object.entries(b.counts || {}))
          if (Number.isFinite(Number(v))) counts[String(k).slice(0, 60)] = Math.max(0, Number(v));
        const denominators = {};
        for (const [k, v] of Object.entries(b.denominators || {}))
          if (Number.isFinite(Number(v))) denominators[String(k).slice(0, 60)] = Math.max(0, Number(v));
        const fundamentos = { counts, denominators, records: Math.max(0, Number(b.records) || 0),
          distinctMatches: Math.max(0, Number(b.distinctMatches) || 0),
          samples: Math.max(0, Number(b.samples) || 0),
          coberturaFundamentos: b.coberturaFundamentos || null,
          cofre: b.cofre || null,
          source: String(b.source || 'vps-coleta').slice(0, 160),
          categoriasReais: b.categoriasReais && typeof b.categoriasReais === 'object' ? b.categoriasReais : null,
          dominiosReais: b.dominiosReais && typeof b.dominiosReais === 'object' ? b.dominiosReais : null,
          percentuais: b.percentuais && typeof b.percentuais === 'object' ? b.percentuais : null,
          explicacoes: b.explicacoes && typeof b.explicacoes === 'object' ? b.explicacoes : null,
          generatedAt: b.generatedAt || null,
          updatedAt: new Date().toISOString() };
        completarPercentuais(fundamentos);
        await store.setNew('thor-fundamentos/' +
          fundamentos.updatedAt.replace(/[:.]/g, '-') + '.json', fundamentos);
        return json({ ok: true, fundamentos });
      }
      if (route === '/fundamentos' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm vê fundamentos.' }, 403);
        const ks = (await store.list('thor-fundamentos/')).sort();
        const fundamentos = completarPercentuais(
          ks.length ? await store.get(ks.at(-1)) : null);
        // Decisões humanas reais: avaliação + bifurcação + cofre + desafio.
        const contar = async prefixo => {
          const keys = await store.list(prefixo).catch(() => []);
          const itens = [];
          for (const k of keys.slice(-400)) { const v = await store.get(k).catch(() => null); if (v) itens.push(v); }
          return itens;
        };
        const [reviews, votes, cofreFbs, desafioFbs] = await Promise.all([
          contar('reviews/'), contar('bifurcation-votes/'),
          contar('thor-cofre-duvida-feedback/'), contar('thor-desafio-feedback/')]);
        const decisoes = [...reviews, ...votes, ...cofreFbs, ...desafioFbs];
        const partidasHumanas = new Set(decisoes.map(d =>
          d.playId || d.challengeId || d.entryId || ((d.date || '') + ':' + (d.slot || d.evaluator || ''))).filter(Boolean));
        const comEscolha = votes.filter(v => v.thorChoice || v.thorEscolheu || v.choice);
        const concordou = comEscolha.filter(v =>
          (v.thorChoice || v.thorEscolheu) && (v.thorChoice || v.thorEscolheu) === (v.choice || v.escolha)).length;
        const estrelas = desafioFbs.flatMap(d => (d.acoes || d.actions || []).map(a => Number(a.estrela ?? a.stars)).filter(Number.isFinite));
        const humano = { decisoes: decisoes.length, avaliacoes: reviews.length,
          bifurcacoes: votes.length, cofre: cofreFbs.length, desafios: desafioFbs.length,
          partidasDistintas: partidasHumanas.size,
          qualidadeDecisao: comEscolha.length ? concordou / comEscolha.length : null,
          qualidadeDecisaoAmostra: comEscolha.length, qualidadeDecisaoConcordou: concordou,
          qualidadeExecucao: estrelas.length ? (estrelas.reduce((a, b) => a + b, 0) / estrelas.length) / 5 : null,
          qualidadeExecucaoAmostra: estrelas.length,
          atualizadoEm: new Date().toISOString() };
        return json({ ok: true, fundamentos, humano });
      }
      // 🧠 Solução do THOR nos desafios de hoje (fácil): página nova
      // só do adm. Nota/solução dele NÃO aparece no desafio público.
      if (route === '/thor-desafios' && request.method === 'GET') {
        if (me.role !== 'owner')
          return json({ error: 'Só o adm vê a solução do THOR.' }, 403);
        const date = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('date') || '')
          ? url.searchParams.get('date') : todaySaoPaulo();
        const latest = await thorDesafioLatest();
        const previous = await absorptionRecords();
        const absorbed = new Set(previous.flatMap(r =>
          r.absorbedThorDesafioKeys || []));
        const diaPostado = await diaDesafiosPostado(date);
        const diasPostados = await diasDesafiosPostados();
        // Estado de cada dia postado pro calendário colorido:
        // verde = em aberto (falta responder), vermelho = já fiz (5/5).
        const dias = diasPostados.map(d => {
          const respondidos = Math.min(5, new Set(latest
            .filter(r => r.date === d).map(r => r.desafio)).size);
          return { date: d, respondidos, total: 5,
            estado: respondidos >= 5 ? 'feito' : 'aberto' };
        });
        const fbsDia = latest.filter(r => r.date === date)
          .sort((a, b) => a.desafio - b.desafio);
        const respondidos = new Set(fbsDia.map(r => r.desafio));
        // ESTRELA ANTES DO RESULTADO: sem feedback salvo, a API nao manda
        // gol/nota/parcial nem a prova. So as acoes # pra ele julgar a
        // decisao, nao o gol nem a labia. Depois de salvar, abre tudo.
        const desafiosVisiveis = [];
        for (const d of (diaPostado?.desafios || [])) {
          const aberto = respondidos.has(d.n);
          const prova = aberto ? await provaSeladaDe(date, d.n) : null;
          // PATCH-FINAL solucao: o que exibe E a prova selada (fonte
          // unica); lance que perdeu/gol encerra — ordens depois do
          // desfecho nao continuam; totalLances = ordens reais (nao 3/2).
          const ordensProva = Array.isArray(prova?.orders) && prova.orders.length
            ? prova.orders : (d.solucao?.orders || []);
          const fimIdx = ordensProva.findIndex(o =>
            o && (o.fim === 'perdeu' || o.fim === 'gol' ||
                  o.resultado === 'perdeu' || o.resultado === 'gol'));
          const ordensFinais = fimIdx >= 0
            ? ordensProva.slice(0, fimIdx + 1) : ordensProva;
          const solucaoAberta = { ...d.solucao,
            orders: ordensFinais,
            ordens: (Array.isArray(prova?.ordens) && prova.ordens.length
              ? prova.ordens : (d.solucao?.ordens || []))
              .slice(0, Math.max(ordensFinais.length, 1) * 4),
            totalLances: ordensFinais.length,
            encerrada: fimIdx >= 0 || d.solucao?.perdeu === true ||
              d.solucao?.gol === true,
            fonteOrdens: prova ? 'prova-selada' : 'solucao-postada' };
          desafiosVisiveis.push({ ...d,
            solucao: aberto ? solucaoAberta : { ...d.solucao, gol: null,
              nota: null, parcial: null, resultadoEscondido: true,
              totalLances: (d.solucao?.orders || []).length },
            provaSelada: { hash: d.provaSelada?.hash || prova?.hash || null,
              selada: !!(d.provaSelada?.hash || prova), aberta: aberto },
            provaAberta: aberto && prova
              ? { hash: prova.hash, ordens: prova.ordens || [] } : null });
        }
        // EXAME EXTERNO: evolucao so conta na sorteada de replay real
        // (nunca treina, ele nao gera). Nota nos desafios proprios NAO
        // e prova de evolucao.
        const sorteadas = (await bifurcationVotes())
          .filter(v => v.measuredOnly && !v.testOnly && ['A','B'].includes(v.choice));
        const exameExterno = { fonte: 'bifurcacao sorteada de replay real',
          votos: sorteadas.length,
          concordancia: sorteadas.length
            ? sorteadas.filter(v => v.choice === v.thorPreferred).length
              / sorteadas.length : null,
          note: 'Exame externo: so isto mede evolucao. Desafio proprio ' +
            'treina e expoe erro, nao prova que ele ficou mais esperto.' };
        return json({ ok: true, date, hoje: todaySaoPaulo(),
          // PATCH-FINAL: dia futuro (preparado pra amanha) vem marcado,
          // pagina nao apresenta amanha como se fosse hoje.
          ehFuturo: date > todaySaoPaulo(),
          postado: !!diaPostado, diasPostados, dias, exameExterno,
          desafios: desafiosVisiveis,
          postedAt: diaPostado?.postedAt || null, versao: diaPostado?._versao || null,
          feedbacks: fbsDia,
          pendenteAbsorcao: latest.filter(r =>
            !absorbed.has(thorDesafioKey(r))).length,
          note: 'Só adm. Resposta é retrucada, sem recibo de inbox; ' +
            'entra na reflexão das 04:00 igual avaliação humana.' });
      }
      // Postar os desafios REAIS do dia + solução do THOR gerada junto
      // (VPS, 22:30 prepara amanhã / 00:00 posta hoje). Idempotente:
      // dia já postado nunca é sobrescrito nem regenerado.
      if (route === '/thor-desafios/postar' && request.method === 'POST') {
        if (me.role !== 'owner')
          return json({ error: 'Só o adm posta os desafios do dia.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
        const limite = new Date(todaySaoPaulo() + 'T12:00:00Z');
        limite.setUTCDate(limite.getUTCDate() + 2);
        if (!date || date > limite.toISOString().slice(0, 10))
          return json({ error: 'Data inválida.' }, 400);
        const existing = await diaDesafiosPostado(date);
        if (existing && body.refazer !== true)
          return json({ ok: true, created: false, date,
            desafios: existing.desafios.map(d => ({ n: d.n, name: d.name,
              gol: d.solucao?.gol === true, nota: d.solucao?.nota ?? null })) });
        const lista = Array.isArray(body.desafios) ? body.desafios : [];
        const cenaOk = s => s && Array.isArray(s.a) && s.a.length === 3 &&
          Array.isArray(s.d) && s.d.length === 3 && s.b &&
          [...s.a, ...s.d, s.b].every(p =>
            Number.isFinite(p?.x) && Number.isFinite(p?.y));
        if (lista.length !== 5 || !lista.every(d => cenaOk(d?.s) &&
            d.solucao && Array.isArray(d.solucao.orders)))
          return json({ error: 'Precisa dos 5 desafios do dia com cena e solução.' }, 400);
        const desafios = lista.map((d, i) => ({
          n: i + 1, name: text(String(d.name || ''), 80) || ('Desafio ' + (i + 1)),
          s: d.s,
          solucao: { gol: d.solucao.gol === true,
            nota: Number.isFinite(d.solucao.nota)
              ? Math.min(2000, Math.max(0, Math.round(d.solucao.nota))) : null,
            passes: Number.isInteger(d.solucao.passes) ? d.solucao.passes : null,
            movimentos: Number.isInteger(d.solucao.movimentos)
              ? d.solucao.movimentos : null,
            tentativas: Number.isInteger(d.solucao.tentativas)
              ? Math.min(999, Math.max(0, d.solucao.tentativas)) : null,
            parcial: d.solucao.parcial === true, perdeu: d.solucao.perdeu === true,
            orders: d.solucao.orders.slice(0, 9),
            ordens: (Array.isArray(d.solucao.ordens) ? d.solucao.ordens : [])
              .slice(0, 40).map(o => text(String(o), 200)).filter(Boolean),
            previsao: typeof d.solucao.previsao === 'string'
              ? text(d.solucao.previsao, 500) : null },
          // No dia postado vai SO o hash. As ordens da prova ficam em
          // store separado (desafios-prova-selada/), fora do alcance do
          // resolvedor e da pagina ate a estrela ser salva.
          provaSelada: d.prova?.hash
            ? { hash: text(String(d.prova.hash), 64), selada: true }
            : (existing?.desafios?.[i]?.provaSelada || null) }));
        const record = { kind: 'desafios-do-dia', date, desafios,
          postedAt: new Date().toISOString(),
          feedbackApagadoAteVersao: body.apagarFeedback === true && existing
            ? (existing._versao || 1)
            : (existing?.feedbackApagadoAteVersao || 0),
          note: 'Cenas reais do dia + solução do THOR gerada ao postar. ' +
            'Público só vê as cenas; solução/nota só adm.' };
        const versao = existing ? (existing._versao || 1) + 1 : 1;
        record.versao = versao;
        record.refeito = !!existing;
        const key = versao === 1 ? 'desafios-do-dia/' + date + '.json'
          : 'desafios-do-dia/' + date + '-v' +
            String(versao).padStart(4, '0') + '.json';
        const ok = await store.setNew(key, record);
        if (!ok) return json({ error: 'Conflito, tenta de novo.' }, 409);
        // Sela a prova de cada desafio em store separado, versionado.
        for (const [i, d] of lista.entries()) {
          if (!d.prova?.hash || !Array.isArray(d.prova.orders)) continue;
          await store.setNew('desafios-prova-selada/' + date + '-' +
            (i + 1) + '-v' + versao + '.json',
            { kind: 'prova-selada', date, desafio: i + 1, versao,
              hash: text(String(d.prova.hash), 64),
              orders: d.prova.orders.slice(0, 9),
              ordens: (Array.isArray(d.prova.ordens) ? d.prova.ordens : [])
                .slice(0, 40).map(o => text(String(o), 200)).filter(Boolean),
              seladaEm: new Date().toISOString(),
              note: 'Prova do gerador selada antes da tentativa dele. ' +
                'Abre so depois da estrela do adm. Nunca treina.' });
        }
        return json({ ok: true, created: true, refeito: !!existing,
          versao, date,
          desafios: desafios.map(d => ({ n: d.n, name: d.name,
            gol: d.solucao.gol, nota: d.solucao.nota })) }, 201);
      }
      if (route === '/thor-desafios/feedback' && request.method === 'POST') {
        if (me.role !== 'owner')
          return json({ error: 'Só o adm responde a solução do THOR.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
        const desafio = Number.isInteger(body.desafio) &&
          body.desafio >= 1 && body.desafio <= 5 ? body.desafio : null;
        const ratingValue = Number.isInteger(body.ratingValue) &&
          body.ratingValue >= 1 && body.ratingValue <= 5
          ? body.ratingValue : null;
        const playStars = ratingValue || stars(body.stars);
        // Dia preparado/postado pra amanha (ex.: 30/12 aberto no dia 29):
        // o adm ja viu a solucao e escreveu o rascunho, entao o feedback
        // salva NA DATA DO DESAFIO (trocar pra hoje gravaria na cena
        // errada e perderia o texto). Janela igual a do postar: hoje+2.
        // Dia futuro sem postagem continua barrado logo abaixo (409).
        const limiteFeedback = new Date(todaySaoPaulo() + 'T12:00:00Z');
        limiteFeedback.setUTCDate(limiteFeedback.getUTCDate() + 2);
        const dataReal = date && !Number.isNaN(Date.parse(date + 'T12:00:00Z')) &&
          new Date(date + 'T12:00:00Z').toISOString().slice(0, 10) === date;
        if (!dataReal || date > limiteFeedback.toISOString().slice(0, 10))
          return json({ error: 'Data inválida.' }, 400);
        if (!desafio) return json({ error: 'Desafio: 1 a 5.' }, 400);
        const diaAtual = await diaDesafiosPostado(date);
        if (!diaAtual)
          return json({ error: 'Desafio desse dia ainda não foi postado.' }, 409);
        const ratingBucket = ratingValue
          ? solucaoRatingBucket(ratingValue) : body.rating;
        if (!PLAY_RATINGS.has(ratingBucket))
          return json({ error: 'Nota inválida (muito boa, boa, mais ou menos, ruim ou muito ruim).' }, 400);
        if (!playStars)
          return json({ error: 'Estrelas: inteiro de 1 a 5.' }, 400);
        // Resposta toda é retrucada: um texto só, sem comentário separado.
        const retrucada = typeof body.retrucada === 'string'
          ? body.retrucada.trim() : '';
        if (retrucada.length > 8000)
          return json({ error: 'Retrucada longa demais.' }, 400);
        // O azul foi real? Sem estrela, sem treino direto e sem mudar
        // o azul sozinho: marca de defesa/caso de teste pra reflexão.
        const BLUE_VALS = new Set(['realista', 'nao_faria_assim', 'nao_sei']);
        let blueRealism = null;
        if (body.blueRealism != null) {
          const b = body.blueRealism;
          if (typeof b !== 'object' || Array.isArray(b))
            return json({ error: 'blueRealism inválido.' }, 400);
          blueRealism = { role: 'defesa', caseTest: true,
            trainsNetwork: false, changesBlue: false,
            comment: typeof b.comment === 'string'
              ? b.comment.trim().slice(0, 1000) : '' };
          for (const pos of ['gk', 'vl', 'pv']) {
            const v = b[pos] ?? null;
            if (v !== null && !BLUE_VALS.has(v))
              return json({ error: 'blueRealism: valor inválido em ' + pos + '.' }, 400);
            blueRealism[pos] = v;
          }
          if (!blueRealism.gk && !blueRealism.vl && !blueRealism.pv &&
              !blueRealism.comment) blueRealism = null;
        }
        // Azul simples (opcional): UMA nota total 1-5/não sei + UM
        // texto sobre GK/VL/PV azul. Nada lance por lance nem
        // jogador por jogador. Branco = null, sem nota inventada.
        let blueTotal = null;
        if (body.blueTotal != null) {
          const b = body.blueTotal;
          if (typeof b !== 'object' || Array.isArray(b))
            return json({ error: 'blueTotal inválido.' }, 400);
          const btStars = b.stars === null || b.stars === undefined
            ? null : stars(b.stars);
          const btNaoSei = b.naoSei === true;
          const btComment = typeof b.comment === 'string'
            ? b.comment.trim() : '';
          if ((b.stars != null && !btStars) ||
              (b.naoSei !== undefined && typeof b.naoSei !== 'boolean') ||
              (btNaoSei && btStars) || btComment.length > 2000)
            return json({ error: 'blueTotal: nota total 1 a 5 OU não sei, nunca os dois.' }, 400);
          if (btStars || btNaoSei || btComment)
            blueTotal = { stars: btNaoSei ? null : btStars,
              naoSei: btNaoSei, comment: btComment,
              scaleVersion: btStars && !btNaoSei ? ESCALA_UNIFICADA : null,
              scaleLabel: btStars && !btNaoSei ? escalaLabel(btStars) : null,
              trainsNetwork: false };
          // Texto único: não duplicar no blueRealism.
          if (blueRealism) {
            blueRealism.comment = '';
            if (!blueRealism.gk && !blueRealism.vl && !blueRealism.pv)
              blueRealism = null;
          }
        }
        // Estrela 1-5 OU "não entendi / sem nota" + comentário em
        // CADA ação #. Sem nota é dúvida/pergunta: nunca inventa
        // estrela, nunca treina direto. (lances = legado)
        const acoesFb = [];
        const entradaAcoes = body.acoes !== undefined ? body.acoes
          : (body.lances || []).map(l => ({ acao: l?.lance,
              stars: l?.stars, comment: l?.comment }));
        if (!Array.isArray(entradaAcoes) || entradaAcoes.length > 40)
          return json({ error: 'Ações inválidas.' }, 400);
        for (const a of entradaAcoes) {
          const acao = Number.isInteger(a?.acao) && a.acao >= 1 &&
            a.acao <= 40 ? a.acao : null;
          const st = a?.stars === null || a?.stars === undefined
            ? null : stars(a.stars);
          const comment = typeof a?.comment === 'string'
            ? a.comment.trim() : '';
          const semNota = a?.semNota === true || a?.naoEntendi === true;
          if ((a?.semNota !== undefined && typeof a.semNota !== 'boolean') ||
              (a?.naoEntendi !== undefined && typeof a.naoEntendi !== 'boolean'))
            return json({ error: 'Ação inválida (semNota deve ser sim/não).' }, 400);
          if (!acao || (a.stars != null && !st) || comment.length > 2000 ||
              (semNota && st))
            return json({ error: 'Ação inválida: estrela 1 a 5 OU não entendi / sem nota, nunca os dois.' }, 400);
          if (st || comment || semNota) acoesFb.push({ acao,
            stars: semNota ? null : st, semNota, naoEntendi: semNota,
            tipo: semNota ? 'duvida-sem-nota' : 'estrela',
            trainsNetwork: false, comment,
            scaleVersion: !semNota && st ? ESCALA_UNIFICADA : null,
            scaleLabel: !semNota && st ? escalaLabel(st) : null,
            ordem: typeof a.ordem === 'string' ? text(a.ordem, 200) : null });
        }
        const sol = body.solucao && typeof body.solucao === 'object'
          ? body.solucao : {};
        const solucao = {
          gol: sol.gol === true,
          lances: Number.isInteger(sol.lances) ? Math.min(9, Math.max(0, sol.lances)) : null,
          passes: Number.isInteger(sol.passes) ? Math.min(99, Math.max(0, sol.passes)) : null,
          movimentos: Number.isInteger(sol.movimentos) ? Math.min(99, Math.max(0, sol.movimentos)) : null,
          thorNota: Number.isFinite(sol.thorNota)
            ? Math.min(2000, Math.max(0, Math.round(sol.thorNota))) : null,
          ordens: (Array.isArray(sol.ordens) ? sol.ordens : [])
            .slice(0, 40).map(o => text(String(o), 200)).filter(Boolean) };
        const existing = (await thorDesafioFeedbacks())
          .filter(r => r.date === date && r.desafio === desafio);
        const revision = existing.length + 1;
        const alternativa = typeof body.alternativa === 'string'
          ? body.alternativa.trim().slice(0, 2000) : '';
        const previousFb = existing.at(-1) || null;
        // Jogadores azul/vermelho (opcional, parcial): so o marcado
        // entra; branco nunca vira nota. Reusa a limpeza da bifurcacao.
        // Cliente novo manda blueTotal e playerRatings:[]: a
        // avaliação complexa por jogador sai da solução. Cliente
        // antigo sem blueTotal preserva o que já existia.
        const playerRatings = body.blueTotal !== undefined
          ? []
          : body.playerRatings === undefined
            ? (previousFb?.playerRatings || [])
            : cleanBifurcationExtras({ playerRatings: body.playerRatings }).playerRatings;
        if (body.blueTotal === undefined)
          blueTotal = previousFb?.blueTotal || null;
        if (body.blueRealism === undefined)
          blueRealism = previousFb?.blueRealism || null;
        const retrucadaFinal = body.retrucada === undefined
          ? (previousFb?.retrucada || '') : retrucada;
        // Resposta do jojos a opiniao dele, um toque, sem retrucar:
        // Concordo/Concordo em parte/Discordo/Nao entendi + chips de
        // motivo gerados da cena. Reflexao das 04:00, nao treina direto.
        const OPINIAO_VEREDITOS = new Set(['concordo','concordo_parte','discordo','nao_entendi']);
        const OPINIAO_MOTIVOS = new Set(['azul_realista','faltou_parede','parede_boa',
          'gk_azul_mal','passe_cortado','faltou_x','boa_ideia_execucao_ruim',
          'passe_sem_sentido','timing']);
        let opiniaoResposta = previousFb?.opiniaoResposta || null;
        if (body.opiniaoResposta !== undefined) {
          const o = body.opiniaoResposta;
          if (!o || typeof o !== 'object' || Array.isArray(o) ||
              !OPINIAO_VEREDITOS.has(o.veredito) ||
              !Array.isArray(o.motivos || []) ||
              (o.motivos || []).some(m => !OPINIAO_MOTIVOS.has(m)))
            return json({ error: 'opiniaoResposta inválida.' }, 400);
          opiniaoResposta = { veredito: o.veredito,
            motivos: [...new Set(o.motivos || [])].slice(0, 9),
            trainsNetwork: false, recordedAt: new Date().toISOString() };
        }
        const record = { kind: 'thor-desafio', date, desafio,
          antecipado: date > todaySaoPaulo(),
          desafioVersao: diaAtual._versao || 1,
          avaliadoAntesDoResultado: revision === 1,
          alternativa: alternativa || null,
          parTreino: alternativa
            ? 'adm>thor guardado pra reflexao; nao treina direto' : null,
          reviewerId: me.reviewerId, rating: ratingBucket,
          ratingValue: ratingValue || playStars,
          scaleVersion: ratingValue ? ESCALA_UNIFICADA : ESCALA_ANTIGA,
          scaleLabel: ratingValue ? ESCALA_SOLUCAO_LABEL[ratingValue] : null,
          stars: playStars, retrucada: retrucadaFinal + momentosTexto(cleanMomentos(body.momentos)),
          momentos: cleanMomentos(body.momentos),
          blueRealism, blueTotal, playerRatings, acoes: acoesFb, solucao, revision,
          feedbackReaction: cleanFeedbackReaction(body.feedbackReaction),
          opiniaoResposta,
          recordedAt: new Date().toISOString(),
          note: 'Só adm respondeu; recibo relido do servidor. Entra na ' +
            'reflexão dele, não treina a rede (sem par A/B).' };
        const recordKey = 'thor-desafio-feedback/' + date +
          '-' + desafio + '-' + String(revision).padStart(4, '0') + '.json';
        const ok = await store.setNew(recordKey, record);
        if (!ok) return json({ error: 'Conflito, tenta de novo.' }, 409);
        // Recibo do servidor: rele a gravacao antes de confirmar.
        const relido = await store.get(recordKey);
        const receipt = { confirmed: !!relido && relido.revision === revision &&
            (relido.opiniaoResposta?.veredito || null) ===
              (opiniaoResposta?.veredito || null),
          revision, veredito: opiniaoResposta?.veredito || null,
          motivos: opiniaoResposta?.motivos || [] };
        if (!receipt.confirmed)
          return json({ error: 'Gravou mas não consegui reler o recibo — confere antes de reenviar.', receipt }, 502);
        return json({ ok: true, feedback: record, receipt }, 201);
      }
      if (route === '/conexao' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm vê a conexão.' }, 403);
        const previous = await absorptionRecords();
        const absorbedReviewKeys = new Set(previous.flatMap(r => r.absorbedReviewKeys || []));
        const absorbedVoteIds = new Set(previous.flatMap(r => r.absorbedVoteIds || []));
        const absorbedReplyIds = new Set(previous.flatMap(r => r.absorbedReplyIds || []));
        const latest = new Map();
        for (const r of await allReviews()) latest.set(r.playKey + '/' + r.reviewerId, r);
        const pendReviews = [...latest.values()].filter(r =>
          !absorbedReviewKeys.has(r.playKey + '/' + r.reviewerId + '/' + r.revision));
        const pendVotes = (await bifurcationVotes()).filter(v =>
          v.trainingEligible && !v.testOnly && !v.measuredOnly &&
          !absorbedVoteIds.has(v.voteId));
        const pendReplies = (await bifurcationReplies()).filter(r =>
          !r.testOnly && !absorbedReplyIds.has(r.replyId));
        const absorbedThorDesafioKeys = new Set(previous.flatMap(r =>
          r.absorbedThorDesafioKeys || []));
        const absorbedCofreDuvidaIds = new Set(previous.flatMap(r =>
          r.absorbedCofreDuvidaIds || []));
        const cofreDuvidaFbs = [];
        for (const k of await store.list('thor-cofre-duvida-feedback/')) {
          const v = await store.get(k);
          if (v && !absorbedCofreDuvidaIds.has(v.feedbackId)) cofreDuvidaFbs.push(v); }
        const pendThorDesafios = (await thorDesafioLatest()).filter(r =>
          !absorbedThorDesafioKeys.has(thorDesafioKey(r)));
        const dias = [...new Set([...pendReviews.map(r => dateSaoPauloOf(r.recordedAt)),
          ...pendVotes.map(v => v.date), ...pendReplies.map(r => r.date),
          ...pendThorDesafios.map(r => r.date)]
          .filter(Boolean))].sort();
        const diaryKeys = await store.list('thor-diary/');
        return json({ ok: true, conectado: true, schedule: THOR_SCHEDULE,
          pendenteProximaAbsorcao: { reviews: pendReviews.length,
            bifurcationVotes: pendVotes.length, replies: pendReplies.length,
            thorDesafios: pendThorDesafios.length,
            dias, diaMaisAntigo: dias[0] || null },
          ultimaAbsorcao: previous.at(-1) ? { date: previous.at(-1).date,
            absorbedAt: previous.at(-1).absorbedAt,
            counts: previous.at(-1).counts } : null,
          cofre: { ...cofreStats(decidirCofre(await cofreEntries())), decisao: resumoDecisaoCofre(await cofreEntries()) },
          opinioesNaFilaNeural: (await pendingNeuralOpinions()).length,
          modeloAtivo: (await activeModel())?.versionLabel || 'base',
          diarios: diaryKeys.length,
          note: 'Resposta do site entra aqui e espera a absorção das ' +
            '04:00 (backlog inteiro, sem expirar).' });
      }
      if (route === '/absorption' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê o diário de aprendizado.' }, 403);
        let records;
        try { records = await absorptionRecords(); }
        catch (e) {
          // Store fora/token: degrada honesto (diário vazio + aviso no
          // payload), nunca 400 seco no console da tela de Modelos.
          console.error('absorption store indisponivel', e?.message || e);
          return json({ schedule: '04:00 America/Sao_Paulo', note: ABSORPTION_NOTE,
            diary: [], absorptions: [], latestCandidate: null, degraded: true,
            error: 'Store de absorção indisponível agora: ' + String(e?.message || e) });
        }
        // Diário refeito no rerun (thor-diary/*-rerun-*) manda na tela:
        // é a versão bonita, com a cabeça de agora. Registro antigo
        // continua no store, mas texto velho de candidato/aprovação
        // nunca mais aparece — ele transcende sozinho.
        const refeitos = new Map();
        for (const k of await store.list('thor-diary/').catch(() => [])) {
          if (!k.includes('-rerun-')) continue;
          const d0 = await store.get(k).catch(() => null);
          if (d0?.date && (!refeitos.get(d0.date) ||
              String(d0.writtenAt) > String(refeitos.get(d0.date).writtenAt)))
            refeitos.set(d0.date, d0);
        }
        const limpaLinha = l => /candidato|aprovação do João|modelo ativo só muda/i.test(l)
          ? 'Transcendi sozinho: minha cabeça ativa muda sem aprovação ' +
            'de ninguém. Rollback manual continua, se eu fizer muita bosta.'
          : l;
        const arr = v => Array.isArray(v) ? v : [];
        const diaryAbsorcao = records.map(r => {
          const refeito = refeitos.get(r.rerun?.date || r.diary?.date);
          const lessons = [...new Set(arr(r.diary?.lessons).map(l => humanizaLinhaDiario(limpaLinha(String(l)))) )];
          if (!refeito) return { ...(r.diary && typeof r.diary === 'object' ? r.diary : {}), lessons };
          const [yy, mm, dd] = refeito.date.split('-');
          return { date: refeito.date,
            title: dd + '/' + mm + '/' + yy +
              ' — diário refeito, com a cabeça de agora',
            lessons: [...new Set([...arr(refeito.lines).map(l => humanizaLinhaDiario(String(l))), ...lessons])],
            sections: (() => { const seen = new Set();
              return arr(r.diary?.sections).map(sec => ({ ...sec,
                lines: arr(sec?.lines).filter(l => !seen.has(l) && seen.add(l)) }))
                .filter(sec => sec.lines.length); })(),
            avaliadores: arr(r.diary?.avaliadores) };
        });
        // Fonte unica: absorcao + thor-diary fundidos; hoje refeito entra
        // mesmo sem absorcao de hoje (era o dia 28 sumindo).
        const porData = new Map(diaryAbsorcao.map(e => [e.date, e]));
        for (const k of await store.list('thor-diary/').catch(() => [])) {
          const d0 = await store.get(k).catch(() => null);
          if (!d0?.date) continue;
          const cur = porData.get(d0.date);
          if (!cur || String(d0.writtenAt) > String(cur.writtenAt || '')) {
            const [yy, mm, dd] = d0.date.split('-');
            porData.set(d0.date, { ...(cur || {}), date: d0.date,
              writtenAt: d0.writtenAt, fonteUnica: true,
              title: dd + '/' + mm + '/' + yy + ' — diário de hoje (refeito, cabeça de agora)',
              lessons: [...new Set([...arr(d0.lines).map(l => humanizaLinhaDiario(String(l))),
                ...arr(cur?.lessons)])],
              sections: [
                ...(arr(d0.lines).length ? [{ title: 'Minha reflexão',
                  lines: arr(d0.lines).map(l => humanizaLinhaDiario(String(l))) }] : []),
                ...arr(cur?.sections).filter(sec => sec.title !== 'Minha reflexão')],
              avaliadores: arr(cur?.avaliadores) });
          }
        }
        const diary = [...porData.values()]
          .sort((a, b) => String(b.date).localeCompare(String(a.date)));
        const jogInfoAbs = await jogadoresNotadosInfo().catch(() => ({ lista: [], fonte: '' }));
        return json({ schedule: '04:00 America/Sao_Paulo', note: ABSORPTION_NOTE,
          fonteUnica: true, diary, absorptions: records,
          jogadoresNotados: jogInfoAbs.lista,
          jogadoresNotadosClasses: jogInfoAbs.classes,
          jogadoresNotadosFonte: jogInfoAbs.fonte,
          jogadoresNotadosRessalva: 'Nick como aparece no replay: pode repetir ou ser de outro. Só adm.',
          latestCandidate: records.at(-1)?.candidate || null });
      }
      if (route === '/absorption/run' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) roda a absorção.' }, 403);
        // Lock: timer 04:00 + rerun manual ao mesmo tempo não podem
        // treinar/apagar cofre em paralelo (opinião se perdia no conflito).
        const LOCK_KEY = 'thor-locks/absorption.json';
        const absBody0 = await request.json().catch(() => ({}));
        const lockAtual = await store.get(LOCK_KEY);
        const lockIdade = lockAtual ? Date.now() - Date.parse(lockAtual.at || 0) : Infinity;
        // Trava presa de rodada que quebrou: lock velho/invalido expira
        // e recupera sem apagar backlog. forceUnlock (so adm) destrava
        // na hora depois de conferir o log, declarado na resposta.
        const lockPreso = lockAtual && (!Number.isFinite(lockIdade) || lockIdade >= 600000);
        if (lockAtual && !lockPreso && absBody0.forceUnlock !== true)
          return json({ error: 'Absorção já rodando; espera terminar.', lockAgeMs: lockIdade }, 409);
        if (lockAtual) await store.delete(LOCK_KEY);
        const lockId = me.reviewerId + '-' + Date.now();
        if (!await store.setNew(LOCK_KEY, { at: new Date().toISOString(), by: me.reviewerId, lockId,
            recuperouLockPreso: !!lockPreso, forceUnlock: absBody0.forceUnlock === true }))
          return json({ error: 'Absorção já rodando; espera terminar.' }, 409);
        const releaseLock = async () => {
          const atual = await store.get(LOCK_KEY).catch(() => null);
          if (!atual || atual.lockId === lockId) await store.delete(LOCK_KEY);
        };
        try {
        // Rerun (ex.: hoje 13:00 reler ontem): força releitura do feedback
        // da data + refaz o diário dela, SEM recriar avaliação/bifurcação
        // e SEM reset (warm start, histórico append-only). Sem rerunDate
        // é a absorção normal das 04:00 — que lê TODO o backlog pendente:
        // dia sem resposta não expira; se responderem tudo de uma vez,
        // entra tudo na próxima 04:00, nada fica pra trás.
        const absBody = absBody0;
        const rerunDate = absBody.rerun === true ? yesterdaySaoPaulo()
          : (typeof absBody.rerunDate === 'string' &&
             /^\d{4}-\d{2}-\d{2}$/.test(absBody.rerunDate)
             ? absBody.rerunDate : null);
        if (rerunDate && rerunDate > todaySaoPaulo())
          return json({ error: 'Rerun não lê o futuro.' }, 400);
        const setsAntes = { bifurcacoes: (await store.list('bifurcations/')).length,
          avaliacoes: (await store.list('plays/')).length };
        const previous = await absorptionRecords();
        const absorbedReviewKeys = new Set(previous.flatMap(r => r.absorbedReviewKeys || []));
        const absorbedVoteIds = new Set(previous.flatMap(r => r.absorbedVoteIds || []));
        const absorbedReplyIds = new Set(previous.flatMap(r => r.absorbedReplyIds || []));
        const reviews = await allReviews();
        const latestByPlayReviewer = new Map();
        for (const r of reviews) latestByPlayReviewer.set(r.playKey + '/' + r.reviewerId, r);
        const reviewKey = r => r.playKey + '/' + r.reviewerId + '/' + r.revision;
        const backlogReviews = [...latestByPlayReviewer.values()]
          .filter(r => !absorbedReviewKeys.has(reviewKey(r)));
        const votes = await bifurcationVotes();
        const backlogVotes = votes.filter(v => v.trainingEligible && !v.testOnly &&
          !v.measuredOnly && !absorbedVoteIds.has(v.voteId));
        const allReplies0 = await bifurcationReplies();
        const backlogReplies = allReplies0
          .filter(r => !r.testOnly && !absorbedReplyIds.has(r.replyId));
        const absorbedThorDesafioKeys = new Set(previous.flatMap(r =>
          r.absorbedThorDesafioKeys || []));
        const allThorDesafios = await thorDesafioLatest();
        const backlogThorDesafios = allThorDesafios.filter(r =>
          !absorbedThorDesafioKeys.has(thorDesafioKey(r)));
        // Feedback das duvidas do cofre no escopo da absorcao (bug
        // 29/12: so existia em /conexao e quebrava as 04:00).
        const absorbedCofreDuvidaIds = new Set(previous.flatMap(r =>
          r.absorbedCofreDuvidaIds || []));
        const cofreDuvidaFbs = [];
        const cofreIdsRerun = new Set(previous.filter(r => r.date === rerunDate)
          .flatMap(r => r.absorbedCofreDuvidaIds || []));
        for (const k of await store.list('thor-cofre-duvida-feedback/')) {
          const v = await store.get(k);
          if (v && v.feedbackId && (!absorbedCofreDuvidaIds.has(v.feedbackId) ||
              cofreIdsRerun.has(v.feedbackId)))
            cofreDuvidaFbs.push(v);
        }
        // Backlog pendente das 04:00: tudo que nunca foi absorvido, de
        // qualquer dia (sem corte de data). Rerun soma a releitura da
        // data pedida mesmo se já absorvida, sem duplicar contagem.
        const absorbedDificuldadeKeys = new Set(previous.flatMap(r =>
          r.absorbedDificuldadeKeys || []));
        const dificuldadeNovas = [];
        for (const k of await store.list('dificuldade/')) {
          if (absorbedDificuldadeKeys.has(k)) continue;
          const v = await store.get(k).catch(() => null);
          if (v && Number.isInteger(v.stars))
            dificuldadeNovas.push({ key: k, ...v });
        }
        const dificuldadePorDesafio = (() => {
          const porId = new Map();
          for (const r of dificuldadeNovas) {
            const id = r.desafioId || 'sem-id';
            const g = porId.get(id) || { desafioId: id, total: 0, soma: 0,
              contextos: {} };
            g.total++; g.soma += r.stars;
            g.contextos[r.contexto || 'desafio'] =
              (g.contextos[r.contexto || 'desafio'] || 0) + 1;
            porId.set(id, g);
          }
          return [...porId.values()].map(g => ({ desafioId: g.desafioId,
            total: g.total, media: g.soma / g.total, contextos: g.contextos }))
            .sort((a, b) => b.total - a.total);
        })();
        const backlogDays = [...new Set([
          ...backlogReviews.map(r => dateSaoPauloOf(r.recordedAt)),
          ...backlogVotes.map(v => v.date),
          ...backlogReplies.map(r => r.date),
          ...backlogThorDesafios.map(r => r.date)].filter(Boolean))].sort();
        const backlog = { reviews: backlogReviews.length,
          bifurcationVotes: backlogVotes.length, replies: backlogReplies.length,
          thorDesafios: backlogThorDesafios.length, cofreDuvidas: cofreDuvidaFbs.length,
          dias: backlogDays, diaMaisAntigo: backlogDays[0] || null,
          note: 'Às 04:00 lê TODO o backlog pendente, sem corte de data: ' +
            'dia sem resposta não expira e quem responde tudo de uma vez ' +
            'entra tudo na próxima absorção.' };
        const unionBy = (a, b, key) => [...new Map(
          [...a, ...b].map(x => [key(x), x])).values()];
        const newReviews = rerunDate ? unionBy(backlogReviews,
          [...latestByPlayReviewer.values()].filter(r =>
            dateSaoPauloOf(r.recordedAt) === rerunDate), reviewKey)
          : backlogReviews;
        const newVotes = rerunDate ? unionBy(backlogVotes,
          votes.filter(v => v.trainingEligible && !v.testOnly &&
            !v.measuredOnly && v.date === rerunDate), v => v.voteId)
          : backlogVotes;
        const absorbedReceiptVoteIds = new Set(previous.flatMap(
          r => r.absorbedReceiptVoteIds || []));
        const backlogReceiptVotes = votes.filter(v => !v.testOnly &&
          v.comment?.trim() && !absorbedReceiptVoteIds.has(v.voteId) &&
          !absorbedVoteIds.has(v.voteId) &&
          ('bothHaveError' in v || 'objective' in v || v.choice === 'nenhuma'));
        const receiptVotes = unionBy(newVotes, backlogReceiptVotes,
          v => v.voteId);
        const newReplies = rerunDate ? unionBy(backlogReplies,
          allReplies0.filter(r => !r.testOnly && r.date === rerunDate),
          r => r.replyId) : backlogReplies;
        const newThorDesafios = rerunDate ? unionBy(backlogThorDesafios,
          allThorDesafios.filter(r => r.date === rerunDate),
          thorDesafioKey) : backlogThorDesafios;
        const reviewedKeys0 = new Set(previous.flatMap(r => r.reviewedKeys || []));
        const hasUnreviewed = votes.some(v => v.comment?.trim() &&
          !reviewedKeys0.has('vote:' + v.voteId));
        // Cofre revisa às 04:00 com ou sem feedback novo (1x/dia): sem
        // voto novo ele relê as jogadas guardadas com a cabeça atual.
        const cofreBefore = await cofreEntries();
        const today0 = todaySaoPaulo();
        const cofreReviewedToday = previous.some(r =>
          r.date === today0 && r.cofre?.reviewed === true);
        // Cofre vazio mas com lance marcado pra semear: roda mesmo sem
        // feedback, senão o cofre nunca nasce.
        let hasSeedable = false;
        if (!cofreBefore.length) {
          for (const k of await store.list('bifurcations/')) {
            const set = await store.get(k);
            if (set && !isLegacyBifurcationSet(set) &&
                (set.items || []).some(i => i.selectionMode === 'duvida'))
              { hasSeedable = true; break; }
          }
        }
        // Opinião dele na fila da neural também acorda a absorção:
        // sem isso ela esperaria voto novo pra entrar na cabeça dele.
        const hasPendingOpinions = (await pendingNeuralOpinions()).length > 0;
        const absorbedConfirmKeys0 = new Set(previous.flatMap(
          r => r.absorbedInboxConfirmIds || []));
        const hasPendingConfirms = (await store.list('inbox-confirm/'))
          .some(k => !absorbedConfirmKeys0.has(k));
        // Anexo de trecho: depois da reflexao apaga print/frames e
        // guarda so resumo leve (tempo/amostras/bola inicio-fim/
        // posicoes finais/texto lido). So registro JA absorvido
        // (anterior ou desta rodada); pendente nunca e tocado.
        const idsAnexoAbsorvidos = {
          reviews: new Set([...absorbedReviewKeys, ...newReviews.map(reviewKey)]),
          votes: new Set([...absorbedVoteIds,
            ...previous.flatMap(r => r.absorbedReceiptVoteIds || []),
            ...receiptVotes.map(v => v.voteId)]),
          replies: new Set([...absorbedReplyIds, ...newReplies.map(r => r.replyId)]),
          desafios: new Set([...absorbedThorDesafioKeys,
            ...newThorDesafios.map(thorDesafioKey)]),
          cofre: new Set([...previous.flatMap(r => r.absorbedCofreDuvidaIds || []),
            ...cofreDuvidaFbs.map(f => f.feedbackId)]) };
        const limparAnexosAbsorvidos = async () => {
          let registros = 0, anexos = 0;
          const varrer = async (prefix, idDe, ids, transformar) => {
            for (const k of await store.list(prefix)) {
              let r; try { r = await store.get(k); } catch { continue; }
              if (!r || !ids.has(idDe(r))) continue;
              const limpo = transformar ? transformar(r)
                : (temAnexoPesado(r.momentos)
                  ? { ...r, momentos: resumirMomentosAposReflexao(r.momentos) } : null);
              if (!limpo) continue;
              const pesados = transformar ? limpo._pesados || 0
                : (r.momentos || []).filter(m => m?.print || m?.frames?.length).length;
              delete limpo._pesados;
              await store.delete(k);
              if (await store.setNew(k, limpo)) { registros++; anexos += pesados; }
              else await store.setNew(k, r); // restaura se reescrever falhar
            }
          };
          await varrer('reviews/', r => r.playKey + '/' + r.reviewerId + '/' + r.revision, idsAnexoAbsorvidos.reviews);
          await varrer('bifurcation-votes/', v => v.voteId, idsAnexoAbsorvidos.votes);
          await varrer('bifurcation-replies/', r => r.replyId, idsAnexoAbsorvidos.replies);
          await varrer('review-replies/', r => r.replyId, idsAnexoAbsorvidos.replies);
          await varrer('thor-desafio-feedback/', thorDesafioKey, idsAnexoAbsorvidos.desafios);
          await varrer('thor-cofre-duvida-feedback/', f => f.feedbackId, idsAnexoAbsorvidos.cofre);
          // Resumo da bifurcacao duplica o anexo nas choices: limpa
          // junto quando o voto daquele dia/avaliador ja foi absorvido.
          const summariesAbsorvidos = new Set(votes
            .filter(v => idsAnexoAbsorvidos.votes.has(v.voteId))
            .map(v => v.date + '/' + v.reviewerId));
          await varrer('bifurcation-summaries/', r => r.date + '/' + r.reviewerId,
            summariesAbsorvidos, r => {
              if (!(r.choices || []).some(c => temAnexoPesado(c.momentos))) return null;
              return { ...r, _pesados: (r.choices || []).reduce((t, c) =>
                  t + (c.momentos || []).filter(m => m?.print || m?.frames?.length).length, 0),
                choices: (r.choices || []).map(c => ({ ...c,
                  momentos: resumirMomentosAposReflexao(c.momentos) })) };
            });
          return { registros, anexos,
            note: 'print/frames do anexo de trecho apagados depois da reflexao; resumo tempo/posicao guardado' };
        };
        if (!rerunDate && !newReviews.length && !newVotes.length && !newReplies.length &&
            !newThorDesafios.length && !cofreDuvidaFbs.length && !hasPendingConfirms &&
            !dificuldadeNovas.length &&
            !hasUnreviewed && !hasPendingOpinions &&
            ((!cofreBefore.length && !hasSeedable) || cofreReviewedToday)) {
          const anexosTrechoApagados = await limparAnexosAbsorvidos();
          await releaseLock();
          return json({ ok: true, created: false, anexosTrechoApagados,
            message: 'Nada novo pra absorver e cofre já revisto hoje; transcendência de hoje já feita ou 0%, diário sem duplicar.',
            transcendence: { transcended: false, percent: 0, semAprovacao: true },
            cofre: { ...cofreStats(decidirCofre(cofreBefore)), decisao: resumoDecisaoCofre(cofreBefore) },
            latestCandidate: previous.at(-1)?.candidate || null }); }
        const themeCounts = {}, aspectCounts = {}, ratingCounts = {};
        let starsSum = 0;
        for (const r of newReviews) {
          ratingCounts[r.rating] = (ratingCounts[r.rating] || 0) + 1;
          starsSum += r.stars || 0;
          for (const [aspect, value] of Object.entries(r.aspects || {})) {
            aspectCounts[aspect] = aspectCounts[aspect] || {};
            aspectCounts[aspect][value] = (aspectCounts[aspect][value] || 0) + 1;
          }
          for (const o of r.interpretation?.observations || [])
            themeCounts[o.topic] = (themeCounts[o.topic] || 0) + 1;
        }
        const byCategory = {};
        for (const v of newVotes) {
          byCategory[v.category] = byCategory[v.category] || { votes: 0, thorMatch: 0 };
          byCategory[v.category].votes++;
          if (v.choice === v.thorPreferred) byCategory[v.category].thorMatch++;
        }
        // Totais por chave única: reler no rerun não conta duas vezes.
        const totalReviews = new Set([...absorbedReviewKeys,
          ...newReviews.map(reviewKey)]).size;
        const totalVotes = new Set([...absorbedVoteIds,
          ...newVotes.map(v => v.voteId)]).size;
        const date = todaySaoPaulo();
        const [y, m, d] = date.split('-');
        const topThemes = Object.entries(themeCounts).sort((a, b) => b[1] - a[1]).slice(0, 5)
          .map(([topic, count]) => topic + ' (' + count + 'x)');
        // Diário em fala normal: o que entrou, onde concordou/divergiu e
        // o que os comentários ensinaram — sem fingir aprendizado medido.
        const commentText = [...newReviews, ...newVotes, ...newReplies,
          ...newThorDesafios, ...cofreDuvidaFbs]
          .map(x => String(x.comment || x.text || x.texto || x.retrucada || '') + ' ' + String(x.blueRealism?.comment || '') +
            ' ' + (x.lances || []).map(l => l.comment || '').join(' '))
          .join(' \n').toLowerCase();
        const mechThemes = [
          [/fake|finta|engano/, 'fake shot/finta'],
          [/parede|tabela na parede/, 'drible/tabela na parede'],
          [/trave/, 'bola na trave'],
          [/extra|extrapolat/, 'extrapolation (extra 200)'],
          [/faltou o x|dar o x|apertar o x/, 'faltou o x (botão de chute)'],
          [/contra[- ]?ataque/, 'contra-ataque'],
          [/cobertura|cobrir/, 'cobertura'],
          [/press[aã]o|pressiona/, 'pressão'],
          [/goleiro|\bgk\b/, 'posicionamento do GK'],
          [/volante|\bvl\b/, 'função do VL'],
          [/piv[oô]|\bpv\b/, 'função do PV']
        ].filter(([re]) => re.test(commentText)).map(([, label]) => label);
        const lessons = [];
        if (newReviews.length) lessons.push('Absorvi ' + newReviews.length +
          ' avaliação(ões) humana(s), nota média ' +
          (starsSum / newReviews.length).toFixed(1) + '/5' +
          (topThemes.length ? '. O que mais me ensinaram: ' + topThemes.join(', ') : '') + '.');
        if (newVotes.length) {
          const match = newVotes.filter(v => v.choice === v.thorPreferred).length;
          lessons.push('Nas bifurcações, concordaram comigo em ' + match + ' de ' +
            newVotes.length + ' (' + Object.entries(byCategory)
              .map(([c, g]) => c.replace('_', ' ') + ' ' + g.thorMatch + '/' + g.votes)
              .join(', ') + '). Onde divergiram, o comentário de vocês pesa mais que minha nota.');
        }
        if (mechThemes.length) lessons.push('Nos comentários apareceu: ' +
          mechThemes.join(', ') + '. Fake shot e uso de cliente/OS eu não consigo ' +
          'confirmar pelo replay — guardo como ensino de vocês, não como fato medido.');
        if (newThorDesafios.length) {
          const media = newThorDesafios.reduce((t, r) => t + (r.stars || 0), 0) /
            newThorDesafios.length;
          const gols = newThorDesafios.filter(r => r.solucao?.gol).length;
          lessons.push('Nos desafios do dia, o jojos viu minha solução ' +
            'lance a lance e me deu ' + media.toFixed(1) + '/5 (' +
            newThorDesafios.map(r => r.scaleVersion === ESCALA_UNIFICADA
              ? (r.scaleLabel || ESCALA_SOLUCAO_LABEL[r.ratingValue || r.stars])
              : 'escala antiga').join(', ') + ') em ' +
            newThorDesafios.length + ' desafio(s) (achei gol em ' + gols +
            ' deles). A retrucada dele entra na minha reflexão igual ' +
            'avaliação humana — sem recibo, e sem treinar a rede, ' +
            'porque não tem par A/B. Só eu mexo o vermelho; se a ' +
            'escolha foi burra, foi minha.');
          for (const r of newThorDesafios.filter(x => x.retrucada?.trim())
            .slice(0, 3))
            lessons.push('Desafio ' + r.desafio + ' de ' + r.date +
              ' (' + r.stars + '/5' + (r.scaleLabel ? ' · ' + r.scaleLabel : '') + '): o jojos retrucou — “' +
              citarTrechoThor(r.retrucada, 320) + '”. Guardo pra ' +
              'refletir, não vira verdade sozinho.');
          // Ação a ação (#1, #2...): estrela e comentário do jojos em
          // cada ordem da minha solução — falo no nome dele.
          for (const r of newThorDesafios) {
            const lista = r.acoes || (r.lances || []).map(l =>
              ({ acao: l.lance, stars: l.stars, comment: l.comment }));
            for (const a of lista.slice(0, 40)) {
              const semNota = a.semNota === true || a.naoEntendi === true;
              if (!a.stars && !a.comment && !semNota) continue;
              lessons.push('Desafio ' + r.desafio + ' de ' + r.date +
                (a.ordem ? ', quando ' + falaHumanaOrdem(a.ordem) : '') +
                (semNota
                  ? ': o jojos marcou não entendi / sem nota nesta ação' +
                    (a.comment ? ' e perguntou/escreveu — “' +
                      citarTrechoThor(a.comment, 320) + '”' : '') +
                    '. Trato como dúvida/pergunta pra reflexão e pra ' +
                    'explicar melhor minha ideia; sem nota inventada e ' +
                    'sem treinar a rede direto.'
                  : ': o jojos me deu ' +
                    (a.stars ? a.stars + '/5 · ' + (a.scaleLabel || escalaLabel(a.stars)) : 'sem estrela') +
                    (a.comment ? ' e escreveu — “' +
                      citarTrechoThor(a.comment, 320) + '”' : '') +
                    '. Reflito sobre essa ação, não vira verdade sozinho.'));
            }
          }
          for (const r of newThorDesafios.filter(x => x.blueTotal)) {
            const b = r.blueTotal;
            lessons.push('Desafio ' + r.desafio + ' de ' + r.date +
              ', time azul no total: ' +
              (b.naoSei ? 'o jojos marcou não sei' : b.stars ? 'o jojos deu ' + b.stars + '/5 · ' + (b.scaleLabel || escalaLabel(b.stars)) : 'sem nota total') +
              (b.comment ? '. Sobre GK/VL/PV azul ele escreveu — “' + citarTrechoThor(b.comment, 500) + '”' : '') +
              '. Reflito sobre como ler o azul como time, sem nota inventada e sem treinar a rede direto.');
          }
          for (const r of newThorDesafios.filter(x => !x.blueTotal && (x.playerRatings || []).length)) {
            const rotBest = { 'cobriu-bem': 'cobriu bem', 'passe-certo': 'passe certo',
              'pressionou': 'pressionou', 'posicionou-bem': 'posicionou bem',
              'ganhou-corpo': 'ganhou o corpo', 'decidiu-rapido': 'decidiu rápido' };
            const rotErro = { posicao: 'posição', tempo: 'tempo', execucao: 'execução', escolha: 'escolha' };
            lessons.push('Desafio ' + r.desafio + ' de ' + r.date +
              ', jogadores que o jojos avaliou (só os marcados, branco é branco): ' +
              r.playerRatings.map(pr => (pr.label || pr.playerKey) + ' ' +
                (pr.naoSeiAvaliar ? 'não sei avaliar' : pr.stars ? pr.stars + '/5' : 'sem nota') +
                ((pr.best || []).length ? ', melhor: ' + pr.best.map(v => rotBest[v] || v).join('/') : '') +
                (pr.mainError ? ', erro principal: ' + (rotErro[pr.mainError] || pr.mainError) : '')).join('; ') +
              '. Reflito sobre azul e vermelho sem inventar nota de quem ficou em branco e sem treinar a rede direto.');
          }
          for (const r of newThorDesafios.filter(x => x.blueRealism)) {
            const b = r.blueRealism;
            const rot = v => v === 'realista' ? 'realista'
              : v === 'nao_faria_assim' ? 'não faria assim'
              : v === 'nao_sei' ? 'não sei' : 'sem opinião';
            lessons.push('Desafio ' + r.desafio + ' de ' + r.date +
              ', o azul foi real? GK azul: ' + rot(b.gk) +
              '; VL azul: ' + rot(b.vl) + '; PV azul: ' + rot(b.pv) +
              (b.comment ? '. O jojos escreveu — “' +
                b.comment.trim().slice(0, 280) + '”' : '') +
              '. Isto é marca de defesa/caso de teste: reflito sobre ' +
              'como ler o azul e guardo o caso, sem treinar a rede ' +
              'direto e sem mudar o azul sozinho.');
          }
        }
        // Correção/confirmação do inbox: ele LÊ na absorção e reflete,
        // comparando interpretação antiga x esclarecimento corrigido.
        // Sim = leitura conferida apenas (entendimento): nunca voto
        // novo, nunca treino tático, nunca prova sobre a jogada.
        // Correção é esclarecimento posterior datado, separado: não
        // sobrescreve comentário original nem nota. Avaliador é
        // autoridade sobre o que quis dizer, não verdade tática:
        // o THOR reflete e pode discordar. Silêncio nunca é sim.
        let absorbedInboxConfirmIds = [];
        {
          const absorbedConfirmIds = new Set(previous.flatMap(
            r => r.absorbedInboxConfirmIds || []));
          const confirms = [];
          for (const k of await store.list('inbox-confirm/')) {
            const c = await store.get(k);
            if (c && !absorbedConfirmIds.has(c.confirmId || k))
              confirms.push({ ...c, _key: k });
          }
          absorbedInboxConfirmIds = confirms.map(c => c._key);
          const nomes = await reviewerNames();
          const reciboPorId = new Map();
          for (const k of await store.list('inbox/')) {
            try { const r0 = await store.get(k);
              if (r0?.receiptId) reciboPorId.set(r0.receiptId, r0); } catch {}
          }
          for (const c of confirms.slice(0, 20)) {
            const quem = nomes[c.reviewerId] || c.reviewerId;
            const recibo = reciboPorId.get(c.receiptId) || {};
            const antiga = recibo.interpretacao ||
              recibo.comentarioOriginal || recibo.minha?.comment || '';
            lessons.push(c.answer === 'sim'
              ? 'Inbox: o ' + quem + ' conferiu minha leitura' +
                (antiga ? ' — “' + String(antiga).trim() + '”' : '') +
                '. Leitura conferida apenas: não é voto novo, não ' +
                'treina a rede e não prova que a jogada estava certa ' +
                'ou errada.'
              : 'Inbox: o ' + quem + ' corrigiu minha interpretação. ' +
                'Interpretação antiga: “' + String(antiga).trim() + '”. ' +
                'Esclarecimento posterior dele (' +
                String(c.at || '').slice(0, 10) + '): “' +
                String(c.text || '').trim() + '”. Original e nota ' +
                'preservados, correção separada. Ele é autoridade ' +
                'sobre o que quis dizer, não verdade tática: reflito ' +
                'e posso discordar. Não treina a rede direto.');
          }
        }
        if (cofreDuvidaFbs.length) lessons.push('O jojos respondeu ' +
          cofreDuvidaFbs.length + ' dúvida(s) do meu cofre (' +
          cofreDuvidaFbs.map(f => f.veredito).join(', ') +
          '): li a explicação dele como reflexão sobre onde eu tava no meio, não como ordem.');
        if (newReplies.length) lessons.push('Li ' + newReplies.length +
          ' retrucada(s) de vocês depois do voto — texto entra na minha ' +
          'reflexão, não vira verdade sozinho. Posso retrucar de volta.');
        const anexosNestaRodada = [...newReviews, ...receiptVotes, ...newReplies,
          ...newThorDesafios, ...cofreDuvidaFbs]
          .reduce((t, x) => t + (x.momentos || []).filter(m => m?.print || m?.frames?.length).length, 0);
        if (anexosNestaRodada) lessons.push('Li ' + anexosNestaRodada +
          ' anexo(s) de trecho marcados (tempo + posicoes do trecho) na ' +
          'reflexao. Depois de ler, apaguei o print e os frames pra nao ' +
          'pesar e guardei so o resumo: tempo do trecho, amostras e onde ' +
          'a bola/jogadores estavam.');
        lessons.push('Hoje eu transcendo sozinho às 04:00: sem esperar ' +
          'aprovação de ninguém.');
        if (backlogDays.length > 1 || (backlogDays[0] && backlogDays[0] < todaySaoPaulo()))
          lessons.push('Li todo o backlog pendente: ' + backlog.reviews +
            ' avaliação(ões), ' + backlog.bifurcationVotes + ' voto(s), ' +
            backlog.replies + ' retrucada(s) e ' + backlog.thorDesafios +
            ' solução(ões) de desafio de ' + backlogDays.length +
            ' dia(s) (desde ' + backlog.diaMaisAntigo + '). Dia sem ' +
            'resposta não expira: responder tudo de uma vez entra tudo.');
        if (rerunDate) lessons.push('Rerun de ' + rerunDate + ': reli o ' +
          'feedback daquele dia e refiz o diário dele com a cabeça de ' +
          'agora — sem recriar avaliação/bifurcação e sem resetar nada.');
        // Revisão junto da absorção 04:00 (sem horário separado): confere
        // comentário/retrucada, veredito e lição guardada pra citar depois.
        const reviewedKeys = new Set(previous.flatMap(r => r.reviewedKeys || []));
        const allReplies = await bifurcationReplies();
        const reviewEntries = [
          ...votes.filter(v => v.comment?.trim()).map(v => ({
            key: 'vote:' + v.voteId, date: v.date, itemId: v.itemId,
            category: v.category, reviewerId: v.reviewerId, choice: v.choice,
            thorPreferred: v.thorPreferred, text: v.comment })),
          ...allReplies.filter(r => r.kind !== 'avaliacao' && r.kind !== 'jogada-salva').map(r => ({
            key: 'reply:' + r.replyId, date: r.date, itemId: r.itemId,
            category: r.category, reviewerId: r.reviewerId, choice: r.choice,
            thorPreferred: r.thorPreferred, text: r.text }))
        ].filter(e => !reviewedKeys.has(e.key) || (rerunDate && e.date === rerunDate));
        const verdicts = [];
        for (const entry of reviewEntries) {
          const set = await bifurcationSetOf(entry.date);
          const item = set?.items.find(i => i.itemId === entry.itemId) || null;
          const reading = reviewComment({ text: entry.text, choice: entry.choice,
            thorPreferred: entry.thorPreferred, item });
          const verdict = { ...entry, ...reading,
            reviewedAt: new Date().toISOString(),
            verdictLabel: reading.verdict === 'tinha_razao' ? 'tinha razão'
              : reading.verdict === 'nao_tinha_razao' ? 'não tinha razão'
              : 'não confere' };
          verdicts.push(verdict);
          await store.setNew('thor-lessons/' + entry.date + '-' + entry.itemId +
            '-' + entry.reviewerId + '-' +
            (await sha(entry.key)).slice(0, 8) + '.json', verdict);
        }
        if (verdicts.length) lessons.push('Conferi os comentários: ' +
          verdicts.map(v => v.itemId + ' — ' + v.verdictLabel + '. ' + v.reason).join(' '));
        // Quadro dos avaliadores: TODOS que falaram/votaram/retrucaram
        // neste feedback, com a opinião específica dele sobre cada um
        // (credita, briga, xinga no meme — amarrado no dado).
        const avaliadoresOpiniao = diaryEvaluatorOpinions({
          reviews: newReviews, votes: newVotes, replies: newReplies,
          verdicts, names: await reviewerNames(), date: rerunDate || date,
          memories: feedbackMemories({ votes, replies: allReplies,
            reviews: await allReviews(), lessons: await thorLessons(),
            names: await reviewerNames() }) });
        const extrasMarcados = newVotes.filter(v => v.confidenceMarked ||
          (v.playerRatings || []).length);
        if (extrasMarcados.length) {
          const confTxt = extrasMarcados.filter(v => v.confidenceMarked)
            .map(v => v.confidenceLabel).join(', ');
          const jogadoresTxt = extrasMarcados.flatMap(v => v.playerRatings || [])
            .map(pr => pr.label + (pr.naoSeiAvaliar ? ' não sei' :
              pr.stars ? ' ' + pr.stars + '/5' : '') +
              (pr.best?.length ? ' melhor: ' + pr.best.join('/') : '') +
              (pr.mainError ? ' erro: ' + pr.mainError : '')).join('; ');
          lessons.push('Extras opcionais que marcaram pra mim: ' +
            [confTxt && ('confiança: ' + confTxt), jogadoresTxt]
              .filter(Boolean).join(' · ') +
            '. Branco eu não invento nota nem confiança.');
        }
        const preferenceWeights = derivePreferenceWeights(votes);
        // Rede neural absorve o feedback: voto de treino rotula o exemplo;
        // comentário/retrucada vira peso (ênfase), veredito da revisão
        // ajusta o peso — texto nunca vira verdade sozinho. Sorteada só
        // mede o candidato pronto, nunca treina.
        const feedbackWeights = new Map();
        const allVerdicts = [...verdicts, ...(await thorLessons())];
        for (const v of votes) {
          if (!v.trainingEligible || v.measuredOnly || v.testOnly) continue;
          // Confianca so pesa quando marcada; sem marca, peso normal.
          // Sorteada nunca chega aqui (measuredOnly/testOnly fora).
          let w = (v.confidenceMarked ? (v.confidenceWeight || 1) : 1) +
            (v.comment?.trim() ? 0.5 : 0);
          const replies = allReplies.filter(r => r.date === v.date &&
            r.itemId === v.itemId && r.reviewerId === v.reviewerId);
          w += Math.min(replies.length, 2) * 0.5;
          const verdict = allVerdicts.find(x => x.date === v.date &&
            x.itemId === v.itemId && x.reviewerId === v.reviewerId);
          if (verdict?.verdict === 'tinha_razao' && v.choice !== v.thorPreferred)
            w *= 1.5;
          else if (verdict?.verdict === 'nao_tinha_razao') w *= 0.5;
          feedbackWeights.set(v.voteId, Math.round(w * 100) / 100);
        }
        // Rede preliminar (só votos) relê o cofre na revisão; a rede
        // FINAL treina depois, já com a opinião dele dos lances que
        // vão sair do cofre — antes de apagar qualquer entrada.
        const activeBefore = await activeModel();
        // Warm start treina SÓ o novo (voto novo + voto cuja retrucada
        // chegou agora); rerun/backlog relido não retreina o mesmo voto.
        const trainVoteIds = activeBefore?.neural?.weights ? new Set([
          ...backlogVotes.map(v => v.voteId),
          ...votes.filter(v => backlogReplies.some(r => r.date === v.date &&
            r.itemId === v.itemId && r.reviewerId === v.reviewerId))
            .map(v => v.voteId)]) : null;
        const neuralPreliminar = buildNeuralCandidate(votes,
          { feedbackWeights, trainVoteIds,
            initialWeights: activeBefore?.neural?.weights || null });
        // --- Cofre: semeia com os lances que ele marcou (dúvida/votados),
        // funde no teto de 200 e revisa com a cabeça nova, com ou sem
        // feedback. Feedback entra como contagem; texto de avaliador
        // nunca vai pro cofre (privacidade do adm intacta).
        const allSets = [];
        for (const k of await store.list('bifurcations/')) {
          const set = await store.get(k); if (set) allSets.push(set);
        }
        const itemByKey = new Map();
        for (const set of allSets)
          for (const item of set.items || [])
            itemByKey.set(set.date + '/' + item.itemId, { set, item });
        const feedbackByPlayId = new Map();
        const fbOf = playId => {
          if (!feedbackByPlayId.has(playId)) feedbackByPlayId.set(playId,
            { votos: 0, concordam: 0, divergem: 0, retrucadas: 0, veredito: null });
          return feedbackByPlayId.get(playId);
        };
        for (const v of votes) {
          if (v.testOnly) continue;
          const hit = itemByKey.get(v.date + '/' + v.itemId);
          if (!hit?.item.playId) continue;
          const fb = fbOf(hit.item.playId);
          fb.votos++;
          if (v.choice === 'nenhuma') fb.semEscolha = (fb.semEscolha || 0) + 1;
          else if (v.choice === v.thorPreferred) fb.concordam++;
          else fb.divergem++;
        }
        for (const r of allReplies) {
          if (r.testOnly) continue;
          const hit = itemByKey.get(r.date + '/' + r.itemId);
          if (hit?.item.playId) fbOf(hit.item.playId).retrucadas++;
        }
        for (const verdict of allVerdicts) {
          const hit = itemByKey.get(verdict.date + '/' + verdict.itemId);
          if (hit?.item.playId && verdict.verdict)
            fbOf(hit.item.playId).veredito = verdict.verdict;
        }
        const votedKeys = new Set(votes.filter(v => !v.testOnly)
          .map(v => v.date + '/' + v.itemId));
        const seedEntries = [];
        for (const set of allSets) {
          if (isLegacyBifurcationSet(set)) continue;
          for (const item of set.items || []) {
            if (item.selectionMode !== 'duvida' &&
                !votedKeys.has(set.date + '/' + item.itemId)) continue;
            const entry = cofreEntryFromItem(item, { date: set.date,
              feedback: feedbackByPlayId.get(item.playId) || null });
            if (entry) seedEntries.push(entry);
          }
        }
        const merged = mergeCofre(cofreBefore, seedEntries,
          { cap: COFRE_CAP, date });
        const activeNeuralWeights = neuralPreliminar.weights ||
          activeBefore?.neural?.weights || null;
        const cofreReview = reviewCofre(merged.entries, { date,
          neuralWeights: activeNeuralWeights, feedbackByPlayId });
        // REGRA: opinião dele entra na neural ANTES de apagar do cofre,
        // certo ou errado — removidas da revisão + teto de 200 + fila
        // do estudo. Só depois do treino (ou da fila) o delete acontece.
        const opinioesEvicted = cofreOpinionExamples(merged.evicted,
          { date }).examples;
        const opinioesPendentes = await pendingNeuralOpinions();
        const opinioesDele = [...opinioesPendentes,
          ...cofreReview.neuralOpinions.examples, ...opinioesEvicted];
        const semTreinoNovo = !!trainVoteIds && trainVoteIds.size === 0 &&
          !opinioesDele.length;
        const neuralBruta = buildNeuralCandidate(votes,
          { feedbackWeights, cofreExamples: opinioesDele, trainVoteIds,
            initialWeights: activeBefore?.neural?.weights || null });
        const neural = semTreinoNovo
          ? { ...activeBefore.neural, semRetreino: true,
              training: { ...(activeBefore.neural.training || {}),
                warmStart: true, votesUsed: 0, cofreOpinionsUsed: 0,
                semRetreino: true } }
          : neuralBruta;
        let opinioesNaFila = 0;
        // Fila só limpa DEPOIS do registro salvo (conflito não perde opinião).
        if (!neural.weights && opinioesDele.length)
          opinioesNaFila = await queueNeuralOpinions(opinioesDele);
        if (semTreinoNovo) lessons.push('Sem feedback novo pra treinar: ' +
          'não retreinei o mesmo voto no rerun, minha cabeça continua a ' +
          'mesma (transcendência 0% hoje, sem versão inventada).');
        else if (neural.weights) lessons.push('Treinei minha rede neural em ' +
          neural.training.votesUsed + ' voto(s) de treino e em ' +
          neural.training.cofreOpinionsUsed + ' opinião(ões) minha(s) de ' +
          'lance que saiu do cofre (certo ou errado, antes de apagar — ' +
          'minha visão fica na minha cabeça). Nas sorteadas, que nunca ' +
          'treinaram, a base acerta ' +
          (neural.sorteada.baseHeuristicAccuracy === null ? 'sem dados'
            : Math.round(neural.sorteada.baseHeuristicAccuracy * 100) + '%') +
          ' e o candidato com a rede ' +
          (neural.sorteada.candidateCombinedAccuracy === null ? 'sem dados'
            : Math.round(neural.sorteada.candidateCombinedAccuracy * 100) + '%') +
          ' (' + neural.sorteada.votes + ' voto(s); amostra pequena não ' +
          'prova melhora). Já virei a cabeça ativa sozinho, sem ' +
          'aprovação — rollback manual continua se eu fizer bosta.');
        else lessons.push('Rede neural ainda não treinou: ' + neural.reason +
          (opinioesNaFila ? ' Minha(s) opinião(ões) do cofre ficou(aram) ' +
            'na fila da neural (' + opinioesNaFila + '), não se perdeu.' : ''));
        await saveCofre(cofreReview.entries,
          [...merged.evicted, ...cofreReview.removed]);
        await registrarTimelineCofre(cofreReview.entries
          .filter(e => { const f = feedbackByPlayId.get(e.playId);
            return f && (f.votos > 0 || f.retrucadas > 0 || f.veredito); })
          .map(e => ({ tipo: 'salvou-apos-feedback', entrada: e,
            entryId: e.entryId, playId: e.playId, fonte: 'absorcao-04h',
            feedback: feedbackResumoCofre(
              { feedback: feedbackByPlayId.get(e.playId) }),
            motivo: 'revisou com feedback na absorção e manteve no cofre' })))
          .catch(() => {});
        const cofre = { reviewed: true, cap: COFRE_CAP,
          seeded: seedEntries.length, added: merged.added,
          updated: merged.updated, evictedByCap: merged.evicted.length,
          ...cofreReview.summary, stats: { ...cofreStats(decidirCofre(cofreReview.entries)), decisao: resumoDecisaoCofre(cofreReview.entries) },
          removed: cofreReview.removed.map(e => ({ entryId: e.entryId,
            playId: e.playId, itemId: e.itemId, motivo: e.motivo })),
          defending: cofreReview.entries
            .filter(e => e.postura === 'defende')
            .map(e => ({ entryId: e.entryId, itemId: e.itemId,
              marca: e.marca, textoRetrucada: e.textoRetrucada })),
          opinioesTreinadasNaNeural: neural.training?.cofreOpinionsUsed || 0,
          opinioesNaFilaNeural: opinioesNaFila,
          note: 'Cofre = 200 jogadas curtas em números (sem replay ' +
            'inteiro). Revisão 04:00 com ou sem feedback; opinião dele ' +
            'entra na neural antes de apagar (certo ou errado); às ' +
            '04:00 a neural transcende sozinha pra ativa, sem aprovação.' };
        // Diário: no máximo 3 falas do cofre + resumo, sem textão.
        lessons.push(...cofreReview.diaryLines.slice(0, 3));
        if (cofreReview.diaryLines.length > 3)
          lessons.push(cofreReview.diaryLines.at(-1));
        // TRANSCENDÊNCIA 04:00: neural treinada vira versão ATIVA
        // sozinha, sem aprovação. Sem rede treinada = 0% hoje, declara
        // e não inventa versão. Rollback manual segue disponível.
        const candidateId = 'absorcao-' + date + '-' + (previous.length + 1);
        let transcendedModel = null;
        if (neural.weights && !semTreinoNovo) {
          const versionsNow = await modelVersions();
          const version = versionsNow.length + 1;
          transcendedModel = { version, versionLabel: 'v' + version,
            candidateId, weights: preferenceWeights.weights, neural,
            kind: 'neural-mlp+preference',
            votesUsed: preferenceWeights.votesUsed, status: 'active',
            previousVersion: versionsNow.at(-1)?.versionLabel || 'base',
            approvedBy: 'thor-transcendencia-04h', autoTranscended: true,
            approvedAt: new Date().toISOString(),
            transcendence: { date, schedule: '04:00 America/Sao_Paulo',
              semAprovacao: true,
              sorteadaDeltaPp: neural.sorteada?.transcendenceDeltaPp ?? null,
              sorteadaVotes: neural.sorteada?.votes || 0,
              votesUsed: neural.training?.votesUsed || 0,
              cofreOpinionsUsed: neural.training?.cofreOpinionsUsed || 0,
              feedbackNovo: { reviews: newReviews.length,
                bifurcationVotes: newVotes.length, replies: newReplies.length,
                thorDesafios: newThorDesafios.length },
              note: 'Delta nas sorteadas é medição do dia (pode ser ' +
                '0%, negativo ou positivo); amostra pequena não prova ' +
                'melhora. Sorteada nunca treinou.' },
            note: 'Transcendeu sozinho às 04:00 (feedback + cofre + ' +
              'diário), sem aprovação. Rollback manual do João volta ' +
              'sem apagar histórico.' };
          const okModel = await store.setNew('thor-model-versions/' +
            String(version).padStart(6, '0') + '.json', transcendedModel);
          if (!okModel) { await releaseLock();
            return json({ error: 'Conflito de versão na transcendência, tente de novo.' }, 409); }
          await store.setNew('bifurcation-approvals/' + candidateId + '.json',
            { candidateId, approvedBy: 'thor-transcendencia-04h',
              autoTranscended: true, approvedAt: transcendedModel.approvedAt,
              appliedToModel: true, modelVersion: transcendedModel.versionLabel,
              note: 'Transcendência automática das 04:00, sem aprovação.' });
          lessons.push('Transcendi: ' + transcendedModel.versionLabel +
            ' já é minha cabeça ativa (antes: ' +
            transcendedModel.previousVersion + '), sem aprovação. ' +
            'Nas sorteadas o passo de hoje foi ' +
            (transcendedModel.transcendence.sorteadaDeltaPp === null
              ? 'sem medição (sem sorteada)'
              : transcendedModel.transcendence.sorteadaDeltaPp + ' ponto(s) percentual(is)') +
            ' — pode ser 0%, pode até regredir; amostra pequena não ' +
            'prova melhora, é só o passo do dia.');
        } else {
          lessons.push('Transcendência de hoje: 0% — ' + (semTreinoNovo
            ? 'rerun sem feedback novo, sem retreinar o mesmo voto.'
            : (neural.reason || 'sem exemplo suficiente pra atualizar a neural')) +
            ' Cabeça ativa continua ' +
            (activeBefore?.versionLabel || 'base') + '.');
        }
        const transcendence = transcendedModel
          ? { transcended: true, semAprovacao: true,
              modelVersion: transcendedModel.versionLabel,
              previousVersion: transcendedModel.previousVersion,
              sorteadaDeltaPp: transcendedModel.transcendence.sorteadaDeltaPp,
              sorteadaVotes: transcendedModel.transcendence.sorteadaVotes }
          : { transcended: false, semAprovacao: true, percent: 0,
              modelVersion: activeBefore?.versionLabel || 'base',
              reason: semTreinoNovo ? 'sem feedback novo; rerun não retreina'
                : (neural.reason || 'neural não treinou hoje') };
        const candidate = { candidateId,
          status: transcendedModel ? 'transcendeu_sozinho_04h'
            : 'sem_transcendencia_hoje',
          appliedToModel: !!transcendedModel,
          modelVersion: transcendedModel?.versionLabel || null,
          transcendence,
          preferenceWeights, neural, cofre,
          trainingStarted: !!neural.weights && !semTreinoNovo,
          modelTouched: !!transcendedModel,
          totalAbsorbedReviews: totalReviews, totalAbsorbedBifurcationVotes: totalVotes,
          note: ABSORPTION_NOTE };
        // Rerun: diário de ontem REESCRITO bonito, com a personalidade
        // e a cabeça de agora (reflexão + opinião específica dele),
        // e é ESSE texto que aparece na tela — não o burocrático.
        let diaryRefeito = null;
        if (rerunDate) {
          const original = await store.get('thor-diary/' + rerunDate + '.json');
          const seq = (await store.list('thor-diary/' + rerunDate + '-rerun-')).length + 1;
          diaryRefeito = await buildDiary(rerunDate, {
            rerun: { de: rerunDate, refeitoEm: new Date().toISOString(),
              versao: seq, versaoAnteriorPreservada: !!original,
              semReset: true, semRecriarAvaliacaoBifurcacao: true,
              absorptionId: candidate.candidateId,
              motivo: 'releu o feedback de ' + rerunDate +
                ' e reescreveu o diário com a memória de agora' } });
          diaryRefeito._seq = seq;
        }
        // TESTE 04:00 DE VERDADE (auditoria KO): toda promessa de
        // testar nasce de cena clonavel; aqui a simulacao simples roda
        // os dois ramos e o resultado cai no inbox de quem votou/
        // retrucou. Fonte = voto/retrucada desta rodada + promessa
        // antiga agendada ainda sem resultado. Sem cena completa nao
        // roda, nao promete e nao inventa resultado.
        const testes04FontesBrutas = [
          ...receiptVotes.map(v => ({ origem: 'vote:' + v.voteId,
            reviewerId: v.reviewerId, date: v.date, itemId: v.itemId,
            choice: v.choice, thorChoice: v.thorPreferred || null })),
          ...newReplies.filter(r => r.itemId &&
              !['avaliacao', 'jogada-salva'].includes(r.kind))
            .map(r => ({ origem: 'reply:' + r.replyId,
              reviewerId: r.reviewerId, date: r.date, itemId: r.itemId,
              choice: r.choice || null, thorChoice: r.thorPreferred || null }))
        ];
        const testes04JaTemResultado = new Set();
        try {
          for (const k of await store.list('inbox/')) {
            const r0 = await store.get(k).catch(() => null);
            if (!r0?.sourceKey) continue;
            if (r0.sourceType === 'teste04')
              testes04JaTemResultado.add(r0.sourceKey);
            else if (r0.teste04Agendado === true &&
                /^(vote|reply):/.test(r0.sourceKey) &&
                r0.lance?.date && r0.lance?.itemId)
              testes04FontesBrutas.push({ origem: r0.sourceKey,
                reviewerId: r0.reviewerId, date: r0.lance.date,
                itemId: r0.lance.itemId, choice: r0.choice || null,
                thorChoice: r0.thorChoice || null, promessaAntiga: true });
          }
        } catch (e) { console.error('teste04 varredura inbox falhou', e?.message || e); }
        const testes04PorItem = new Map();
        const testes04Fontes = [];
        for (const f of [...new Map(testes04FontesBrutas
            .map(f => [f.origem, f])).values()].slice(0, 80)) {
          if (testes04JaTemResultado.has('teste04:' + f.origem)) continue;
          const chaveItem = f.date + '/' + f.itemId;
          if (!testes04PorItem.has(chaveItem)) {
            const item = itemByKey.get(chaveItem)?.item || null;
            testes04PorItem.set(chaveItem, cenaTeste04(item).ok
              ? simularTeste04(item) : { ok: false,
                  motivo: cenaTeste04(item).motivo });
          }
          const resultado = testes04PorItem.get(chaveItem);
          if (resultado.ok) testes04Fontes.push({ ...f, resultado });
          else if (f.promessaAntiga)
            testes04Fontes.push({ ...f, resultado });
        }
        const testes04Rodados = [...testes04PorItem.values()]
          .filter(r => r.ok).length;
        const [ry, rm, rd] = (rerunDate || date).split('-');
        // Diario absorcao forma 7,5+ (jojos 29/12): resumo por tema,
        // defesa + % concordancia, uma citacao curta, zero molde/lista.
        const diarioNovo = diarioAbsorcao({ date: rerunDate || date,
          reviews: newReviews.length,
          mediaReviews: newReviews.length ? (starsSum / newReviews.length).toFixed(1) : null,
          votes: newVotes.length,
          votesMatch: newVotes.filter(v => v.choice === v.thorPreferred).length,
          temas: mechThemes, desafios: newThorDesafios,
          cofre: cofreDuvidaFbs.length,
          cofreVereditos: cofreDuvidaFbs.map(f => f.veredito),
          anexos: anexosNestaRodada, replies: newReplies.length,
          porAvaliador: feedbackPorAvaliador({ reviews: newReviews,
            votes: receiptVotes, replies: newReplies,
            cofre: cofreDuvidaFbs, desafios: newThorDesafios,
            names: await reviewerNames(), ownerId: OWNER_REVIEWER_ID }),
          testes04: testes04Rodados,
          neural: neural.weights && !semTreinoNovo
            ? 'Minha rede treinou só no voto de treino novo e nas minhas opiniões que saíram do cofre.'
            : 'Sem voto de treino novo, não retreinei o mesmo voto antigo.',
          transcendencia: transcendedModel
            ? 'Transcendi pra ' + transcendedModel.versionLabel + ' sozinho, sem aprovação.'
            : 'Transcendência de hoje foi 0%: cabeça ativa continua ' + (activeBefore?.versionLabel || 'base') + '.',
          backlogDias: backlogDays.length });
        if (dificuldadeNovas.length) {
          const piores = dificuldadePorDesafio.filter(d => d.media <= 2.5);
          const melhores = dificuldadePorDesafio.filter(d => d.media >= 4);
          diarioNovo.paragrafos.push( // fix1145-diario-melhor
            piores.length
              ? `Teve ${piores.length} desafio(s) que ficaram uma merda: fácil demais ou injusto. Não vou listar código nenhum; levo isso pra calibrar o próximo e deixar ele difícil de verdade, mas justo.`
              : 'Os desafios de hoje não ficaram fáceis demais nem injustos. Segue o jogo: difícil, mas justo.');
        }
        // fix1145-diario-melhor: curto sem ID, mas opiniao/duvida/aprendizado ficam.
        {
          const limpaDiario = p => {
            let t = String(p)
              .replace(/\b(?:infinito|dia)-[a-z0-9]{5,}\b/gi, 'esse desafio')
              .replace(/\bID\s*[:#]?\s*[a-z0-9-]{5,}\b/gi, '')
              .replace(/\s+/g, ' ').trim();
            if (t.length > 650) {
              const corte = t.slice(0, 650);
              const fim = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('! '), corte.lastIndexOf('? '));
              t = (fim > 280 ? corte.slice(0, fim + 1) : corte.trim() + '...').trim();
            }
            return t;
          };
          const todos = diarioNovo.paragrafos.map(limpaDiario).filter(Boolean);
          const usados = new Set();
          const pega = re => {
            const achado = todos.find(p => !usados.has(p) && re.test(p));
            if (achado) usados.add(achado);
            return achado;
          };
          const escolhidos = [
            todos[0],
            pega(/eu acho|concordo|discordo|defenderia|leitura minha|minha opinião|ponto cego/i),
            pega(/dúvida|incomoda|não sei|pulga|brigo comigo|ainda confundo|medo de julgar/i),
            pega(/aprendi|levo pra|amanhã|calibrar|me ensina|transcendi|mudou minha/i),
            pega(/avaliador|jojos|kun|thigas|viooo|jpz/i),
            pega(/merda|fácil demais|injusto|desafio/i),
          ].filter(Boolean);
          if (todos[0]) usados.add(todos[0]);
          for (const p of todos) {
            if (escolhidos.length >= 5) break;
            if (!usados.has(p)) { escolhidos.push(p); usados.add(p); }
          }
          diarioNovo.paragrafos = [...new Set(escolhidos)].slice(0, 5);
        }
        const diarySections = [{ title: 'O que absorvi e o que eu acho',
          lines: diarioNovo.paragrafos }];
        // A seção 'Ressalva sobre os avaliadores' é o quadro/tabela
        // (nome, opinião dele, concorda ou não) em diaryEntry.avaliadores.
        const diaryEntry = diaryRefeito
          ? { date: rerunDate,
              title: rd + '/' + rm + '/' + ry +
                ' — diário refeito, com a cabeça de agora',
              lessons: diarioNovo.paragrafos, concordanciaPct: diarioNovo.concordanciaPct,
              sections: diarySections,
              avaliadores: avaliadoresOpiniao.rows }
          : { date, title: d + '/' + m + '/' + y + ' — aprendi',
              lessons: diarioNovo.paragrafos, concordanciaPct: diarioNovo.concordanciaPct,
              sections: diarySections,
              avaliadores: avaliadoresOpiniao.rows };
        const record = { absorptionId: candidate.candidateId, date,
          schedule: '04:00 America/Sao_Paulo', absorbedAt: new Date().toISOString(),
          absorbedBy: me.reviewerId,
          counts: { reviews: newReviews.length, bifurcationVotes: newVotes.length,
            replies: newReplies.length, thorDesafios: newThorDesafios.length, cofreDuvidas: cofreDuvidaFbs.length,
            dificuldadeNotas: dificuldadeNovas.length },
          absorbedDificuldadeKeys: dificuldadeNovas.map(r => r.key),
          dificuldadePorDesafio,
          ratingCounts, aspectCounts, themeCounts, byCategory,
          absorbedReviewKeys: newReviews.map(reviewKey),
          absorbedVoteIds: newVotes.map(v => v.voteId),
          absorbedReceiptVoteIds: receiptVotes.map(v => v.voteId),
          absorbedReplyIds: newReplies.map(r => r.replyId),
          absorbedThorDesafioKeys: newThorDesafios.map(thorDesafioKey),
          absorbedCofreDuvidaIds: cofreDuvidaFbs.map(f => f.feedbackId),
          absorbedInboxConfirmIds,
          thorDesafios: newThorDesafios.map(r => ({ date: r.date,
            desafio: r.desafio, rating: r.rating,
            ratingValue: r.ratingValue || r.stars,
            scaleVersion: r.scaleVersion || ESCALA_ANTIGA,
            scaleLabel: r.scaleLabel || null, stars: r.stars, acoes: r.acoes || [],
            retrucada: r.retrucada, blueRealism: r.blueRealism || null, blueTotal: r.blueTotal || null, playerRatings: r.playerRatings || [],
            alternativa: r.alternativa || null, solucao: r.solucao,
            revision: r.revision })),
          reviewedKeys: reviewEntries.map(e => e.key), verdicts,
          replies: newReplies.map(r => ({ replyId: r.replyId, date: r.date,
            itemId: r.itemId, reviewerId: r.reviewerId, text: r.text })),
          diary: diaryEntry,
          testes04: testes04Fontes.map(f => ({ origem: f.origem,
            reviewerId: f.reviewerId, date: f.date, itemId: f.itemId,
            choice: f.choice, thorChoice: f.thorChoice,
            rodou: f.resultado.ok,
            motivoNaoRodou: f.resultado.ok ? null : f.resultado.motivo,
            repeticoes: f.resultado.repeticoes || 0,
            vencedor: f.resultado.vencedor || null,
            ramos: f.resultado.ramos || null,
            metodo: f.resultado.metodo || null })),
          backlog,
          rerun: rerunDate ? { date: rerunDate, refeitoEm: new Date().toISOString(),
            semReset: true, semRecriarAvaliacaoBifurcacao: true,
            relidos: { reviews: newReviews.length,
              bifurcationVotes: newVotes.length, replies: newReplies.length,
              thorDesafios: newThorDesafios.length } }
            : null,
          semRecriar: { antes: setsAntes,
            depois: { bifurcacoes: (await store.list('bifurcations/')).length,
              avaliacoes: (await store.list('plays/')).length } },
          cofre, candidate, transcendence, trainingStarted: !!neural.weights,
          modelTouched: !!transcendedModel };
        const ok = await store.setNew('absorption/' + String(previous.length + 1).padStart(6, '0') +
          '-' + record.absorptionId + '.json', record);
        if (!ok) { await releaseLock();
          return json({ error: 'Conflito de absorção, tente de novo.' }, 409); }
        const anexosTrechoApagados = await limparAnexosAbsorvidos();
        if (neural.weights && !semTreinoNovo) await clearNeuralOpinions();
        await store.setNew('bifurcation-candidates/' + candidate.candidateId + '.json',
          { ...candidate, trainingVotes: totalVotes, createdAt: record.absorbedAt });
        // Rerun: grava o diário refeito (versão nova, original
        // preservado no store; tela mostra a refeita). Sem reset:
        // cofre, versões do modelo e histórico continuam os mesmos.
        if (diaryRefeito) {
          const { _seq, ...refeitoLimpo } = diaryRefeito;
          diaryRefeito = refeitoLimpo;
          await store.setNew('thor-diary/' + rerunDate + '-rerun-' +
            String(_seq).padStart(3, '0') + '.json', diaryRefeito);
        }

        // Inbox 04:00: recibo curto pra cada avaliador do feedback novo.
        // Dedupe por sourceKey: rerun não manda recibo repetido.
        // Sem concorda/discorda, sem falar da pessoa, sem regra geral.
        const inboxNames = await reviewerNames();
        const existingReceiptKeys = new Set();
        for (const k of await store.list('inbox/')) {
          const r0 = await store.get(k);
          if (r0?.sourceKey) existingReceiptKeys.add(r0.sourceKey);
        }
        // Recibo seco/neutro: parafrase completa ou comentario inteiro.
        const resumoLance = texto => reciboInbox(texto);
        const inboxLanceMaps = await lanceMaps();
        const receiptSources = [
          ...newReviews.map(r => ({ sourceType: 'avaliacao',
            sourceKey: 'review:' + reviewKey(r), reviewerId: r.reviewerId,
            date: dateSaoPauloOf(r.recordedAt), stars: r.stars,
            minha: { rating: r.rating, stars: r.stars,
              scaleVersion: r.scaleVersion || ESCALA_ANTIGA,
              scaleLabel: r.scaleVersion === ESCALA_UNIFICADA ? escalaLabel(r.stars) : null,
              comment: r.comment || '',
              aspects: r.aspects || {}, playerRatings: r.playerRatings || [] },
            lance: lanceAvaliacao(r.playKey, r.playId, dateSaoPauloOf(r.recordedAt), inboxLanceMaps),
            momentos: r.momentos || [],
            resumo: resumoLance(r.comment) })),
          ...receiptVotes.map(v => ({ sourceType: 'bifurcacao',
            sourceKey: 'vote:' + v.voteId, reviewerId: v.reviewerId,
            date: v.date, choice: v.choice, thorChoice: v.thorPreferred || null,
            minha: { choice: v.choice, bothHaveError: !!v.bothHaveError,
              objective: v.objective || null, comment: v.comment || '' },
            lance: lanceBifurcacao(v.date, v.itemId, v.category, inboxLanceMaps),
            momentos: v.momentos || [],
            teste04Agendado: cenaTeste04(
              inboxLanceMaps.itemByDateItem.get(v.date + '/' + v.itemId)).ok,
            resumo: resumoLance(v.comment) })),
          ...newReplies.map(r => ({ sourceType: 'retrucada',
            sourceKey: 'reply:' + r.replyId, reviewerId: r.reviewerId,
            date: r.date, choice: r.choice || null, thorChoice: r.thorPreferred || null,
            minha: { choice: r.choice || null, comment: r.text || '' },
            lance: r.kind === 'avaliacao'
              ? lanceAvaliacao(r.playKey, r.playId, r.date, inboxLanceMaps)
              : r.kind === 'jogada-salva'
                ? { kind: 'jogada-salva', date: r.date,
                    itemId: r.itemId || null,
                    label: '🎬 Jogada salva que tu mandaste pra mim' +
                      (r.date ? ' · ' + lanceDataBR(r.date) : ''),
                    href: '/hbr2-modelos.html#meus-replays' }
                : lanceBifurcacao(r.date, r.itemId, r.category, inboxLanceMaps),
            momentos: r.momentos || [],
            teste04Agendado: !['avaliacao', 'jogada-salva'].includes(r.kind) &&
              cenaTeste04(inboxLanceMaps.itemByDateItem
                .get(r.date + '/' + r.itemId)).ok,
            resumo: resumoLance(r.text) }))
        ];
        // Inbox dos desafios: SÓ se ele tiver o que falar (retrucada,
        // comentário por lance ou nota baixa) — 1 mensagem agregada
        // por absorção, nunca uma por desafio. Sem comentário e sem
        // nota baixa, silêncio (sem recibo spam).
        if (newThorDesafios.length) {
          const comTexto = newThorDesafios.filter(r =>
            r.retrucada?.trim() ||
            (r.acoes || r.lances || []).some(l =>
              l.comment?.trim() || l.semNota || l.naoEntendi));
          const mediaDes = newThorDesafios.reduce((t, r) =>
            t + (r.stars || 0), 0) / newThorDesafios.length;
          if (comTexto.length || mediaDes <= 3) {
            const sourceKey = 'thor-desafios:' +
              newThorDesafios.at(-1).date; // uma msg por dia
            receiptSources.push({ sourceType: 'thor-desafios', sourceKey,
              reviewerId: OWNER_REVIEWER_ID,
              date: newThorDesafios.at(-1).date,
              stars: Math.round(mediaDes),
              minha: { comment: comTexto.map(r => r.retrucada || '')
                  .filter(Boolean).join(' '),
                desafios: newThorDesafios.map(r => ({ desafio: r.desafio,
                  stars: r.stars, retrucada: r.retrucada || '',
                  acoes: r.acoes || [], solucao: r.solucao || null,
                  blueRealism: r.blueRealism || null,
                  blueTotal: r.blueTotal || null })) },
              lance: { kind: 'thor-desafios',
                date: newThorDesafios.at(-1).date,
                label: '🧠 Solução do THOR · desafios de ' +
                  lanceDataBR(newThorDesafios.at(-1).date),
                href: '/hbr2-thor-desafios.html?date=' +
                  encodeURIComponent(newThorDesafios.at(-1).date) },
              momentos: newThorDesafios.flatMap(r => r.momentos || []),
              resumo: { interpretacao: 'Tu avaliaste minha solução em ' +
                newThorDesafios.length + ' desafio(s), média ' +
                mediaDes.toFixed(1) + '/5.',
                comentarioOriginal: comTexto.map(r => r.retrucada || '')
                  .filter(Boolean).join(' '),
                interpretacaoConfianca: 'alta', pergunta: null } });
          }
        }
        // Dedup cofre por avaliador+playId+comentario limpo: feedback
        // duplicado (feedbackId diferente) vira UMA mensagem so.
        const cofreVistos = new Set();
        for (const f of cofreDuvidaFbs) {
          const dedup = chaveDedupCofre(f.reviewerId || OWNER_REVIEWER_ID,
            f.playId, f.entryId, f.texto);
          if (cofreVistos.has(dedup)) continue;
          cofreVistos.add(dedup);
          receiptSources.push({ sourceType: 'cofre-duvida',
            sourceKey: 'cofre-duvida:' + (await sha(dedup)).slice(0, 24),
            reviewerId: f.reviewerId || OWNER_REVIEWER_ID,
            date: f.date || todaySaoPaulo(),
            minha: { comment: limparTagsInternas(f.texto || ''),
              veredito: f.veredito, botoesMarcados: f.botoesMarcados || [] },
            lance: { kind: 'cofre-duvida', date: f.date || todaySaoPaulo(),
              playId: f.playId || null, entryId: f.entryId || null,
              label: '🤔 Dúvida do cofre' + (f.categoria ? ' · ' + f.categoria : ''),
              href: '/hbr2-cofre.html' },
            // Sem interpretacao molde (nota 5.4): comentario limpo
            // inteiro + THOR responde pelo tema real na leitura.
            resumo: { interpretacao: '',
              comentarioOriginal: limparTagsInternas(f.texto || ''),
              interpretacaoConfianca: 'baixa',
              pergunta: 'Quer completar algo?' } });
        }
        let inboxCreated = 0;
        for (const src of receiptSources.filter(x =>
            x.sourceType === 'thor-desafios' ||
            // Bifurcacao sempre tem sinal (escolha A/B/nenhuma): voto
            // sem comentario tambem ganha DM, nunca filtrado fora.
            x.sourceType === 'bifurcacao' ||
            x.resumo?.interpretacao || x.resumo?.comentarioOriginal)) {
          if (!src.reviewerId || existingReceiptKeys.has(src.sourceKey)) continue;
          const name = inboxNames[src.reviewerId] || src.reviewerId;
          const recibo = src.resumo || reciboInbox('');
          const receiptId = 'recibo-' + (await sha(src.sourceKey)).slice(0, 16);
          const receipt = {
            receiptId,
            reviewerId: src.reviewerId, name, sourceType: src.sourceType,
            sourceKey: src.sourceKey, date: src.date,
            stars: src.stars ?? null, choice: src.choice ?? null,
            thorChoice: src.thorChoice ?? null, minha: src.minha || null,
            lance: src.lance || null,
            momentosResumo: momentosLevesInbox(src.momentos || []),
            anexoProva: provaAnexoInbox(src.momentos || []) || null,
            teste04Agendado: src.teste04Agendado === true,
            interpretacao: recibo.interpretacao || '',
            comentarioOriginal: recibo.comentarioOriginal || '',
            interpretacaoConfianca: recibo.interpretacaoConfianca || 'baixa',
            pergunta: recibo.pergunta || null,
            absorptionId: record.absorptionId,
            createdAt: new Date().toISOString(),
            schedule: '04:00 America/Sao_Paulo',
            status: 'ainda não testado',
            thorResponde: respostaThorInbox({ name,
              receiptId, sourceKey: src.sourceKey,
              reviewerId: src.reviewerId, date: src.date,
              sourceType: src.sourceType, status: 'ainda não testado',
              choice: src.choice ?? null, stars: src.stars ?? null,
              thorChoice: src.thorChoice ?? null, minha: src.minha || null,
              lance: src.lance || null, momentos: src.momentos || [],
              teste04Agendado: src.teste04Agendado === true,
              interpretacao: recibo.interpretacao || '',
              interpretacaoConfianca: recibo.interpretacaoConfianca || 'baixa',
              comentarioOriginal: recibo.comentarioOriginal || '' }),
            text: textoReciboInbox(recibo) };
          if (await store.setNew('inbox/' + receipt.receiptId + '.json', receipt)) {
            inboxCreated++;
            existingReceiptKeys.add(src.sourceKey);
          }
        }
        // Resultado do teste 04:00 no inbox do PROPRIO avaliador:
        // mensagem propria (a DM do voto ja existia com a promessa),
        // dedupe por origem — rerun nao duplica nem re-promete.
        for (const f of testes04Fontes) {
          const sourceKey = 'teste04:' + f.origem;
          if (!f.reviewerId || existingReceiptKeys.has(sourceKey)) continue;
          const name = inboxNames[f.reviewerId] || f.reviewerId;
          const texto = textoResultadoTeste04(f.resultado,
            { nome: name, choice: f.choice, thorChoice: f.thorChoice });
          const receipt = {
            receiptId: 'recibo-' + (await sha(sourceKey)).slice(0, 16),
            reviewerId: f.reviewerId, name, sourceType: 'teste04',
            sourceKey, date: f.date, choice: f.choice ?? null,
            thorChoice: f.thorChoice ?? null,
            minha: { choice: f.choice ?? null },
            lance: lanceBifurcacao(f.date, f.itemId, null, inboxLanceMaps),
            interpretacao: '', comentarioOriginal: '',
            interpretacaoConfianca: 'alta', pergunta: null,
            absorptionId: record.absorptionId,
            createdAt: new Date().toISOString(),
            schedule: '04:00 America/Sao_Paulo',
            status: f.resultado.ok
              ? 'testado na absorção das 04:00 (simulação simples)'
              : 'teste não rodou (cena incompleta), declarado',
            teste04ResultadoTexto: texto,
            teste04: { rodou: f.resultado.ok,
              repeticoes: f.resultado.repeticoes || 0,
              vencedor: f.resultado.vencedor || null,
              ramos: f.resultado.ramos || null,
              metodo: f.resultado.metodo || null,
              motivoNaoRodou: f.resultado.ok ? null : f.resultado.motivo },
            thorResponde: texto, text: '' };
          if (await store.setNew('inbox/' + receipt.receiptId + '.json', receipt)) {
            inboxCreated++;
            existingReceiptKeys.add(sourceKey);
          }
        }
        // Backfill na absorcao: voto antigo que ficou sem DM (ex.:
        // sem comentario, filtrado antes) ganha a mensagem, sem duplicar.
        try { inboxCreated += await backfillDmBifurcacao(null); }
        catch (e) { console.error('backfill dm bifurcacao falhou', e?.message || e); }
        await releaseLock();
        return json({ ok: true, created: true, absorption: record, anexosTrechoApagados, inbox: { created: inboxCreated, schedule: '04:00 America/Sao_Paulo', rerunDate: rerunDate || null, recibosDeOntem: rerunDate ? inboxCreated : 0 },
          backlog, diaryRefeito,
          semRecriar: record.semRecriar }, 201);
        } finally { await releaseLock(); }
      }

      // Inbox do avaliador: recibo curto das 04:00 (gerado na absorção).
      // Só o próprio avaliador vê os seus; diário completo/ressalva
      // continuam só do adm (/diary e /absorption são owner-only).
      // Recibo NÃO diz concorda/discorda, NÃO fala da pessoa e NÃO
      // generaliza regra: só confirma se ele entendeu o comentário
      // daquele lance. Status honesto: ainda não testado.
      // Laboratorio privado sem token GitHub: worker/VPS posta HTML+
      // relatorio+versions aqui (adm), guarda em Blobs e a rota
      // /hbr2-desafio/<data>-v<n>.html serve so pro adm. Idempotente
      // por data+versao+sha: republicar o ja gerado nao duplica.
      if (route === '/lab/publish' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm publica o laboratório.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = String(body.date || ''), version = Number(body.version);
        const html = String(body.html || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(version) || version < 1)
          return json({ error: 'Data/versão do laboratório inválidas.' }, 400);
        if (html.length < 1000 || html.length > 2500000 || !/<html/i.test(html))
          return json({ error: 'HTML do laboratório inválido ou grande demais.' }, 400);
        // aud90: nova versao nasce da latest do desafio (nao tao bugada),
        // mesmo sem aprovacao final; base velha sem criar jogada/o que
        // ele faria nao publica nem vira latest.
        if (!html.includes('pedeCriar1940') || !/desenha o que tu faria/.test(html))
          return json({ error: 'Base velha do desafio: falta criar jogada / o que ele faria. Gera da latest atual.' }, 400);
        const sha256 = await sha(html);
        const key = 'lab/html/' + date + '-v' + version + '.json';
        const existing = await store.get(key).catch(() => null);
        const entry = { date, version, modelId: text(body.modelId, 200) || null,
          path: 'public/hbr2-desafio/' + date + '-v' + version + '.html',
          summary: body.summary && typeof body.summary === 'object' ? body.summary : {},
          sha256, privateLab: true, approvalGate: 'lab_sem_aprovacao_previa', baseLatestDesafio: true };
        const duplicado = !!(existing && existing.sha256 === sha256);
        if (!duplicado) await store.set(key, { ...entry, html,
          report: String(body.report || '').slice(0, 200000),
          publishedAt: new Date().toISOString(), publishedBy: me.reviewerId });
        const idx = await store.get('lab/versions.json').catch(() => null) || { schemaVersion: 1, items: [] };
        const items = (Array.isArray(idx.items) ? idx.items : [])
          .filter(i => !(i.date === date && Number(i.version) === version));
        // Itens antigos vindos do worker (v4 etc.) entram sem HTML aqui:
        // servem pro calendario/status; o HTML deles continua estatico.
        for (const i of (Array.isArray(body.items) ? body.items.slice(0, 60) : [])) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(String(i?.date || '')) && Number(i.version) >= 1 &&
              !items.some(x => x.date === i.date && Number(x.version) === Number(i.version)))
            items.push({ date: i.date, version: Number(i.version), modelId: text(i.modelId, 200) || null,
              path: 'public/hbr2-desafio/' + i.date + '-v' + Number(i.version) + '.html',
              summary: i.summary && typeof i.summary === 'object' ? i.summary : {} });
        }
        items.push(entry); items.sort((a, b) => Number(a.version) - Number(b.version));
        const latest = items.at(-1);
        await store.set('lab/versions.json', { schemaVersion: 1, latest, items });
        if (Number(latest.version) <= version) // patch2000: latest nunca fica velho
          await store.set('lab/latest.json', { ...entry, html, report: String(body.report || '').slice(0, 200000) });
        return json({ ok: true, duplicado, date, version, sha256,
          url: '/hbr2-desafio/' + date + '-v' + version + '.html',
          latestUrl: '/hbr2-desafio/latest.html', latestVersion: latest.version });
      }
      if (route === '/lab/versions' && request.method === 'DELETE') {
        if (me.role !== 'owner') return json({ error: 'Só o adm exclui versão do laboratório.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = String(body.date || ''), version = Number(body.version);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(version))
          return json({ error: 'Data/versão inválidas.' }, 400);
        const idx = await store.get('lab/versions.json').catch(() => null) || { items: [] };
        const items = (Array.isArray(idx.items) ? idx.items : [])
          .filter(i => !(i.date === date && Number(i.version) === version));
        await store.delete('lab/html/' + date + '-v' + version + '.json').catch(() => {});
        const latest = items.at(-1) || null;
        await store.set('lab/versions.json', { schemaVersion: 1, latest, items });
        if (latest) {
          const lh = await store.get('lab/html/' + latest.date + '-v' + latest.version + '.json').catch(() => null);
          if (lh) await store.set('lab/latest.json', lh);
        } else await store.delete('lab/latest.json').catch(() => {});
        const relido = await store.get('lab/versions.json').catch(() => null);
        return json({ ok: true, excluiu: date + '-v' + version,
          restantes: relido?.items?.length ?? items.length,
          latest: relido?.latest || null });
      }
      // Mapa de calor da dúvida (jojos 29/12): 4 mapas GK/VL/PV/geral
      // da posição da bola nas jogadas do cofre onde ele travou
      // (marca dúvida pesa mais). Gerar dúvida = 5 opções da zona;
      // ele escolhe a mais próxima, feedback entra na reflexão 04:00.
      if (route === '/admin/mapa-calor' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm vê o mapa de calor.' }, 403);
        const entradas = decidirCofre(await cofreEntries().catch(() => []));
        const mapas = { GK: {}, VL: {}, PV: {}, geral: {} };
        const cats = {};
        const evidencias = { GK: {}, VL: {}, PV: {}, geral: {} };
        let comPosicao = 0;
        for (const [idxEntrada, e] of entradas.entries()) {
          const jog = jogadaRealCofre(e);
          const frames = jog?.frames || e?.cena?.jogada || e?.cena?.frames ||
            e?.cena?.A || e?.frames || e?.jogada || [];
          const peso = e.marca === 'duvida' ? 3 : 1;
          const quem = quemDuvidaCofre(e);
          const pos = ['GK', 'VL', 'PV'].includes(quem?.role) ? quem.role : null;
          const pontos = [];
          const passo = Math.max(1, Math.floor(frames.length / 12));
          for (let i = 0; i < frames.length; i += passo) {
            const f = frames[i];
            let bola = Array.isArray(f?.ball) ? f.ball
              : f?.ball ? [f.ball.x, f.ball.y] : null;
            if (!bola && quem?.id != null) {
              const q = (f?.players || f?.entities || []).find(q =>
                String(Array.isArray(q) ? q[0] : q?.id) === String(quem.id));
              if (q) bola = Array.isArray(q) ? [q[3], q[4]] : [q.x, q.y];
            }
            if (bola && Number.isFinite(Number(bola[0])) &&
                Number.isFinite(Number(bola[1]))) pontos.push(bola);
          }
          const direta = e?.ball || e?.bola || e?.posicaoBola;
          if (!pontos.length && direta) pontos.push(
            Array.isArray(direta) ? direta : [direta.x, direta.y]);
          if (!pontos.length) continue;
          comPosicao++;
          const tocadas = new Set();
          for (const bola of pontos) {
            const bx = Math.abs(bola[0]) > 700 ? bola[0] - 620 : bola[0];
            const by = Math.abs(bola[1]) > 400 ? bola[1] - 270 : bola[1];
            const col = Math.max(0, Math.min(5, Math.floor((bx + 620) / 1240 * 6)));
            const lin = Math.max(0, Math.min(3, Math.floor((by + 270) / 540 * 4)));
            const zona = lin + '-' + col;
            const w = peso / pontos.length;
            mapas.geral[zona] = (mapas.geral[zona] || 0) + w;
            if (pos) mapas[pos][zona] = (mapas[pos][zona] || 0) + w;
            tocadas.add(zona);
            // aud88: evidencia real por posicao/zona pra gerar a duvida
            // na hora (nada de 5 textos fixos iguais pra todo mundo)
            for (const pk of ['geral', pos].filter(Boolean)) {
              const ev = evidencias[pk][zona] ||= { jogadas: new Set(),
                cats: {}, marcas: {}, quem: {}, acoes: {}, temas: [],
                bolaX: 0, bolaY: 0, bolaPeso: 0, conv: 0 };
              ev.jogadas.add(idxEntrada);
              ev.bolaX += (bx + 620) / 1240 * 100 * w;
              ev.bolaY += (by + 270) / 540 * 100 * w;
              ev.bolaPeso += w;
            }
          }
          for (const zona of tocadas) {
            for (const pk of ['geral', pos].filter(Boolean)) {
              const ev = evidencias[pk][zona];
              const catE = String(e.category || 'lance').replace(/_/g, ' ');
              ev.cats[catE] = (ev.cats[catE] || 0) + 1;
              ev.marcas[e.marca || 'duvida'] = (ev.marcas[e.marca || 'duvida'] || 0) + 1;
              if (quem?.label) ev.quem[quem.label] = (ev.quem[quem.label] || 0) + 1;
              for (const op of (e.numbers?.opcoes || [])) {
                const rot = rotuloOpcaoCofre(op);
                if (rot) ev.acoes[rot] = (ev.acoes[rot] || 0) + 1;
              }
              if (e.temaDuvida && ev.temas.length < 2 &&
                  !ev.temas.includes(String(e.temaDuvida).slice(0, 120)))
                ev.temas.push(String(e.temaDuvida).slice(0, 120));
              const pA = Number.isFinite(e?.opiniao?.probabilityA)
                ? e.opiniao.probabilityA : 0.5;
              ev.conv += Math.max(pA, 1 - pA);
            }
          }
          const cat = String(e.category || 'lance').replace(/_/g, ' ');
          cats[cat] = (cats[cat] || 0) + peso;
        }
        for (const mapa of Object.values(mapas))
          for (const z of Object.keys(mapa))
            mapa[z] = Math.round(mapa[z] * 10) / 10;
        const topCats = Object.entries(cats).sort((a, b) => b[1] - a[1])
          .slice(0, 5).map(([c]) => c);
        // aud88: duvida e botoes gerados NA HORA da evidencia daquela
        // posicao/zona (jogadas reais do cofre que esquentaram ali).
        const ondeZona = zona => {
          const [l, c] = zona.split('-').map(Number);
          return (c <= 1 ? 'perto do gol vermelho' : c >= 4
            ? 'perto do gol azul' : 'no meio do campo') + ', ' +
            (l === 0 ? 'parte de cima' : l === 3 ? 'parte de baixo' : 'miolo');
        };
        const gerarDuvidaZona = (pk, zona, ev) => {
          const n = ev.jogadas.size;
          const calor = mapas[pk][zona] || 0;
          const top = obj => Object.entries(obj).sort((a, b) => b[1] - a[1]);
          const catTop = top(ev.cats)[0]?.[0] || 'lance';
          const quemTop = top(ev.quem)[0]?.[0] || null;
          const role = pk !== 'geral' ? pk
            : (quemTop ? quemTop.split(' ')[0] : 'jogador');
          const quemTxt = pk !== 'geral' ? 'o ' + pk + ' vermelho'
            : quemTop ? 'o ' + quemTop : 'o jogador da zona';
          const acoes = top(ev.acoes).map(([a]) => role === 'GK'
            ? a.replace('pressionar quem tá com a bola', 'sair pra abafar')
               .replace('segurar a posicao', 'ficar na linha') : a);
          const onde = ondeZona(zona);
          const fraca = n < 3 || (entradas.length > 0 &&
            comPosicao / entradas.length < 0.2);
          const conv = n ? Math.round(ev.conv / n * 100) : null;
          const duvida = (fraca
            ? 'Amostra fraca: só ' + comPosicao + '/' + entradas.length +
              ' jogadas do cofre têm posição e ' + n + (n === 1 ? ' passou' : ' passaram') + ' aqui — ' +
              'não cravo que travo, é só o sinal que tem. '
            : '') + 'Nas ' + n + ' jogada(s) do cofre ' + onde +
            ' (zona ' + zona + ', maioria ' + catTop + '), minha dúvida é ' +
            quemTxt + (conv ? ', com só ' + conv + '% de convicção média' : '') +
            '. Calor ' + calor + ' não é % nem chance: é a soma dos pesos ' +
            'dessas jogadas (dúvida pesa 3).' +
            (ev.temas[0] ? ' O que eu fico pensando: ' + ev.temas[0] + '.' : '');
          const par = acoes.length >= 2
            ? acoes[0] + ' ou ' + acoes[1] : null;
          const porRole = {
            GK: catTop === 'defensiva'
              ? ['GK sair pra abafar ' + onde + ' era o certo',
                 'GK ficar na linha ' + onde + ' era o certo',
                 'GK saiu e abriu o gol atrás dele']
              : ['GK soltar rápido a bola ' + onde + ' era o certo',
                 'GK sair jogando com o VL ' + onde + ' era o certo',
                 'GK demorou e deixou a pressão chegar'],
            VL: ['VL virar o jogo ' + onde + ' era o certo',
                 'VL tocar curto e dar apoio ' + onde + ' era o certo',
                 'VL ficou escondido atrás da marcação ' + onde],
            PV: ['PV girar pra frente ' + onde + ' era o certo',
                 'PV devolver pro VL ' + onde + ' era o certo',
                 'PV de costas pro gol azul já chegou torto ' + onde],
          };
          const opcoes = [...new Set([
            par ? role + ' ' + onde + ': ' + par + ' — qual era a certa?'
              : null,
            ...(porRole[role] || [
              role + ' decidiu certo ' + onde,
              role + ' demorou pra decidir ' + onde,
              role + ' chegou mal posicionado ' + onde]),
            catTop === 'sem bola'
              ? role + ' sem bola tinha que fechar a linha do passe ' + onde
              : role + ' leu mal quem do azul ia cortar ' + onde,
            'Foi a posição anterior d' + quemTxt + ', antes de chegar ' + onde,
          ].filter(Boolean))].slice(0, 5);
          return { duvida, opcoes, fraca, jogadas: n, calor,
            bola: ev.bolaPeso ? {
              x: Math.round(ev.bolaX / ev.bolaPeso * 10) / 10,
              y: Math.round(ev.bolaY / ev.bolaPeso * 10) / 10,
              fonte: 'posição média real da bola nas jogadas dessa zona',
            } : null };
        };
        const duvidas = {};
        for (const pk of Object.keys(evidencias)) {
          duvidas[pk] = {};
          for (const [zona, ev] of Object.entries(evidencias[pk]))
            if ((mapas[pk][zona] || 0) > 0)
              duvidas[pk][zona] = gerarDuvidaZona(pk, zona, ev);
        }
        return json({ ok: true, geradoEm: new Date().toISOString(),
          totalCofre: entradas.length, comPosicao, mapas, duvidas,
          topCategorias: topCats,
          nota: 'Calor = soma dos pesos das jogadas do cofre por zona da bola (dúvida pesa 3), não é % nem chance. Sem posição gravada não entra, sem inventar.' });
      }
      if (route === '/admin/mapa-calor/feedback' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm.' }, 403);
        const body = await request.json().catch(() => ({}));
        const estrelasIdeia = Math.max(0, Math.min(3,
          Number(body.estrelasIdeia) || 0));
        const rec = { posicao: String(body.posicao || 'geral').slice(0, 10),
          zona: String(body.zona || '').slice(0, 10),
          opcaoEscolhida: String(body.opcaoEscolhida || '').slice(0, 200),
          texto: String(body.texto || '').slice(0, 500),
          entendimento: String(body.entendimento || body.texto || '').slice(0, 500),
          estrelasIdeia,
          at: new Date().toISOString(), date: todaySaoPaulo(),
          entraReflexao: '04:00' };
        if (!rec.estrelasIdeia)
          return json({ error: 'Dá 1 a 3 estrelas pra ideia dele antes de enviar.' }, 400);
        if (!rec.opcaoEscolhida && !rec.texto)
          return json({ error: 'Escolhe uma opção ou escreve o que entendeu.' }, 400);
        const key = 'mapa-calor-feedback/' + rec.date + '/' + Date.now() + '.json';
        await store.setNew(key, rec);
        const relido = await store.get(key).catch(() => null);
        const resumo = 'Resumo: área ' + (rec.zona || 'travada') + ' do mapa ' +
          rec.posicao + ', ideia com ' + rec.estrelasIdeia + '/3 estrelas' +
          (rec.opcaoEscolhida ? ', botão escolhido: “' + rec.opcaoEscolhida + '”' : '') +
          (rec.entendimento ? ', teu entendimento: “' + rec.entendimento + '”' : '') +
          '. Entra na minha reflexão e respondo no inbox.';
        return json({ ok: true, recibo: !!relido, rec, resumo,
          caixinhas: [],
          thorResponde: 'Anotei essa dúvida do mapa (' + rec.posicao +
            (rec.zona ? ', zona ' + rec.zona : '') + '): “' +
            (rec.opcaoEscolhida || rec.texto) + '”. Vou olhar as jogadas ' +
            'dessa zona na minha reflexão e te respondo no inbox — ' +
            'se eu discordar da leitura, digo o porquê.' });
      }
      if (route === '/admin/benchmark-feedback' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm.' }, 403);
        const body = await request.json().catch(() => ({}));
        const rec = { versao: String(body.versao || '').slice(0, 60),
          veredito: String(body.veredito || '').slice(0, 30),
          texto: String(body.texto || '').slice(0, 800),
          at: new Date().toISOString(), date: todaySaoPaulo(),
          entraReflexao: '04:00' };
        if (!rec.texto && !rec.veredito)
          return json({ error: 'Escreve o feedback ou marca concordo/discordo.' }, 400);
        const key = 'benchmark-feedback/' + rec.date + '/' + Date.now() + '.json';
        await store.setNew(key, rec);
        const relido = await store.get(key).catch(() => null);
        return json({ ok: true, recibo: !!relido, rec,
          caixinhas: ['O que mudou no gerador te convenceu ou foi só número?','Onde o azul ainda tá burro nessa versão?','O orçamento de movimentos/passes fez sentido?'],
          thorResponde: 'Li teu feedback do benchmark' +
            (rec.versao ? ' da ' + rec.versao : '') +
            (rec.veredito ? ' (' + rec.veredito + ')' : '') +
            '. Minhas caixinhas: 1) o que mudou no gerador te convenceu ou foi só número? ' +
            '2) onde o azul ainda tá burro nessa versão? 3) o orçamento de movimentos/passes fez sentido? ' +
            'Responde aqui ou deixa pra reflexão das 04:00, que eu volto no inbox.' });
      }
      if ((route === '/lab/versions' || route === '/lab/status') && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm vê o laboratório.' }, 403);
        const idx = await store.get('lab/versions.json').catch(() => null);
        if (!idx) return json({ ok: true, latest: null, items: [], fonte: 'blobs-vazio' });
        // patch2116: dedupe por data+versao (mesma V vinha 2x: uma
        // com sha "lab #hash", outra sem "laboratorio privado").
        const porSha = new Map();
        for (const i of (idx.items || [])) {
          const k = i.date + '-v' + Number(i.version);
          const atual = porSha.get(k);
          if (!atual || (i.sha256 && !atual.sha256)) porSha.set(k, i);
        }
        const items = [...porSha.values()]
          .sort((a,b) => Number(a.version) - Number(b.version));
        return json({ ok: true, ...idx, items,
          latest: items.at(-1) || idx.latest || null, fonte: 'blobs' });
      }
      // patch2116: latest/lab servido dos blobs (HTML publicado pela
      // VPS), so adm. latest.html busca aqui e abre a ultima versao.
      if ((route === '/lab/latest' || route === '/lab/html') && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm vê o laboratório.' }, 403);
        let rec = null;
        if (route === '/lab/html') {
          const date = url.searchParams.get('date') || '';
          const version = Number(url.searchParams.get('version'));
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(version))
            return json({ error: 'Data/versão inválidas.' }, 400);
          rec = await store.get('lab/html/' + date + '-v' + version + '.json').catch(() => null);
        } else {
          rec = await store.get('lab/latest.json').catch(() => null);
          if (!rec || !rec.html) {
            const idx = await store.get('lab/versions.json').catch(() => null);
            const items = (idx && idx.items) || [];
            const ult = items.slice().sort((a,b)=>Number(b.version)-Number(a.version))[0];
            if (ult) rec = await store.get('lab/html/' + ult.date + '-v' + Number(ult.version) + '.json').catch(() => null);
          }
        }
        if ((!rec || !rec.html) && route === '/lab/latest') {
          // patch2136: latest.json/versions podem faltar HTML (set via
          // delete+setNew); varre as chaves lab/html e pega a maior V.
          const chaves = (await store.list('lab/html/').catch(() => []))
            .map(k => k.match(/(\d{4}-\d{2}-\d{2})-v(\d+)\.json$/))
            .filter(Boolean).sort((a,b) => Number(b[2]) - Number(a[2]));
          for (const m of chaves.slice(0, 5)) {
            rec = await store.get('lab/html/' + m[1] + '-v' + m[2] + '.json').catch(() => null);
            if (rec && rec.html) break;
          }
        }
        if (!rec || !rec.html)
          return json({ error: 'Laboratório ainda não publicado nos blobs. Publica pela VPS e recarrega.' }, 404);
        return json({ ok: true, date: rec.date, version: rec.version, html: rec.html });
      }
      if (route === '/inbox/backfill' && request.method === 'POST') {
        if (me.role !== 'owner')
          return json({ error: 'Só o adm dispara backfill do inbox.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || '')
          ? body.date : todaySaoPaulo();
        if (date > todaySaoPaulo())
          return json({ error: 'Backfill não lê o futuro.' }, 400);
        const resultado = await backfillInboxDia(date, null,
          { regenerar: body.regenerar !== false });
        // Log/resposta so contagem por tipo/avaliador, sem conteudo.
        return json({ ok: true, ...resultado });
      }
      // aud59: apagar DM de verdade no servidor (pedido do jojos).
      // Tombstone por recibo: some do inbox do dono e nao volta ao
      // recarregar nem no backfill; original preservado no store
      // (historico nunca destruido, absorcao nao perde o feedback).
      if (route === '/inbox/delete' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const receiptId = String(body.receiptId || '').slice(0, 200);
        if (!receiptId) return json({ error: 'receiptId obrigatorio.' }, 400);
        let receipt = null;
        for (const k of await store.list('inbox/')) {
          try {
            const r = await store.get(k);
            if (r?.receiptId === receiptId) { receipt = r; break; }
          } catch { /* registro torto pulado */ }
        }
        if (!receipt) return json({ error: 'Recibo nao encontrado.' }, 404);
        if (receipt.reviewerId !== me.reviewerId && me.role !== 'owner')
          return json({ error: 'Essa mensagem e de outro avaliador.' }, 403);
        const tomb = { receiptId, reviewerId: receipt.reviewerId,
          apagadoPor: me.reviewerId, at: new Date().toISOString() };
        const criada = await store.setNew(
          'inbox-apagadas/' + receiptId + '.json', tomb);
        const relida = await store.get('inbox-apagadas/' + receiptId + '.json');
        if (!relida || relida.receiptId !== receiptId)
          return json({ error: 'Nao confirmei o apagar relendo; tenta de novo.' }, 502);
        return json({ ok: true, apagada: true, jaEstava: !criada, receiptId });
      }
      if (route === '/inbox' && request.method === 'GET') {
        const all = url.searchParams.get('all') === '1' && me.role === 'owner';
        // Mensagem de inbox NUNCA se apaga nem some: registro torto é
        // pulado e contado (não derruba a rota) e histórico aparece
        // sempre. SEM trava de uma rodada (decisão do jojos em
        // 28/12/2026): adm e convidados leem o recibo pendente na
        // hora, sem precisar votar na rodada seguinte. Privacidade
        // continua por avaliador: cada um só vê os próprios recibos
        // (all=1 continua só do adm). Recibo só existe de lance já
        // votado, então ler na hora não é spoiler de voto atual.
        let ilegiveis = 0;
        // Backfill na leitura: bifurcacao feita hoje (ou antiga) sem
        // DM aparece agora, sem esperar 04:00 e sem duplicar. So os
        // votos do proprio avaliador (all=1 adm: todos).
        let backfillCriadas = 0;
        try {
          backfillCriadas = await backfillDmBifurcacao(all ? null : me.reviewerId);
          backfillCriadas += (await backfillInboxDia(todaySaoPaulo(),
            all ? null : me.reviewerId)).created;
        }
        catch (e) { console.error('backfill dm inbox falhou', e?.message || e); }
        let inboxKeys, confirmKeys;
        try {
          [inboxKeys, confirmKeys] = await Promise.all([
            store.list('inbox/'), store.list('inbox-confirm/')]);
        } catch (e) {
          console.error('inbox listagem falhou:', e?.message || e);
          return json({ error: 'Servidor renovando o acesso \u2014 tenta de novo em instantes. Nada foi perdido.',
            code: 'token_renovando' }, 503);
        }
        const apagadas = new Set(
          (await getMany(await store.list('inbox-apagadas/').catch(() => [])))
            .filter(t => t && typeof t === 'object')
            .map(t => t.receiptId));
        const receipts = [];
        for (const r of await getMany(inboxKeys)) {
          if (r && typeof r === 'object' && apagadas.has(r.receiptId)) continue;
          if (r && typeof r === 'object' &&
              (all || r.reviewerId === me.reviewerId)) receipts.push(r);
          else if (r != null && typeof r !== 'object') ilegiveis++;
          else if (r == null) ilegiveis++;
        }
        const confirmations = (await getMany(confirmKeys))
          .filter(c => c && typeof c === 'object' &&
            (all || c.reviewerId === me.reviewerId));
        // Rever minha resposta + Tu × THOR embaixo de cada recibo.
        // Vale também pra recibo antigo (sem snapshot): resolve da fonte.
        // Só o próprio avaliador (ou adm com all=1) chega aqui; recibo só
        // existe depois do voto, então mostrar a escolha dele não é spoiler.
        try {
          const maps = await lanceMaps();
          const reviewByKey = new Map((await allReviews()).map(r =>
            ['review:' + r.playKey + '/' + r.reviewerId + '/' + r.revision, r]));
          const voteById = new Map((await bifurcationVotes()).map(v =>
            ['vote:' + v.voteId, v]));
          const replyById = new Map((await bifurcationReplies()).map(r =>
            ['reply:' + r.replyId, r]));
          const playByKey = new Map((await allPlays()).map(pl => [pl.playKey, pl]));
          for (const r of receipts) {
            const rev = reviewByKey.get(r.sourceKey);
            const vote = voteById.get(r.sourceKey);
            const reply = replyById.get(r.sourceKey);
            if (!r.lance)
              r.lance = rev ? lanceAvaliacao(rev.playKey, rev.playId, r.date, maps)
                : vote ? lanceBifurcacao(vote.date, vote.itemId, vote.category, maps)
                : reply?.kind === 'avaliacao'
                  ? lanceAvaliacao(reply.playKey, reply.playId, reply.date, maps)
                : reply ? lanceBifurcacao(reply.date, reply.itemId, reply.category, maps)
                : null;
            if (rev) {
              const play = playByKey.get(rev.playKey);
              const thor = thorReveal(play);
              const labelOf = key => {
                const pl = (Array.isArray(play?.players) ? play.players : []).find(x => x && x.playerKey === key);
                return pl ? [pl.label, pl.role, pl.team === 'red' ? 'vermelho'
                  : pl.team === 'blue' ? 'azul' : null].filter(Boolean).join(' · ')
                  || key : key;
              };
              r.minhaResposta = { tipo: 'avaliacao', rating: rev.rating,
                stars: rev.stars,
                scaleVersion: rev.scaleVersion || ESCALA_ANTIGA,
                scaleLabel: rev.scaleVersion === ESCALA_UNIFICADA ? escalaLabel(rev.stars) : null,
                comment: rev.comment || '',
                aspects: rev.aspects || {},
                playerRatings: (Array.isArray(rev.playerRatings) ? rev.playerRatings : []).filter(pr => pr && typeof pr === 'object').map(pr => ({
                  ...pr, label: labelOf(pr.playerKey) })),
                recordedAt: rev.recordedAt, revision: rev.revision };
              // Avaliacao humana: SEM quadro THOR ESCOLHEU (nao ha A/B;
              // 'ainda nao sabe' nao faz sentido no recibo).
              r.thorEscolheu = null;
              r.concordaram = null;
              // Leitura guardada do THOR so pos-voto (recibo): sem spoiler.
              r.thorLeitura = thor;
            } else if (reply?.kind === 'avaliacao') {
              r.minhaResposta = { tipo: 'retrucada-avaliacao',
                rating: reply.rating || null, stars: reply.stars ?? null,
                comment: reply.text || '', recordedAt: reply.recordedAt };
              r.thorEscolheu = null; // retrucada de avaliacao: sem A/B
              r.concordaram = null;
            } else if (vote || reply) {
              const src = vote || reply;
              r.minhaResposta = { tipo: vote ? 'bifurcacao' : 'retrucada',
                choice: src.choice || r.choice || null,
                bothHaveError: !!src.bothHaveError,
                objective: src.objective || null,
                comment: (vote ? vote.comment : reply.text) || '',
                recordedAt: src.recordedAt };
              const thorOpcao = ['A', 'B'].includes(
                src.thorPreferred || r.thorChoice)
                ? (src.thorPreferred || r.thorChoice) : null;
              r.thorEscolheu = thorOpcao
                ? { tipo: 'bifurcacao', choice: thorOpcao } : null;
              r.concordaram = ['A', 'B'].includes(r.minhaResposta.choice) &&
                thorOpcao
                ? r.minhaResposta.choice === thorOpcao : null;
              if (vote) {
                r.lanceDetalhe = detalheBifurcacao(
                  maps.itemByDateItem.get(vote.date + '/' + vote.itemId), vote);
                r.minhaResposta.confidenceLabel = vote.confidenceLabel || null;
                r.minhaResposta.playerRatings = vote.playerRatings || [];
              }
            } else if (r.minha || r.choice || r.stars) {
              // Fonte sumiu: usa o snapshot guardado no recibo.
              r.minhaResposta = { tipo: r.sourceType, ...(r.minha || {}),
                choice: r.minha?.choice || r.choice || null,
                stars: r.minha?.stars ?? r.stars ?? null };
              const ehBifurcacao = r.sourceType === 'bifurcacao' ||
                r.sourceType === 'retrucada';
              const thorOpcaoSnap = ehBifurcacao &&
                ['A', 'B'].includes(r.thorChoice) ? r.thorChoice : null;
              r.thorEscolheu = thorOpcaoSnap
                ? { tipo: 'bifurcacao', choice: thorOpcaoSnap } : null;
              r.concordaram = thorOpcaoSnap &&
                ['A', 'B'].includes(r.minhaResposta.choice)
                ? r.minhaResposta.choice === thorOpcaoSnap : null;
            }
          }
        } catch (e) {
          // Enriquecer (lance/rever) falhou: recibo continua aparecendo
          // com o snapshot guardado. Mensagem nunca some por isso.
          console.error('inbox enriquecer falhou:', e?.message || e);
        }
        for (const r of receipts) { try {
          // Recibo antigo: se a "interpretacao" guardada e so copia do
          // comentario, ela deixa de ser chamada de interpretacao.
          const normTxt = t => String(t || '').trim().replace(/\s+/g, ' ')
            .replace(/[.!?]+$/, '').toLowerCase();
          const comentarioBase = r.comentarioOriginal ||
            r.minhaResposta?.comment || r.minha?.comment || '';
          if (r.interpretacao && comentarioBase &&
              normTxt(r.interpretacao) === normTxt(comentarioBase)) {
            r.interpretacao = ''; r.interpretacaoConfianca = 'baixa';
            r.pergunta = 'Quer completar algo?';
            r.comentarioOriginal = comentarioBase;
            r.text = textoReciboInbox(r);
          }
          if (!r.interpretacao && !r.comentarioOriginal) {
            const derivado = reciboInbox(r.minhaResposta?.comment ||
              r.minha?.comment || '');
            r.interpretacao = derivado.interpretacao;
            r.comentarioOriginal = derivado.comentarioOriginal;
            r.interpretacaoConfianca = derivado.interpretacaoConfianca;
            r.pergunta = derivado.pergunta;
            if (r.interpretacao || r.comentarioOriginal)
              r.text = textoReciboInbox(r);
          }
          // Avaliacao antiga tambem perde o quadro sem A/B na leitura.
          if (r.sourceType === 'avaliacao') {
            r.thorEscolheu = null; r.concordaram = null;
          }
          // Voz do THOR em TODO recibo, antigo ou novo, de qualquer
          // avaliador (kun incluso): derivada so do proprio recibo,
          // sem vazar voto/comentario de outro. Historico nao e
          // reescrito no store; a resposta e montada na leitura.
          r.thorResponde = r.sourceType === 'teste04' && r.teste04ResultadoTexto
            ? r.teste04ResultadoTexto : respostaThorInbox(r);
          r.statsThor = statsThorInbox(r);
          // Linha velha de interpretacao duplicada sai: fica so o
          // bloco THOR responde + comentario inteiro uma vez.
          if (r.thorResponde) r.text = '';
        } catch (e) { ilegiveis++;
          console.error('inbox recibo torto', r?.receiptId, e?.message || e);
          if (!r.text && !r.thorResponde)
            r.text = 'Mensagem do THOR (registro antigo, leitura parcial). Nada foi apagado.';
        } }
        // Regenerar exibicao sem duplicar: cofre duplicado (mesmo
        // avaliador+playId+comentario) mostra UMA vez, a confirmada
        // ou mais antiga; original preservado no store. Tags internas
        // e molde nota 5.4 somem da leitura, voto/comentario intactos.
        receipts.sort((a, b) => String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
        const cofreChaves = new Set();
        for (let i = 0; i < receipts.length; i++) {
          const r = receipts[i];
          r.comentarioOriginal = limparTagsInternas(r.comentarioOriginal || '');
          if (r.minha?.comment) r.minha = { ...r.minha,
            comment: limparTagsInternas(r.minha.comment) };
          if (r.minhaResposta?.comment) r.minhaResposta = { ...r.minhaResposta,
            comment: limparTagsInternas(r.minhaResposta.comment) };
          if (r.sourceType === 'cofre-duvida') {
            if (/continuo na d[uú]vida nessa \(nota|nota 5\.4\/10/i.test(r.interpretacao || '')) {
              r.interpretacao = ''; r.interpretacaoConfianca = 'baixa';
              r.pergunta = 'Quer completar algo?';
            }
            if (!r.minhaResposta && (r.minha?.veredito || r.minha?.comment))
              r.minhaResposta = { tipo: 'cofre-duvida',
                veredito: r.minha?.veredito || null,
                comment: r.minha?.comment || r.comentarioOriginal || '' };
            r.thorEscolheu = null; r.concordaram = null;
            const chave = chaveDedupCofre(r.reviewerId,
              r.lance?.playId, r.lance?.entryId,
              r.comentarioOriginal || r.minha?.comment || '');
            // Lista crescente: primeira vista e a mais antiga e fica;
            // duplicada sai da exibicao (store preservado).
            if (cofreChaves.has(chave)) { receipts.splice(i, 1); i--; continue; }
            cofreChaves.add(chave);
          }
          r.thorResponde = r.sourceType === 'teste04' && r.teste04ResultadoTexto
            ? r.teste04ResultadoTexto : respostaThorInbox(r);
        }
        // Desafio duplicado antigo vira UMA na exibicao (historico no
        // store intacto); badge/porTipo contam o agrupado.
        const receiptsAgrupados = agruparRecibosDesafio(receipts);
        receipts.length = 0; receipts.push(...receiptsAgrupados);
        for (const r of receipts) if (r.agrupadas > 1)
          r.thorResponde = respostaThorInbox(r);
        receipts.sort((a, b) => String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
        const confirmedIds = new Set(confirmations.map(c => c.receiptId));
        const foiConfirmado = r => confirmedIds.has(r.receiptId) ||
          (r.groupedReceiptIds || []).some(id => confirmedIds.has(id));
        return json({ ok: true, schedule: '04:00 America/Sao_Paulo',
          note: 'Esta confirmação serve apenas para verificar se ' +
            'entendi teu comentário. Ela não altera tua nota nem ' +
            'determina se a decisão foi correta.',
          receipts: receipts.map(r => ({ ...r,
            confirmed: foiConfirmado(r),
            confirmation: confirmations.filter(c => c.receiptId === r.receiptId)
              .sort((a, b) => String(a.at).localeCompare(String(b.at))).at(-1) || null })),
          pending: receipts.filter(r => !foiConfirmado(r)).length,
          total: receipts.length, backfillCriadas,
          porTipo: receipts.reduce((acc, r) => {
            const t = r.sourceType || 'outro';
            acc[t] = acc[t] || { total: 0, naoLidas: 0 };
            acc[t].total++; if (!foiConfirmado(r)) acc[t].naoLidas++;
            return acc; }, {}),
          // Compat: campos antigos zerados — não existe mais mensagem
          // guardada/trancada; toda mensagem do avaliador é legível.
          seguradas: 0, seguradaMaisAntiga: null, ilegiveis,
          inboxSemTrava: true,
          historicoNuncaApaga: true });
      }
      if (route === '/inbox/confirm' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const receiptId = String(body.receiptId || '');
        const answer = body.answer === 'sim' ? 'sim'
          : body.answer === 'nao' ? 'nao' : null;
        if (!receiptId || !answer)
          return json({ error: 'Responde sim ou nao.' }, 400);
        let receipt = null;
        for (const k of await store.list('inbox/')) {
          try {
            const r = await store.get(k);
            if (r?.receiptId === receiptId) { receipt = r; break; }
          } catch { /* registro torto pulado, resto segue */ }
        }
        if (!receipt) return json({ error: 'Recibo não encontrado.' }, 404);
        if (receipt.reviewerId !== me.reviewerId)
          return json({ error: 'Esse recibo é de outro avaliador.' }, 403);
        const textoCorrecao = typeof body.text === 'string'
          ? body.text.trim().slice(0, 2000) : '';
        if (answer === 'nao' && !textoCorrecao)
          return json({ error: 'Escreve a correção antes de enviar.' }, 400);
        // Registro separado e datado; original/nota nunca sobrescritos.
        // Sim = leitura conferida apenas: nunca voto novo nem treino.
        const confirmation = { receiptId, reviewerId: me.reviewerId, answer,
          text: answer === 'nao' ? textoCorrecao : '',
          tipo: answer === 'sim' ? 'leitura-conferida'
            : 'correcao-de-interpretacao',
          significado: 'confirmacao-de-entendimento',
          esclarecimentoPosterior: answer === 'nao',
          originalPreservado: true, votoNovo: false, treinaRede: false,
          at: new Date().toISOString() };
        const key = 'inbox-confirm/' + receiptId + '-' +
          confirmation.at.replace(/[:.]/g, '-') + '.json';
        if (!await store.setNew(key, confirmation))
          return json({ error: 'Conflito, tente de novo.' }, 409);
        // Sem conversa nova: retorno e so 'anotado'.
        return json({ ok: true, anotado: true, message: 'Anotado.',
          confirmation }, 201);
      }
      if (route === '/report' && request.method === 'GET') {
        const plays = await allPlays();
        const perPlay = [], themeCounts = {}, candidates = [];
        for (const play of plays) {
          const history = visibleTo(me, await reviewsOf(play.playKey));
          if (!history.some(r => r.reviewerId === me.reviewerId)) continue;
          const latest = REVIEWER_IDS.map(id => history.filter(r => r.reviewerId === id).at(-1)).filter(Boolean);
          const analysis = latest.length ? analyzePlay({ missionId: play.missionId, playId: play.playId,
            decision: play.thor ? { summary: play.thor.summary, rating: play.thor.rating, expectedEvidence: play.thor.expectedEvidence } : null,
            evidence: play.evidence || [], reviews: latest.map(r => ({ ...r, players: play.players || [] })) }) : null;
          const thorDivergence = play.thor?.rating ? latest.filter(r => r.rating !== play.thor.rating)
            .map(r => ({ reviewerId: r.reviewerId, human: r.rating, thor: play.thor.rating })) : [];
          for (const r of latest) for (const o of r.interpretation?.observations || []) {
            themeCounts[o.topic] = (themeCounts[o.topic] || 0) + 1;
          }
          const starValues = latest.map(r => r.stars);
          const numericSignal = { scale: '1-5 estrelas', reviewers: latest.length,
            meanStars: starValues.length ? starValues.reduce((a, b) => a + b, 0) / starValues.length : null,
            starsByReviewer: Object.fromEntries(latest.map(r => [r.reviewerId, r.stars])),
            // Média só de jogador efetivamente avaliado com nota:
            // branco não existe no registro e Não sei (stars null)
            // nunca entra como zero nem inventa média.
            playerMeanStars: Object.fromEntries([...new Set(latest.flatMap(r =>
              (r.playerRatings || []).filter(p => Number(p.stars) >= 1 && Number(p.stars) <= 5)
                .map(p => p.playerKey)))].map(k => {
              const v = latest.flatMap(r => (r.playerRatings || [])
                .filter(p => p.playerKey === k && Number(p.stars) >= 1 && Number(p.stars) <= 5)
                .map(p => Number(p.stars)));
              return [k, v.reduce((a, b) => a + b, 0) / v.length]; })),
            use: 'sinal numérico candidato para aprendizado supervisionado futuro; exige aprovação do proprietário, nenhum treino iniciado' };
          perPlay.push({ numericSignal, playKey: play.playKey, missionId: play.missionId, replayId: play.replayId,
            matchId: play.matchId, playId: play.playId, title: play.title, thor: thorReveal(play),
            historyCount: history.length, latest, analysis, thorDivergence });
        }
        for (const [topic, count] of Object.entries(themeCounts))
          candidates.push({ topic, mentions: count, status: 'candidato',
            requiresOwnerApproval: true, appliedToModel: false,
            note: 'Candidato de conhecimento para revisão; nada foi aplicado ao modelo ativo.' });
        return json({ generatedAt: new Date().toISOString(), plays: perPlay, themeCounts,
          learningCandidates: candidates, trainingAuthorized: false, modelTouched: false });
      }
      return json({ error: 'Rota não encontrada.' }, 404);
    } catch (error) {
      console.error('thor-review erro', route, error);
      // Token do Netlify Blobs expirado nunca vira texto cru/alerta pro
      // avaliador: erro amigável com código, retry é da function/página
      // (leitura) e envio sem recibo não se reenvia no escuro.
      if (/netlify blobs|failed to decode token|token expired/i.test(String(error?.message || error))) {
        return json({ error: 'Servidor renovando o acesso — tenta de novo em instantes. Nada foi perdido.', code: 'token_renovando' }, 503);
      }
      return json({ error: 'Erro interno do servidor — tenta de novo em instantes. Nada foi perdido.' }, 500);
    }
  };
}

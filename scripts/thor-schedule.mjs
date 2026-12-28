#!/usr/bin/env node
// Horários do THOR (America/Sao_Paulo) e disparo das rotinas diárias.
//   04:00 absorção (backlog inteiro)  18:00 diário+bifurcação+avaliação
//   22:30 prepara desafio PÚBLICO     00:00 posta o desafio público
// Uso: node scripts/thor-schedule.mjs [conexao|absorcao|diario|preparar|postar|rerun [AAAA-MM-DD]]
// Conexão com as respostas do site: login fresco a cada rodada via
// THOR_OWNER_PASSWORD no thor-schedule.env (cookie velho expira em 12h).
// Sem conexão configurada, FALHA alto (exit 1) — nunca finge sucesso.
import { THOR_SCHEDULE } from '../thor-human-review/bifurcation/cofre.mjs';
import { thorApi } from './thor-conexao.mjs';

const job = process.argv[2] || 'mostrar';
const routes = { absorcao: '/absorption/run', diario: '/diary/run', rerun: '/absorption/run' };
if (job === 'mostrar') {
  console.log(JSON.stringify({ schedule: THOR_SCHEDULE }, null, 1));
  process.exit(0);
}
if (job === 'preparar' || job === 'postar' || job === 'refazer') {
  // Desafios REAIS do dia + solução do THOR gerada JUNTO ao postar.
  // 22:30 preparar = gera/postar amanhã (público só vê quando o dia
  // chega); 00:00 postar = hoje. Dia já postado nunca regenera.
  // Uso manual: node scripts/thor-schedule.mjs postar [AAAA-MM-DD]
  try {
    const hoje = new Intl.DateTimeFormat('en-CA',
      { timeZone: 'America/Sao_Paulo' }).format(new Date());
    let date = /^\d{4}-\d{2}-\d{2}$/.test(process.argv[3] || '')
      ? process.argv[3] : hoje;
    if (job === 'preparar' && !process.argv[3]) {
      const d = new Date(hoje + 'T12:00:00Z');
      d.setUTCDate(d.getUTCDate() + 1);
      date = d.toISOString().slice(0, 10);
    }
    const atual = await thorApi('/thor-desafios?date=' + date);
    if (atual.postado && job !== 'refazer') {
      console.log(job, 'ok: desafios de', date, 'já postados, sem regenerar.');
      process.exit(0);
    }
    if (job === 'refazer' && !atual.postado) {
      console.error('FALHOU refazer: ' + date + ' ainda não postado; usa postar.');
      process.exit(1);
    }
    const { generateDailyScenarios, findGoalPath } =
      await import('../worker/hbr2-challenge-engine.mjs');
    let cenarios;
    if (job === 'refazer') {
      // Refaz SÓ a tentativa dele nas mesmas cenas já postadas:
      // desafio público não muda, feedback de ninguém se perde.
      cenarios = atual.desafios.map(d => ({ name: d.name, s: d.s }));
      console.log('refazer: THOR tentando de novo nos 5 de ' + date + '…');
    } else {
      console.log(job + ': gerando os 5 desafios reais de ' + date + '…');
      const dia = await generateDailyScenarios({
        seed: 'desafio-do-dia:' + date, date,
        totalBudgetMs: 240000, scenarioBudgetMs: 45000, budgetMs: 1500 });
      if (!dia.ok || dia.scenarios.length !== 5)
        throw new Error('Gerador não fechou os 5 desafios de ' + date +
          ' (' + (dia.scenarios?.length || 0) + '/5). Nada postado.');
      cenarios = dia.scenarios;
    }
    const NM = ['GK', 'VL', 'PV'];
    const ordensTexto = orders => {
      const out = []; let c = 0;
      orders.forEach((o, li) => {
        (o.mv || []).forEach((m, i) => {
          if (m) out.push('#' + (++c) + ' Lance ' + (li + 1) + ' · ' + NM[i] + ' corre');
        });
        const chain = [o.k, ...(Array.isArray(o.seq) ? o.seq : o.f ? [o.f] : [])]
          .filter(Boolean);
        chain.forEach((a, idx) => {
          c++;
          if (a.t === 'passe') {
            const tabela = idx > 0 && a.to === chain[idx - 1].i;
            out.push('#' + c + ' Lance ' + (li + 1) + ' · ' +
              (tabela ? 'tabela ' : '') + NM[a.i] + ' → ' + NM[a.to ?? o.to] +
              ' · espera ' + ((a.h || 0) > 0
                ? (a.h / 60).toFixed(1).replace('.', ',') + 's' : '0s') +
              ' · força ' + Math.round((a.force || 1) * 100) + '%');
          } else out.push('#' + c + ' Lance ' + (li + 1) + ' · chute ' + NM[a.i]);
        });
      });
      return out;
    };
    const desafios = cenarios.map((sc, i) => {
      // Tentativa DELE com retry de verdade: ele tenta várias vezes
      // (sementes e números de passes diferentes) até achar gol ou
      // estourar o orçamento honesto. Pode errar — mas tenta, e a
      // melhor tentativa parcial nunca é jogada fora.
      let sol = null, parcial = null, tentativas = 0;
      const prazo = Date.now() + 30000;
      const alvos = [1, 2, 3, 2, 3, 1, 3, 2];
      while (!sol && tentativas < 40 && Date.now() < prazo) {
        tentativas++;
        const diagnostics = {};
        sol = findGoalPath(sc.s, {
          seed: 'thor-solucao:' + date + ':' + (i + 1) + ':t' + tentativas +
            (job === 'refazer' ? ':refeito' : ''),
          budgetMs: 4000, minimumPasses: 1, maximumPasses: 3,
          targetPasses: alvos[(tentativas - 1) % alvos.length],
          diagnostics });
        const bp = diagnostics.bestPartial;
        if (!sol && bp && (!parcial ||
            bp.orders.length > parcial.orders.length ||
            (bp.orders.length === parcial.orders.length &&
             bp.score > parcial.score))) parcial = bp;
      }
      const fonte = sol || parcial;
      const orders = fonte ? fonte.orders : [];
      const passes = fonte ? fonte.passCount : 0;
      const movimentos = fonte ? fonte.movementCount : 0;
      // Sem gol, nota pelo que ele REALMENTE montou (nunca 120 fixo
      // inventado, nunca lances 0 se ele tentou). Teto 900: sem gol
      // não passa de 1000.
      const nota = sol
        ? Math.min(2000, 1200 + Math.max(0,
            560 - passes * 90 - movimentos * 45 - (orders.length - 1) * 160))
        : Math.min(900, 200 + passes * 200 + movimentos * 30 +
            orders.length * 40);
      console.log(' desafio', i + 1, sc.name, sol
        ? 'THOR achou gol em ' + tentativas + ' tentativa(s), nota ' + nota
        : 'THOR tentou ' + tentativas + 'x, sem gol; melhor parcial ' +
          orders.length + ' lance(s), nota ' + nota);
      return { n: i + 1, name: sc.name, s: sc.s,
        solucao: { gol: !!sol, nota, passes, movimentos, tentativas,
          parcial: !sol, orders, ordens: ordensTexto(orders) } };
    });
    const posted = await thorApi('/thor-desafios/postar',
      { method: 'POST', body: { date, desafios, refazer: job === 'refazer' } });
    console.log(job, 'ok:', date, posted.created
      ? 'postado com a solução dele junto.' : 'já estava postado.');
  } catch (error) {
    console.error('FALHOU ' + job + ': ' + (error?.message || error));
    process.exit(1);
  }
  process.exit(0);
}
try {
  if (job === 'conexao') {
    const data = await thorApi('/conexao');
    console.log(JSON.stringify(data, null, 1));
    process.exit(0);
  }
  const route = routes[job];
  if (!route) { console.error('Job inválido: ' + job); process.exit(2); }
  // Antes de absorver/rerodar, prova a conexão com as respostas do site.
  const conexao = await thorApi('/conexao');
  console.log('conexao ok; pendente:', JSON.stringify(conexao.pendenteProximaAbsorcao));
  const body = job === 'rerun'
    ? { rerunDate: process.argv[3] || undefined, rerun: !process.argv[3] } : {};
  const data = await thorApi(route, { method: 'POST', body });
  console.log(job, 'ok', JSON.stringify(data).slice(0, 800));
} catch (error) {
  console.error('FALHOU ' + job + ': ' + (error?.message || error));
  process.exit(1);
}

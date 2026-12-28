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
import { createHash } from 'node:crypto';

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
    const { generateDailyScenarios, findGoalPath, verificarTentativa } =
      await import('../worker/hbr2-challenge-engine.mjs');
    let cenarios;
    if (job === 'refazer') {
      // REFAZER HOJE: gera 5 NOVOS e substitui o dia postado (versao
      // nova no servidor). Feedback/estrela dos antigos sai da leitura
      // e da absorcao; memoria/cofre/neural NAO sao tocados.
      console.log('refazer: gerando 5 desafios novos pra substituir ' +
        date + ' (memoria intacta)…');
      const dia = await generateDailyScenarios({
        seed: 'desafio-do-dia:' + date + ':refeito:' +
          ((atual.versao || 1) + 1),
        date, totalBudgetMs: 240000, scenarioBudgetMs: 45000,
        budgetMs: 1500 });
      if (!dia.ok || dia.scenarios.length !== 5)
        throw new Error('Gerador não fechou os 5 novos de ' + date +
          '. Nada substituído.');
      cenarios = dia.scenarios;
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
      // PROVA SELADA: a solucao que o GERADOR achou pra provar que tem
      // gol sai da cena ANTES da tentativa e vai selada pro servidor
      // (hash + ordens guardadas separadas). O resolvedor recebe SO a
      // cena (sc.s), com seed propria: nao cola da prova.
      const provaOrders = Array.isArray(sc.solution?.orders)
        ? sc.solution.orders : null;
      const prova = provaOrders ? {
        hash: createHash('sha256').update(JSON.stringify(
          { s: sc.s, orders: provaOrders })).digest('hex'),
        orders: provaOrders, ordens: ordensTexto(provaOrders),
        seladaEm: new Date().toISOString() } : null;
      delete sc.solution;
      // Previsao registrada ANTES de simular (nao e explicacao inventada
      // depois): azul mais perto da bola tende a pressionar nela.
      const NM2 = ['GK', 'VL', 'PV'];
      const azulPerto = sc.s.d.map((d, di) => ({ di,
        dist: Math.hypot(d.x - sc.s.b.x, d.y - sc.s.b.y) }))
        .sort((a, b) => a.dist - b.dist)[0];
      const previsao = 'Antes de simular, registrei: o azul ' +
        NM2[azulPerto.di] + ' e o mais perto da bola, entao achei que ' +
        'ele ia pressionar nela e tentei jogar longe dessa pressao.';
      // UMA tentativa dele, do jeito que ele pensou: se errar, o erro
      // fica visivel pro adm ensinar. Nada de refazer ate acertar e
      // esconder a burrice. A melhor parcial daquela tentativa entra.
      const diagnostics = {};
      const sol = findGoalPath(sc.s, {
        seed: 'thor-solucao:' + date + ':' + (i + 1) + ':unica' +
          (job === 'refazer' ? ':refeito' : ''),
        budgetMs: 4000, minimumPasses: 2, maximumPasses: 2, targetPasses: 2,
        diagnostics });
      const parcial = sol ? null : diagnostics.bestPartial || null;
      const fonte = sol || parcial;
      // VERIFICACAO na mesma sim do navegador: gol so se o replay
      // terminar em gol. Perdeu a bola, acabou: corta lances seguintes
      // e gol=false. Nunca gol falso.
      const ver = fonte ? verificarTentativa(sc.s, fonte.orders)
        : { gol: false, perdeu: false, orders: [], passes: 0, movimentos: 0 };
      const achouGol = !!sol && ver.gol;
      const orders = ver.orders;
      const passes = ver.passes;
      const movimentos = ver.movimentos;
      const tentativas = 1;
      // Sem gol, nota pelo que ele REALMENTE montou (nunca 120 fixo
      // inventado). Teto 900: sem gol nao passa de 1000.
      const nota = achouGol
        ? Math.min(2000, 1200 + Math.max(0,
            560 - passes * 90 - movimentos * 45 - (orders.length - 1) * 160))
        : Math.min(900, 200 + passes * 200 + movimentos * 30 +
            orders.length * 40);
      console.log(' desafio', i + 1, sc.name, achouGol
        ? 'THOR achou gol na tentativa unica (replay confirmou), nota ' + nota
        : 'THOR errou na tentativa unica' +
          (ver.perdeu ? ' (perdeu a bola, acabou)' : '') + '; parcial ' +
          orders.length + ' lance(s), nota ' + nota + ' (erro visivel)');
      return { n: i + 1, name: sc.name, s: sc.s, prova,
        solucao: { gol: achouGol, perdeu: !!ver.perdeu, nota, passes, movimentos, tentativas,
          parcial: !achouGol, orders, ordens: ordensTexto(orders),
          previsao } };
    });
    const posted = await thorApi('/thor-desafios/postar',
      { method: 'POST', body: { date, desafios, refazer: job === 'refazer',
        apagarFeedback: job === 'refazer' } });
    console.log(job, 'ok:', date, posted.created
      ? 'postado com a solução dele junto (versao ' +
        (posted.versao || 1) + ').' : 'já estava postado.');
    console.log('RESUMO: ' + desafios.map(d =>
      d.n + '=' + (d.solucao.gol ? 'gol' : d.solucao.perdeu ? 'perdeu' : 'sem-gol') +
      '/' + d.solucao.nota).join(' ') +
      ' | uma tentativa cada | memoria/cofre/neural intactos');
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

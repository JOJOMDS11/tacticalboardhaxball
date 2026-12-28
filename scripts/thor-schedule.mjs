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
if (job === 'preparar' || job === 'postar') {
  console.log(job === 'preparar'
    ? '22:30: preparar o desafio PÚBLICO do site pelos geradores da VPS (avaliação/bifurcação são às 18:00, outra coisa).'
    : '00:00: postar o desafio público preparado às 22:30.');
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

#!/usr/bin/env node
// Absorção diária do THOR às 04:00 America/Sao_Paulo (timer na VPS).
// Chama a API privada como adm (jojos): todo voto novo de avaliação
// humana + bifurcação entra no diário de aprendizado e no candidato,
// sem esperar 50 votos. Sorteada nunca treina; modelo ativo intacto,
// só muda com aprovação do João. Senha vem do ambiente privado do
// serviço (/etc/default/jojo-thor-daily-challenge), nunca do código.
const API_URL = (process.env.THOR_REVIEW_API_URL || process.env.THOR_API_BASE || 'https://haxballboard.netlify.app').replace(/\/api\/thor-review\/?$/, '').replace(/\/$/, '');
const OWNER_PASSWORD = process.env.THOR_REVIEW_PASSWORD_1 || process.env.THOR_OWNER_PASSWORD || '';

if (!API_URL || !OWNER_PASSWORD) {
  console.error('Absorção não rodou: THOR_REVIEW_API_URL e/ou THOR_REVIEW_PASSWORD_1 ' +
    'não configurados no ambiente privado do serviço.');
  process.exit(1);
}
const login = await fetch(API_URL + '/api/thor-review/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ slot: '1', password: OWNER_PASSWORD }),
  signal: AbortSignal.timeout(15000)
});
if (!login.ok) {
  console.error('Absorção não rodou: login adm falhou com HTTP ' + login.status + '.');
  process.exit(1);
}
const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
const response = await fetch(API_URL + '/api/thor-review/absorption/run', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: JSON.stringify(process.env.THOR_ABSORPTION_RERUN_DATE ? { rerunDate: process.env.THOR_ABSORPTION_RERUN_DATE } : {}), signal: AbortSignal.timeout(180000)
});
const data = await response.json().catch(() => ({}));
if (!response.ok) {
  console.error('Absorção falhou com HTTP ' + response.status + ': ' + (data.error || 'sem detalhe'));
  process.exit(1);
}
if (!data.created) {
  console.log('Absorção 04:00: nada novo pra absorver; diário sem duplicar.');
} else {
  const a = data.absorption;
  console.log('Absorção 04:00 feita: ' + a.counts.reviews + ' avaliação(ões) + ' +
    a.counts.bifurcationVotes + ' voto(s) de bifurcação absorvidos.');
  console.log(a.diary.title + ': ' + a.diary.lessons.join(' '));
  console.log('Candidato ' + a.candidate.candidateId +
    ' aguardando aprovação do João; modelo ativo intacto.');
  // Teste 04:00 de verdade: declara o que rodou (simulacao simples,
  // dois ramos, resultado no inbox) e o que nao rodou com motivo.
  const testes04 = Array.isArray(a.testes04) ? a.testes04 : [];
  const rodaram = testes04.filter(t => t.rodou);
  console.log('Testes 04:00: ' + rodaram.length + ' resultado(s) no inbox' +
    (rodaram.length ? ' (' + rodaram.map(t => t.date + '/' + t.itemId +
      ' vencedor ' + t.vencedor + ' em ' + t.repeticoes + ' repetições/ramo')
      .join('; ') + ')' : '') + '.');
  for (const t of testes04.filter(t => !t.rodou))
    console.log('Teste 04:00 NÃO rodou pra ' + t.origem + ': ' +
      (t.motivoNaoRodou || 'cena incompleta') + ' (declarado no inbox).');
}

// Fundamentos: depois da absorção, coleta contagens reais da memória
// e posta pro painel. Falha aqui não desfaz a absorção, mas declara.
try {
  const { coletar, postar } = await import('./coletar-fundamentos.mjs');
  const fundamentos = await coletar();
  await postar(fundamentos);
  console.log('Fundamentos atualizados: ' + fundamentos.records + ' registros, cobertura ' +
    fundamentos.coberturaFundamentos.medidos + '/' + fundamentos.coberturaFundamentos.total + '.');
} catch (e) { console.error('Fundamentos NÃO atualizaram: ' + e.message); }

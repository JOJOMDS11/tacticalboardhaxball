#!/usr/bin/env node
// 5 outputs completos do inbox: bifurcacao concorda/discorda/nao-deu,
// avaliacao nota alta com comentario, nota baixa sem comentario.
// Imprime os textos exatos (conferencia do jojos) e trava regressao:
// sem molde generico, com mecanismo/stats/concorda%/teste 04:00.
import assert from 'node:assert';
import { respostaBifurcacaoInbox, respostaAvaliacaoInbox }
  from '../thor-human-review/server/resposta-inbox.mjs';

const lanceDefensivo = {
  category: 'defensiva', focalLabel: 'PV azul',
  opcoes: { A: { label: 'PV azul sai na bola' },
            B: { label: 'PV azul cobre a linha do gol' } },
  explicacao: 'O perigo vinha pelo meio e o PV azul tinha que decidir ' +
    'entre sair na bola ou proteger o gol. Em B, ele fecha melhor o ' +
    'caminho pro gol e termina com mais espaço, longe do marcador. ' +
    'Por isso B foi a melhor opção.',
  conviccaoPct: 62,
  branchStats: { repetitions: 100,
    A: { outcomeCounts: { gol_contra: 22, posse_mantida: 30 },
         eventStats: { recoveredPossessionCount: 28 } },
    B: { outcomeCounts: { gol_contra: 9, posse_mantida: 44 },
         eventStats: { recoveredPossessionCount: 41 } } },
};
const fechamento = 'Se eu entendi errado, corrige aí embaixo.';

const casos = [
  ['1) BIFURCACAO CONCORDA', respostaBifurcacaoInbox({
    nome: 'jojos', choice: 'B', thorChoice: 'B', lance: lanceDefensivo,
    teste04Agendado: true, // cena clonavel: promessa de teste vale
    comentario: 'fechar o meio era o certo, sair na bola abria o gol',
    tema: { entendimento: 'entendi: o problema é a linha do passe. Se quem cobre fica fora dela, o passe entra limpo; se fecha a linha, obriga o atacante a voltar ou forçar.',
            teste: 'Na absorção das 04:00 vou testar fechar a linha do passe antes de pressionar quem tá com a bola.' },
    fechamento })],
  ['2) BIFURCACAO DISCORDA', respostaBifurcacaoInbox({
    nome: 'kun', choice: 'A', thorChoice: 'B', lance: lanceDefensivo,
    confidenceLabel: 'Tô certo',
    comentario: 'tinha que sair na bola, o VL tava chegando pra cobrir',
    fechamento })],
  ['3) BIFURCACAO NAO DEU PRA ESCOLHER', respostaBifurcacaoInbox({
    nome: 'jojos', choice: 'nenhuma', thorChoice: 'B',
    lance: lanceDefensivo,
    comentario: 'cara, não sei porque tu escolheu isso ai, não faz sentido algum pelo menos, não consegui entender o que tu quis dizer.',
    fechamento })],
  ['4) AVALIACAO NOTA ALTA COM COMENTARIO', respostaAvaliacaoInbox({
    nome: 'jojos', stars: 5, scaleLabel: 'Muito bom',
    comentario: 'triangulação GK VL PV perfeita, ninguém ficou marcado',
    aspects: { passes: 'boa', decisao: 'boa', cobertura: 'mais_ou_menos' },
    playerRatings: [
      { playerKey: 'GK-vermelho', label: 'GK vermelho', stars: 5 },
      { playerKey: 'VL-vermelho', label: 'VL vermelho', stars: 5 },
      { playerKey: 'PV-vermelho', label: 'PV vermelho', stars: 3,
        comment: 'demorou pra abrir' }],
    thor: { status: 'known', rating: 'boa',
      reason: 'a saída pelo volante manteve opção viva sem entregar a bola' },
    tema: { entendimento: 'entendi a ideia de continuidade: tocar em quem devolve opção, tipo GK → VL → PV, mantém a jogada viva sem ficar previsível.',
            teste: 'Na absorção das 04:00 vou testar a triangulação pelo volante contra o passe direto, olhando quem fica com opção depois do passe, não só quem recebe.' },
    fechamento })],
  ['5) AVALIACAO NOTA BAIXA SEM COMENTARIO', respostaAvaliacaoInbox({
    nome: 'kun', stars: 1, scaleLabel: 'Muito ruim', comentario: '',
    aspects: { decisao: 'ruim' },
    playerRatings: [
      { playerKey: 'GK-azul', label: 'GK azul', stars: 2 },
      { playerKey: 'VL-azul', label: 'VL azul', stars: 1 },
      { playerKey: 'PV-azul', label: 'PV azul', stars: 4 }],
    thor: { status: 'known', rating: 'boa',
      reason: 'achei a saída limpa pelo meio' },
    fechamento })],
];

for (const [titulo, texto] of casos) {
  console.log('\n=== ' + titulo + ' ===\n' + texto);
  assert.ok(texto.length > 220, titulo + ' curto/molde: ' + texto.length);
  assert.ok(/concordo \d+%/.test(texto), titulo + ' sem concorda%');
  assert.ok(texto.includes('04:00'), titulo + ' sem teste 04:00');
  assert.ok(texto.includes('corrige aí'), titulo + ' sem retrucar');
  assert.ok(!/achataria|anotei|nota 5\.4|sem fingir que já testei/.test(texto),
    titulo + ' com molde velho');
}
assert.ok(casos[0][1].includes('concordo 85%'));
assert.ok(casos[0][1].includes('tomou gol em 9% em B contra 22% em A'),
  'stats reais da simulacao');
assert.ok(casos[1][1].includes('concordo 30%'));
assert.ok(casos[1][1].startsWith('kun,'), 'kun recebe no nome dele');
assert.ok(!casos[1][1].includes('jojos'), 'kun isolado: nada do jojos');
assert.ok(casos[2][1].includes('não dava pra escolher'));
assert.ok(casos[2][1].includes('Por que eu fui de B'),
  'explica a escolha dele mesmo sem escolha do avaliador');
assert.ok(casos[2][1].includes('concordo 50%'));
assert.ok(casos[0][1].includes('vou testar fechar a linha'),
  'teste agendado de verdade pode prometer');
assert.ok(!/vou testar/.test(casos[3][1]),
  'KO: avaliacao sem dois ramos nao promete teste fisico');
assert.ok(casos[3][1].includes('GK vermelho 5/5'));
assert.ok(casos[3][1].includes('concordo 85%'));
assert.ok(casos[4][1].includes('Sem comentário escrito'));
assert.ok(!/li teu comentário/.test(casos[4][1]),
  'sem comentario nao finge que leu');
assert.ok(casos[4][1].includes('concordo 30%'));
assert.ok(!casos[4][1].includes('jojos'), 'kun isolado na avaliacao');
console.log('\nRESUMO: resposta inbox bifurcacao(concorda/discorda/nao-deu) + avaliacao(alta-comentario/baixa-sem) mecanismo+stats+concorda%+teste04 sem molde, kun isolado OK');

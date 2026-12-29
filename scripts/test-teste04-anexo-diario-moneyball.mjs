#!/usr/bin/env node
// 29/12: (1) diario feedback por avaliador sentido/pulga, (2) anexo
// provado nas respostas, (3) monologo Moneyball do laboratorio,
// (4) teste 04:00 simulacao real + auditoria KO das promessas.
import assert from 'node:assert';
import { diarioAbsorcao, feedbackPorAvaliador }
  from '../thor-human-review/server/diario-absorcao.mjs';
import { provaAnexoInbox, respostaBifurcacaoInbox, respostaAvaliacaoInbox }
  from '../thor-human-review/server/resposta-inbox.mjs';
import { cenaTeste04, simularTeste04, textoResultadoTeste04 }
  from '../thor-human-review/server/teste04-simulacao.mjs';
import { renderThorReflection, renderThorSelfAssessment }
  from '../worker/hbr2-model-cycle.mjs';

// --- (4) simulacao: cena clonavel, deterministica, sanidade ---
const item = { itemId: 'sanidade-1', category: 'com_bola',
  focalPlayerId: 'pv-red',
  initialState: { ball: { x: 300, y: 0, vx: 0, vy: 0 }, players: [
    { id: 'gk-red', team: 'red', role: 'GK', x: -520, y: 0 },
    { id: 'vl-red', team: 'red', role: 'VL', x: 100, y: 80 },
    { id: 'pv-red', team: 'red', role: 'PV', x: 285, y: 0 },
    { id: 'gk-blue', team: 'blue', role: 'GK', x: 520, y: 60 },
    { id: 'vl-blue', team: 'blue', role: 'VL', x: 380, y: -90 },
    { id: 'pv-blue', team: 'blue', role: 'PV', x: 430, y: 110 }] },
  options: [
    { id: 'A', kind: 'shoot', label: 'chutar no gol aberto', target: { x: 550, y: 0 } },
    { id: 'B', kind: 'pass', label: 'recuar pro VL', target: { x: 100, y: 80 } }] };
assert.ok(cenaTeste04(item).ok, 'cena completa agenda');
assert.ok(!cenaTeste04({ initialState: {}, options: [{ id: 'A' }, { id: 'B' }] }).ok,
  'cena vazia NAO agenda (KO)');
const r1 = simularTeste04(item), r2 = simularTeste04(item);
assert.deepEqual(r1, r2, 'deterministico: mesma cena, mesmo resultado');
assert.equal(r1.ramos.A.gol + r1.ramos.A.posse + r1.ramos.A.perda +
  r1.ramos.A.golContra, r1.repeticoes, 'contas fecham no denominador');
assert.ok(r1.ramos.A.gol > r1.ramos.B.gol,
  'sanidade: chute aberto faz mais gol que recuo');
assert.equal(r1.vencedor, 'A');
const textoResultado = textoResultadoTeste04(r1,
  { nome: 'kun', choice: 'B', thorChoice: 'A' });
assert.ok(textoResultado.includes('rodei o teste que prometi'));
assert.ok(textoResultado.includes('/40'), 'numero com denominador');
assert.ok(/simulação simples/.test(textoResultado), 'limite declarado');
assert.ok(!textoResultado.includes('jojos'), 'kun isolado no resultado');
assert.ok(textoResultadoTeste04({ ok: false, motivo: 'sem cena' })
  .includes('não rodou'), 'sem cena declara que nao rodou');

// --- (4) auditoria KO: promessa so com agendamento ---
const lance = { category: 'defensiva', focalLabel: 'PV azul',
  opcoes: { A: { label: 'sair na bola' }, B: { label: 'cobrir o gol' } } };
const tema = { entendimento: 'entendi: linha do passe.',
  teste: 'Na absorção das 04:00 vou testar fechar a linha do passe.' };
const semAgendar = respostaBifurcacaoInbox({ nome: 'kun', choice: 'A',
  thorChoice: 'B', lance, comentario: 'linha do passe', tema });
assert.ok(!/vou testar/.test(semAgendar), 'KO: sem agendar nao promete teste');
assert.ok(/reflexão das 04:00 vou reler/.test(semAgendar),
  'vira releitura na reflexao, tema preservado');
const agendado = respostaBifurcacaoInbox({ nome: 'kun', choice: 'A',
  thorChoice: 'B', lance, comentario: 'linha do passe', tema,
  teste04Agendado: true });
assert.ok(/vou testar fechar a linha/.test(agendado),
  'agendado de verdade pode prometer');
const avaliacao = respostaAvaliacaoInbox({ nome: 'jojos', stars: 2,
  comentario: 'parede', tema });
assert.ok(!/vou testar/.test(avaliacao),
  'KO: avaliacao sem dois ramos nao promete teste fisico');

// --- (2) anexo provado ---
const momentos = [{ tipo: 'trecho', inicio: 0.8, fim: 1.2, frames: [
  { segundo: 0.8, posicoes: { bola: { x: 100, y: 20 }, jogadores: [
    { role: 'PV', team: 'red', x: 90, y: 10 }] } },
  { segundo: 1.2, posicoes: { bola: { x: 260, y: -40 }, jogadores: [
    { role: 'PV', team: 'red', x: 240, y: -30 },
    { role: 'GK', team: 'blue', x: 520, y: 0 }] } }] }];
const prova = provaAnexoInbox(momentos);
assert.ok(prova.includes('Vi teu anexo 1'), 'diz que viu');
assert.ok(prova.includes('0,8–1,2s') && prova.includes('2 amostras'),
  'tempo + amostras lidos');
assert.ok(prova.includes('(100,20)') && prova.includes('(260,-40)'),
  'bola inicio/fim lidos');
assert.ok(prova.includes('PV vermelho'), 'quem tava perto, com papel/cor');
const provaPrint = provaAnexoInbox([{ inicio: 2, fim: 2.5,
  print: 'data:image/jpeg;base64,x' }]);
assert.ok(/não vou inventar/.test(provaPrint),
  'print sem posicao nao inventa posicao');
const comAnexo = respostaBifurcacaoInbox({ nome: 'kun', choice: 'B',
  thorChoice: 'B', lance, comentario: 'cobrir', momentos,
  teste04Agendado: true });
assert.ok(comAnexo.includes('Vi teu anexo 1'), 'prova entra na resposta');
assert.equal(provaAnexoInbox([]), '', 'sem anexo, sem frase');

// --- (1) diario por avaliador sentido/pulga ---
const porAvaliador = feedbackPorAvaliador({
  reviews: [{ reviewerId: 'avaliador-2', stars: 2, comment: 'GK mal posicionado' }],
  votes: [
    { reviewerId: 'avaliador-2', choice: 'A', thorPreferred: 'B', comment: 'cobertura da linha do passe' },
    { reviewerId: 'avaliador-1', choice: 'B', thorPreferred: 'B', comment: 'parede tabela' }],
  cofre: [{ reviewerId: 'avaliador-1', veredito: 'ruim', texto: 'duvida fraca' }],
  names: { 'avaliador-1': 'jojos', 'avaliador-2': 'kun' } });
const kun = porAvaliador.find(a => a.nome === 'kun');
const jojos = porAvaliador.find(a => a.nome === 'jojos');
assert.ok(kun && /cobertura/.test(kun.fezSentido), 'kun: tema que fez sentido');
assert.ok(/contra minha escolha em 1 de 1/.test(kun.pulga), 'kun: pulga divergencia');
assert.ok(/foi 2,0\/5/.test(kun.pulga), 'kun: pulga nota baixa com numero');
assert.ok(/meu lado em 1 de 1/.test(jojos.fezSentido), 'jojos: alinhamento');
assert.ok(/dúvida\(s\) do cofre ele achou fraca/.test(jojos.pulga),
  'jojos: pulga cofre fraco');
const diario = diarioAbsorcao({ date: '2026-12-29', reviews: 1, votes: 2,
  votesMatch: 1, porAvaliador, testes04: 1 });
const txtDiario = diario.paragrafos.join('\n');
assert.ok(txtDiario.includes('Por avaliador, sem misturar as vozes'));
assert.ok(txtDiario.includes('do kun') && txtDiario.includes('do jojos'));
assert.ok(txtDiario.includes('pulga atrás da orelha'));
assert.ok(txtDiario.includes('o teste que eu prometi, eu rodei'),
  'diario declara teste rodado');

// --- (3) monologo Moneyball so do laboratorio ---
const monologo = renderThorReflection({
  newDiscoveries: [{ feature: 'movement.apoio', previous: 10, current: 25, delta: 15 }],
  improvements: ['O gerador validou 2 soluções a mais que a referência.'],
  problems: ['A base tem 43 partidas aceitas para uma referência inicial de 50; ainda é uma amostra pequena.'],
  movementSnapshot: { counts: { apoio: 30, cobertura: 10 },
    verdict: 'promissora_mas_nao_comprovada', reason: 'Amostra pequena.' },
  previousReflectionDate: null, revisions: [], note: 'Regras explicitas.' });
assert.ok(monologo.includes('75% do total'), 'percentual com denominador');
assert.ok(monologo.includes('10 → 25'), 'comparacao antes/depois');
assert.ok(!/^- /m.test(monologo), 'monologo, nao lista molde');
const auto = renderThorSelfAssessment(
  { acceptedMatchCount: 43, dataQuality: { minimumSuggestedMatches: 50 },
    technicalReportSummary: { validationAccuracy: 0.72,
      validationBalancedAccuracy: 0.68, validationMatches: 4, achieved80: false } },
  { hasNewEvidence: false, unchanged: 12 },
  { status: 'sem_melhora_comprovada',
    baseline: { generated: 4, attempts: 6, averagePasses: 2.1,
      averageMovements: 3, categoryDiversity: 3, technicalGuidanceShare: 0.5,
      threePlayerShare: 0.66, samples: [{ index: 0, fingerprint: 'a' }] },
    proposed: { generated: 5, attempts: 6, averagePasses: 2.4,
      averageMovements: 3.5, categoryDiversity: 4, technicalGuidanceShare: 0.66,
      threePlayerShare: 0.83, samples: [{ index: 0, fingerprint: 'a' }] } });
assert.ok(auto.includes('4/6 → 5/6'), 'taxa com denominador');
assert.ok(auto.includes('43 de 50'), 'base com denominador');
assert.ok(!/^- /m.test(auto), 'autoavaliacao em monologo, nao lista');

console.log('RESUMO: diario por avaliador sentido/pulga + anexo provado + monologo Moneyball + teste04 simulacao real/KO OK');
console.log('\n--- resultado teste04 (kun) ---\n' + textoResultado);
console.log('\n--- prova anexo ---\n' + prova);

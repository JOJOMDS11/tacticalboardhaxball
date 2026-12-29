// test-1940: junta 1930 (cinza Bazinga, comandos embaixo, 100%,
// dificuldade ID/04:00, preview desenho lapis, hotkeys, mapa Stitch)
// + lab: nota 1-5 por partes, azul separado, pensamentos do THOR
// certo/errado, pede uma jogada por tema/texto. Reflexao, sem treino
// neural direto de nota/comentario do azul.
import { readFileSync } from 'node:fs';
const ler = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const falta = [];
for (const nome of ['templates/desafio-base.html', 'public/desafio-v13.html']) {
  const t = ler(nome);
  for (const trecho of ["i%2?'#6e6e6e':'#666666'", '#585858', 'patch1935css',
    'canvas.after(bar)', 'window.desafioIdAtual',
    'Pré-visualizando o plano que o THOR desenhou',
    'patch1940', 'Avalia as partes (1 a 5, tudo opcional)',
    'Movimento sem bola', 'Decisão geral', 'E o azul, marcou bem?',
    'O que o THOR pensou', 'pensamento certo', 'Pede uma jogada pro THOR',
    'Dúvida de marcação', 'Saída do GK', 'cria uma jogada que tu tenha dúvida',
    '/api/thor-review/lab-desenho-avaliacao', 'preview redesenha: notas marcadas ficam'])
    if (!t.includes(trecho)) falta.push(nome + ' sem ' + trecho);
  for (const verde of ['#55a04a', '#4b9440', '#2f7a3d'])
    if (t.includes(verde)) falta.push(nome + ' campo verde sobrou ' + verde);
}
const modelos = ler('public/hbr2-modelos.html');
const core = ler('thor-human-review/server/core.mjs');
if (!modelos.includes('ID do desafio')) falta.push('modelos sem ID do desafio');
if (!core.includes('dificuldadePorDesafio')) falta.push('core sem dificuldadePorDesafio');
for (const trecho of ["route === '/lab-desenho-avaliacao'", "kind: 'lab-desenho'",
  'trainingEligible: false', 'review-replies/', 'reflexão das 04:00'])
  if (!core.includes(trecho)) falta.push('core sem ' + trecho);
if (falta.length) { console.error('test-1940 FALHOU\n' + falta.join('\n')); process.exit(1); }
console.log('RESUMO: test-1940 OK junta-1930 lab-nota-partes azul pensamentos-thor pede-jogada reflexao-04');

import { concordanciaMemoriaDiario } from
  '../thor-human-review/server/concordancia-diario.mjs';
const entry = (marca, p = 0.75) => ({ marca, category: 'defensiva',
  criterioDecisao: 'parede volante goleiro passe',
  opiniao: { preferred: 'A', probabilityA: p },
  numbers: { opcoes: [['wall', 0, 120]] } });
const forte = concordanciaMemoriaDiario({ postura: 'aprendeu',
  temas: ['parede', 'volante', 'goleiro'],
  entries: Array.from({ length: 60 }, (_, i) =>
    entry(i < 45 ? 'bom' : 'duvida')), memoriaId: 'm1',
  date: '2026-12-29' });
const fraca = concordanciaMemoriaDiario({ postura: 'refletindo',
  temas: ['goleiro', 'passe'], entries: [entry('bom'), entry('duvida')],
  memoriaId: 'm2', date: '2026-12-29' });
const depois = concordanciaMemoriaDiario({ postura: 'aprendeu',
  temas: ['parede'], entries: Array.from({ length: 80 }, () => entry('bom')),
  memoriaId: 'm1', date: '2026-12-30',
  previousDiaries: [{ date: '2026-12-29',
    concordanciaMemoria: { pct: forte.pct, memoriaId: 'm1',
      temas: ['parede'] } }] });
const semFeedback = concordanciaMemoriaDiario({ postura: 'refletindo',
  temas: ['parede'], entries: [], memories: [], memoriaId: null });
console.log('forte', forte.pct, forte.frase);
console.log('fraca', fraca.pct, fraca.frase);
console.log('depois', depois.pct, depois.frase);
console.log('semFeedback', semFeedback.pct, semFeedback.amostraFraca);
if (!(forte.pct >= 70 && forte.pct <= 92)) throw new Error('forte fora');
if (!(fraca.pct >= 44 && fraca.pct <= 56 && fraca.amostraFraca))
  throw new Error('fraca nao encolheu');
if (!depois.frase.includes('Subiu desde')) throw new Error('sem evolucao');
if (!forte.frase.includes('primeira vez')) throw new Error('sem primeira');
if (forte.frase.includes('nem verdade absoluta')) throw new Error('molde');
console.log('RESUMO: concordancia forte=' + forte.pct + '% fraca=' +
  fraca.pct + '% depois=' + depois.pct + '% OK');

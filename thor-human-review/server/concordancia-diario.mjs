// Concordancia do THOR com uma fala de avaliador puxada no diario
// (jojos 29/12): final nunca e molde; termina em % + porque + o que
// faria mudar de ideia. % e concordancia dele, nao probabilidade de
// verdade. Evidencia real: lances parecidos no cofre (marca dele),
// conviccao da rede nesses lances e votos A/B do mesmo tema em que
// avaliador e THOR escolheram igual/diferente. Amostra fraca encolhe
// pra perto de 50% e ele declara a duvida.
const TEMA_RE = {
  parede: /parede|tabela/i, trave: /trave/i, rebote: /rebote|sobra/i,
  goleiro: /goleiro|\bgk\b/i, volante: /volante|\bvl\b/i,
  pivo: /piv[oô]|\bpv\b/i, pressao: /press[aã]o|pressiona|marcado/i,
  cobertura: /cobertura|cobrir|fecha.*linha/i, corpo: /corpo|bloqueio/i,
  recuo_goleiro: /volta.*goleiro|recua.*goleiro|passe.*goleiro/i,
  chute: /chut|finaliz/i, passe: /pass/i,
  posicionamento: /posicionamento|posi[cç][aã]o|[aâ]ngulo/i };
const KIND_TEMA = { wall: 'parede', pass: 'passe', passe: 'passe',
  shoot: 'chute', chute: 'chute' };

export function concordanciaMemoriaDiario({ postura = 'refletindo',
  temas = [], entries = [], memories = [], memoriaId = null,
  previousDiaries = [], date = null } = {}) {
  const temaSet = new Set(temas);
  const relacionados = (entries || []).filter(e => {
    const texto = [e.focalLabel, e.category, e.criterio,
      e.criterioDecisao, e.reflexao].filter(Boolean).join(' ');
    if ([...temaSet].some(t => TEMA_RE[t]?.test(texto))) return true;
    return (e.numbers?.opcoes || []).some(o =>
      temaSet.has(KIND_TEMA[String(Array.isArray(o) ? o[0] : o).toLowerCase()]));
  });
  const n = relacionados.length;
  const bom = relacionados.filter(e => e.marca === 'bom').length;
  const ruim = relacionados.filter(e => e.marca === 'ruim').length;
  const decididas = bom + ruim;
  const convs = relacionados.map(e => {
    const pA = e.opiniao?.probabilityA;
    if (!Number.isFinite(pA)) return null;
    return e.opiniao?.preferred === 'B' ? 1 - pA : pA;
  }).filter(Number.isFinite);
  const conviccao = convs.length
    ? convs.reduce((a, b) => a + b, 0) / convs.length : null;
  // Votos A/B de treino do mesmo tema: avaliador x escolha do THOR.
  const votosTema = (memories || []).filter(m => m.id !== memoriaId &&
    m.choice && m.thorPreferred &&
    (m.temas || []).some(t => temaSet.has(t)));
  const votosIguais = votosTema.filter(m =>
    m.choice === m.thorPreferred).length;

  let direcao = postura === 'aprendeu' ? 1
    : postura === 'discorda' ? -1 : 0;
  if (!direcao && decididas)
    direcao = ((bom - ruim) / decididas) * 0.6;
  if (!direcao && votosTema.length)
    direcao = ((votosIguais / votosTema.length) - 0.5) * 0.8;
  // Encolhimento: amostra pequena nao sustenta % longe de 50.
  const forcaCofre = n / (n + 25);
  const forcaVotos = votosTema.length / (votosTema.length + 8);
  const forca = Math.max(forcaCofre, forcaVotos * 0.8);
  const convAjuste = conviccao == null ? 1
    : 0.7 + Math.min(0.3, Math.abs(conviccao - 0.5));
  let pct = Math.round(50 + direcao * 40 * forca * convAjuste);
  if (n < 8 && votosTema.length < 4)
    pct = Math.max(44, Math.min(56, pct));
  pct = Math.max(8, Math.min(92, pct));
  const amostraFraca = n < 8 && votosTema.length < 4;

  const temasTxt = temas.length ? temas.join('/') : 'esse tema';
  const porque = postura === 'aprendeu'
    ? 'vendo lances parecidos de ' + temasTxt + ' no meu cofre, a leitura dele segura melhor que a minha da época'
    : postura === 'discorda'
      ? 'voltei nos lances parecidos de ' + temasTxt + ' e minha leitura ainda segura melhor'
      : decididas
        ? 'nos lances parecidos de ' + temasTxt + ' eu ainda separo mal o que é mérito de quem passa do que é erro de quem marca'
        : 'ainda não tenho lance parecido decidido o bastante pra separar mérito de contexto';
  const mudaria = postura === 'discorda'
    ? 'o que me faria mudar é ver essa leitura funcionando repetido contra marcação fechada, não só em lance solto'
    : 'o que me faria subir é ver isso funcionando repetido contra marcação fechada; se só funciona com a marcação errando, eu desço de novo';

  // Historico real: so diarios anteriores com concordancia gravada.
  let anterior = null;
  for (const d of previousDiaries || []) {
    const c = d.concordanciaMemoria || d.reflexao?.concordanciaMemoria;
    if (c && Number.isFinite(c.pct) &&
        (c.memoriaId === memoriaId ||
         (c.temas || []).some(t => temaSet.has(t))) &&
        (!anterior || String(d.date) > String(anterior.date)))
      anterior = { pct: c.pct, date: d.date };
  }
  const evolucao = !anterior
    ? 'É a primeira vez que eu meço isso em número, então não vou inventar evolução que não existe.'
    : pct > anterior.pct
      ? 'Subiu desde a última medição (' + anterior.pct + '% em ' +
        String(anterior.date).split('-').reverse().join('/') +
        ') porque juntei mais lance parecido decidido.'
      : pct < anterior.pct
        ? 'Caiu desde a última medição (' + anterior.pct + '% em ' +
          String(anterior.date).split('-').reverse().join('/') +
          ') porque os lances novos não sustentaram a leitura tão bem.'
        : 'Ficou igual à última medição (' + anterior.pct + '%), sem evidência nova pra mexer.';
  const frase = 'Hoje eu concordo ' + pct + '% com isso — concordância minha, ' +
    'não probabilidade de verdade — porque ' + porque + '. ' +
    (amostraFraca
      ? 'A amostra parecida ainda é fraca, por isso o número fica perto do meio e eu declaro a dúvida. '
      : '') + 'Pra mudar de ideia: ' + mudaria + '. ' + evolucao;
  return { pct, temas, amostra: n, decididas, bom, ruim,
    votosTema: votosTema.length, votosIguais,
    conviccaoMedia: conviccao == null ? null
      : Math.round(conviccao * 100) / 100,
    amostraFraca, primeiraMedicao: !anterior,
    anteriorPct: anterior?.pct ?? null, anteriorData: anterior?.date ?? null,
    memoriaId, date, porque, mudaria, frase };
}

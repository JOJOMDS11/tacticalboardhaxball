import { analyzePlay } from './interpret.mjs';

export function renderPlayReport(input) {
  const analysis = analyzePlay(input);
  const lines = [
    '# Relatório de jogada',
    'Missão ' + analysis.missionId + ' · Jogada ' + analysis.playId,
    '',
    '## O que aconteceu',
    analysis.observedEvidence.length ? 'Observações fornecidas pelo extrator de replay.' : 'Sem evidências de replay suficientes.',
    ...analysis.observedEvidence.map(e => '- ' + e.id + ' · ' +
      (e.frame != null ? 'frame ' + e.frame : 'amostra ' + e.sampleIndex) + ' · ' + e.kind + ' = ' + e.value),
    '',
    '## Decisão registrada',
    analysis.decision ? JSON.stringify(analysis.decision) : 'Decisão não fornecida.',
    '',
    '## Avaliadores'
  ];
  for (const reviewer of analysis.reviewers) {
    lines.push('### ' + reviewer.reviewerId, 'Nota ' + reviewer.rating,
      'Comentário ' + (reviewer.comment || 'sem comentário'));
    for (const reason of reviewer.statedReasons) lines.push('Justificativa explícita “' + reason + '”');
    for (const item of reviewer.assessment) {
      lines.push('- ' + item.topic + ' · ' + item.claimType + ' · trecho “' + item.quote + '” · ' +
        item.conclusion + ' · ' + item.association +
        (item.evidenceIds.length ? ' · evidências ' + item.evidenceIds.join(', ') : ''));
    }
    if (reviewer.needsClarification) lines.push('O comentário exige interpretação adicional.');
  }
  lines.push('', '## Concordâncias e divergências',
    analysis.ratingAgreement.percent === null ? 'Sem pares para comparar notas.' :
      'Concordância das notas por pares ' + analysis.ratingAgreement.percent.toFixed(1) + '%.',
    ...analysis.comparisons.map(c => '- ' + c.reviewers.join(' × ') + ' · ' + c.topic + ' · ' + c.result),
    '', '## Análise independente',
    analysis.thorAnalysis.method,
    analysis.thorAnalysis.decisionAssessment,
    analysis.thorAnalysis.conclusion,
    'Evidências da expectativa ' + (analysis.thorAnalysis.decisionEvidenceIds.join(', ') || 'nenhuma'),
    '', '## Estudos futuros',
    ...analysis.thorAnalysis.futureStudy.map(s => '- ' + s.topic + ' · ' + s.reason + ' · ' + s.reviewerId),
    'As observações sugerem investigação. Nenhum treinamento foi autorizado.');
  return { analysis, markdown: lines.join('\n') + '\n' };
}

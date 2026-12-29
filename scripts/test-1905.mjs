import fs from 'node:fs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const m=read('public/hbr2-modelos.html');
const checks=[
 ['quem-conferiu',m.includes("'Quem conferiu'")&&!m.includes('sem voto humano — ele decidiu sozinho')],
 ['foco-sem-repetir',!m.includes("id='focoPensamento'")&&m.includes('Diário do THOR — o foco dele agora')],
 ['foco-lista',m.includes('liberaFoco')],
 ['carregando-timeout',m.includes('Não carregou agora')],
];
for(const f of ['templates/desafio-base.html','public/desafio-v13.html']){
 const d=read(f);
 checks.push(['layout-'+f,d.includes('layout1905')&&d.includes('lado-comandos')],
  ['treino-topo-'+f,d.includes('treinoTopo1905')],
  ['desenha-plano-'+f,d.includes('THOR, desenha o que tu faria')],
  ['campo-maior-'+f,d.includes('max-width:1180px')]);
}
const e=read('thor-human-review/bifurcation/engine.mjs');
checks.push(['tempos-parecidos',e.includes('porTempoParecido')]);
const c=read('thor-human-review/server/core.mjs');
checks.push(['pending-today',c.includes('pendingToday')]);
const bad=checks.filter(([,ok])=>!ok);
if(bad.length){console.error('FALHOU',bad.map(b=>b[0]));process.exit(1)}
console.log('test-1905 OK feedback-quem-conferiu foco-diario-sem-repetir lista-foco campo-maior comandos-lado feedback-abaixo treino-vidas thor-desenha-plano bifurcacao-tempos-contador');

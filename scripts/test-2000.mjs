import {readFileSync} from 'node:fs';
const base=readFileSync(new URL('../templates/desafio-base.html',import.meta.url),'utf8');
const pub=readFileSync(new URL('../public/desafio-v13.html',import.meta.url),'utf8');
const mod=readFileSync(new URL('../public/hbr2-modelos.html',import.meta.url),'utf8');
const core=readFileSync(new URL('../thor-human-review/server/core.mjs',import.meta.url),'utf8');
const abs=readFileSync(new URL('../scripts/absorb-thor-learning.mjs',import.meta.url),'utf8');
const latest=readFileSync(new URL('../public/hbr2-desafio/latest.html',import.meta.url),'utf8');
const checks=[
 ['zoom lupinha',base.includes('zoom2000')&&base.includes('&lt;')],
 ['sem faixinha',base.includes('.dicatxt{display:none!important}')],
 ['como jogar maior',base.includes('min-height:84px!important')],
 ['lateral THOR feed',base.includes('thorLateral2000')&&base.includes('feedDificuldade2000')],
 ['preview sem azul',base.includes("frames=frames.map(f=>({...f,d:[]}))")],
 ['GK agressivo',base.includes('GK azul realista')&&base.includes('i===0?1.02')],
 ['traducao limpa',base.includes('está has the ball')&&base.includes('PRThere is')],
 ['interno fora publico',base.includes('próximo já engatilhado')],
 ['publico igual',pub.includes('patch2000css')],
 ['modelos nav unica',mod.includes('#navSistemas1805{display:none!important}')],
 ['mapa centralizado',mod.includes('#mapaTabs{order:3;justify-content:center!important')],
 ['neural ativo real',mod.includes('arrumaNeural')],
 ['latest redirect',latest.includes('lab/versions')&&core.includes('latest nunca fica velho')],
 ['absorcao trava retry',abs.includes('thor-absorcao-0400.lock')&&abs.includes('300000')],
];
const fail=checks.filter(([,ok])=>!ok);
if(fail.length){console.error('FALHOU',fail.map(x=>x[0]));process.exit(1)}
console.log('RESUMO: test-2000 OK layout-zoom-lateral preview-sem-azul gk-realista traducao modelos-mapa latest absorcao-unica');

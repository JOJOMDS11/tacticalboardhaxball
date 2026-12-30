import fs from 'node:fs'; import assert from 'node:assert';
const core=fs.readFileSync('thor-human-review/server/core.mjs','utf8');
const sol=fs.readFileSync('public/hbr2-thor-desafios.html','utf8');
const av=fs.readFileSync('public/hbr2-avaliacao.html','utf8');
const des=fs.readFileSync('public/desafio-v13.html','utf8');
const bas=fs.readFileSync('templates/desafio-base.html','utf8');
// 1 fala humana: extrai helpers e roda de verdade
const ini=core.indexOf('export function citarTrechoThor');
const fim=core.indexOf('export function respostaThorInbox');
const code=core.slice(ini,fim).replaceAll('export function','function');
const limparTagsInternas=t=>String(t||'');
const {falaHumanaOrdens,citarTrechoThor,agruparRecibosDesafio}=eval(code+';({falaHumanaOrdens,citarTrechoThor,agruparRecibosDesafio})');
const fala=falaHumanaOrdens(['#1 Lance 1 · PV corre','#2 Lance 1 · VL → PV · espera 0s · força 100%','#5 Lance 3 · chute VL']);
assert(fala.includes('tentei passar pro PV'),fala);
assert(!/#\d|Lance \d|espera|força|100%/.test(fala),fala);
assert(citarTrechoThor('palavra '.repeat(80),60).endsWith('…'),'citacao reticencias');
assert(!core.includes("ordens.slice(0, 6).join"),'sem sequencia tecnica');
assert(core.includes("sourceKey: 'thor-desafios:' + date"),'inbox uma por dia backfill');
assert(core.includes("src.sourceType === 'thor-desafios') src.regenerar = true"),'inbox atualiza mesma');
// 2 agrupamento exibicao
const recs=[1,2,3].map(i=>({sourceType:'thor-desafios',reviewerId:'avaliador-1',date:'2026-12-29',receiptId:'r'+i,createdAt:'2026-12-29T0'+i+':00:00Z',comentarioOriginal:'txt'+i,minha:{comment:'txt'+i,desafios:[{desafio:i}]}}));
const agr=agruparRecibosDesafio(recs);
assert(agr.length===1&&agr[0].agrupadas===3&&agr[0].minha.desafios.length===3,'agrupa 3 em 1');
assert(agr[0].comentarioOriginal.includes('txt1')&&agr[0].comentarioOriginal.includes('txt3'),'sem perder texto');
// 3+4 solucao loading + minimizado/trancado
assert(sol.includes('thorLoading')&&sol.includes('thorBola')&&sol.includes('thorLoadingFim'),'loading solucao');
assert(sol.includes('solMaximizar')&&sol.includes('Minimizado e trancado'),'respondido minimizado');
assert(sol.includes('solMinimizar')&&sol.includes('voto travado'),'maximizado so leitura');
assert(sol.includes("find(n=>!feedbacks[n])"),'proximo nao feito abre');
// 5 avaliacao lado a lado corzinhas
assert(av.includes('Lado a lado com corzinhas')&&av.includes('time-vermelho')&&av.includes('time-azul'),'avaliacao cores');
assert(av.includes('lanceChips'),'um por um mantido');
// 6 freeze facil
for(const [n,t] of [['desafio',des],['base',bas]]){
 assert(t.includes('while(Date.now()-t0<45)'),'solve capado '+n);
 assert(!t.includes('while(Date.now()-t0<350)'),'sem busy 350 '+n);
 assert(t.includes('limpaTimer')&&t.includes('corrigeTimer'),'observers debounce '+n);
 assert(t.includes('#thorLoading{pointer-events:none'),'loading nao bloqueia clique '+n);
 // 7 lab campo/painel/sliders
 assert(t.includes('patch0014labcss')&&t.includes('thorPainelToggle'),'painel gaveta '+n);
 assert(t.includes('zoom.after(sl)'),'esperar/forca embaixo lupas '+n);
}
for(const [n,t] of [['sol',sol],['av',av],['des',des],['bas',bas]]){
 const scripts=[...t.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
 for(const sc of scripts){try{new Function(sc)}catch(e){if(!/import|export/.test(sc))throw new Error(n+': '+e.message)}}
}
console.log('test-0014 OK');

import fs from 'node:fs'; import assert from 'node:assert';
const a=fs.readFileSync('public/hbr2-avaliacao.html','utf8');
const d=fs.readFileSync('public/desafio-v13.html','utf8');
const b=fs.readFileSync('templates/desafio-base.html','utf8');
for(const [n,t] of [['avaliacao',a],['desafio',d],['base',b]]){
 assert(t.includes('thorLoading')&&t.includes('thorBola')&&t.includes('GK')&&t.includes('VL'),'loading bolinha '+n);
 assert(t.includes('thorLoadingFim'),'loading some '+n);
}
// avaliacao um por um
assert(a.includes('lanceChips')&&a.includes("b.textContent=(j+1)"),'chips 1..5');
assert(a.includes('prevBtn')&&a.includes('nextBtn')&&a.includes("'Lance '+(i+1)+' de '"),'anterior/proximo lance x de 5');
// velocidade: buscas em paralelo, foco nao bloqueia
assert(a.includes("__preChallenges=api('/challenges')")&&a.includes("__prePlays=api('/plays')"),'prefetch paralelo');
assert(a.includes('focusP.then'),'foco nao bloqueia abertura');
assert(!a.includes('await loadChallenges();await loadPlays();})().catch(err=>{$(\'who\')')||a.includes('finally'),'loading fim no finally');
// desafio velocidade
for(const t of [d,b]){
 assert(t.includes('const configP=challengeApi')&&t.includes('challengeConfig=await configP'),'config+identidade paralelo');
 assert(t.includes('AbortSignal.timeout(8000)'),'timeout ranking 8s');
 assert(t.includes("load();if(window.thorLoadingFim)thorLoadingFim();void initChallengeRanking()"),'desafio abre sem esperar ranking');
}
for(const t of [a,d,b]){
 const scripts=[...t.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
 for(const sc of scripts){try{new Function(sc)}catch(e){if(!/import|export/.test(sc))throw e}}
}
console.log('test-0008 OK');

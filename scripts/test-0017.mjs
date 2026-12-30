import fs from 'node:fs'; import assert from 'node:assert';
const des=fs.readFileSync('public/desafio-v13.html','utf8');
const bas=fs.readFileSync('templates/desafio-base.html','utf8');
for(const [n,t] of [['desafio',des],['base',bas]]){
 // 1 MOVER depois do passe claro, CARREGAR so receptor
 assert(t.includes('mvPosPasse')&&t.includes('MOVER depois do passe'),n+' botao mover pos-passe');
 assert(t.includes("b.classList.toggle('aparece',tem)"),n+' acende pos-passe');
 assert(t.includes('sel=up.i'),n+' padrao quem passou');
 assert(t.includes("mode='mover'"),n+' modo mover');
 assert(t.includes('CARREGAR \'+NM[rec]'),n+' carregar receptor');
 assert(t.includes('Os outros movem no MOVER depois do passe'),n+' carregar nao rouba mover');
 // 2 Infinito 503 fallback local + backoff + retry so nao-503
 assert(t.includes('/api/challenge/infinite/scenario'),n+' endpoint');
 assert(t.includes('__thorInfApiFalhouAte=Date.now()+120000'),n+' backoff 2min');
 assert(t.includes("if(e?.status===503)throw e"),n+' 503 sem insistir');
 assert(t.includes('response=await buscaCenario()} // 1 retry'),n+' retry rede/timeout');
 assert(t.includes('apiFalhou=true')&&t.includes('cenário local da memória, joga normal sem travar'),n+' fallback honesto');
 assert(t.includes('e0017.status=response.status'),n+' status no erro');
 // 3 freeze caps
 assert(t.includes('while(Date.now()-t0<45)'),n+' solve 45ms');
 assert(t.includes('while(Date.now()-t0<60)'),n+' semSaida 60ms');
 assert(t.includes('Date.now()-t0017<90'),n+' cenario teto 90ms clique');
 assert(!t.includes('while(Date.now()-t0<350)')&&!t.includes('while(Date.now()-t0<150)'),n+' sem busy longo');
 assert(t.includes('salvarTimer0017'),n+' observer debounce');
 const scripts=[...t.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
 for(const sc of scripts){try{new Function(sc)}catch(e){if(!/import|export/.test(sc))throw new Error(n+': '+e.message)}}
}
// logica backoff simulada: 503 -> local sem 2a chamada; rede -> 1 retry
let chamadas=0;const busca=async st=>{chamadas++;if(chamadas===1)throw Object.assign(new Error('x'),st?{status:st}:{});return 'ok'};
for(const [st,esperado] of [[503,1],[0,2]]){chamadas=0;let r=null;
 try{r=await busca(st)}catch(e){if(e?.status!==503){try{r=await busca(0)}catch(_){}}}
 assert(chamadas===esperado,'retry regra '+st+'='+chamadas);}
console.log('test-0017 OK');

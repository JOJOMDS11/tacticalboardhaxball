import fs from 'node:fs'; import assert from 'node:assert';
const des=fs.readFileSync('public/desafio-v13.html','utf8');
const bas=fs.readFileSync('templates/desafio-base.html','utf8');
for(const [n,t] of [['desafio',des],['base',bas]]){
 // passe arrastar nao vira mover; mover so no modo mover
 assert(t.includes('patch0130: arrastar com PASSE/CHUTE mira passe/chute'),n+' arrasto mira');
 assert(!t.includes("if(mode!=='passe'&&mode!=='chute'&&mode!=='passe2')return;"),n+' finalDrag desligado');
 assert(t.includes('MOVER depois do passe'),n+' mover pos-passe existe');
 assert(t.includes('CARREGAR é só de quem recebe/domina'),n+' como-jogar carregar receptor');
 assert(t.includes('arrastar nunca vira corrida com PASSE ativado'),n+' como-jogar passe');
 // posse bola livre: dono = mais perto
 assert(t.includes('const dono=i==null?[0,1,2].sort'),n+' domina bola livre');
 assert(t.includes('return{i:i2,x:pos.x,y:pos.y}'),n+' domina retorna dono');
 // refazer: botao chama undo atual + camada redo + desabilitado
 assert(t.includes("$('un').onclick=()=>undo();"),n+' desfazer undo atual');
 assert(t.includes('redoStack.push(JSON.stringify(o))'),n+' redo empilha');
 assert(t.includes('un.disabled=busy||!hs.length'),n+' desfazer desabilitado sem historico');
 assert(t.includes('rb.disabled=busy||!redoStack.length'),n+' refazer desabilitado sem historico');
 assert(t.includes("say('Refeito.')"),n+' refazer refaz');
 // sliders pendentes
 assert(t.includes('pendWait')&&t.includes('pendForce'),n+' sliders pendentes');
 assert(t.includes("if(pendWait!=null&&o.k.h!==pendWait)o.k.h=pendWait"),n+' espera aplica no passe');
 // zoom reset
 assert(t.includes('data-z="reset,0"'),n+' botao zoom 100%');
 assert(t.includes("if(qual==='reset'){campoPct=100;cmd=100}"),n+' zoom reseta campo+cmd');
 // ranking sem conectando infinito
 assert(t.includes('Ranking demorou pra conectar'),n+' ranking timeout honesto');
 // hotkeys visiveis/feedback
 assert(t.includes('.teclas button kbd{display:inline-block!important'),n+' hotkey kbd visivel');
 assert(t.includes('Agora aperte a tecla nova'),n+' hotkey feedback');
 // vidas explicadas + selos separados + modal botao visivel
 assert(t.includes('errou o lance, perde 1 vida'),n+' vidas explicadas');
 assert(t.includes('#pick{gap:10px!important}'),n+' selos separados');
 assert(t.includes('#howToPlayActions{position:sticky'),n+' como-jogar botao sticky');
 // i18n sem mistura/vazamento
 for(const s of ['Tactical Challenge','Canlar','CONDUCIR','Nothing to redo','VOLTA'])
   assert(t.includes(s),n+' i18n '+s);
 assert(t.includes("['CARRY','CARREGAR']"),n+' volta PT sem CARRY');
 // modo exclusivo
 assert(t.includes("b.classList.toggle('on',!!on)"),n+' modo exclusivo pinta');
 const scripts=[...t.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
 for(const sc of scripts){try{new Function(sc)}catch(e){if(!/import|export/.test(sc))throw new Error(n+': '+e.message)}}
}
const idx=fs.readFileSync('index.html','utf8');
assert(idx.includes('patch0130-banner')&&idx.includes('overflow-wrap:anywhere'),'banner discord nao corta');
// logica pura: redo/undo e dono bola livre
let o={mv:[null,null,null]},hs=[],redo=[];
const save=()=>hs.push(JSON.stringify(o));
save();o.mv[0]={x:10,y:0};
redo.push(JSON.stringify(o));o=JSON.parse(hs.pop());
assert(o.mv[0]===null,'undo volta');
hs.push(JSON.stringify(o));o=JSON.parse(redo.pop());
assert(o.mv[0].x===10,'redo refaz');
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const a=[{x:-300,y:0},{x:-40,y:10},{x:100,y:0}],b={x:-20,y:0};
assert([0,1,2].sort((x,y)=>dist(a[x],b)-dist(a[y],b))[0]===1,'dono bola livre = mais perto');
// i18n volta PT
let v='CARRY Free shot Save GIF / Replay';
for(const[de,para]of [['CARRY','CARREGAR'],['Free shot','Finalização livre'],['Save GIF / Replay','Salvar GIF / Rever lance']])v=v.split(de).join(para);
assert(v==='CARREGAR Finalização livre Salvar GIF / Rever lance','volta PT limpa');
console.log('test-0130 OK');

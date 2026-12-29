import fs from 'node:fs';import vm from 'node:vm';
const read=p=>fs.readFileSync(p,'utf8');
const core=read('thor-human-review/server/core.mjs');
for(const t of ["/dificuldade","/admin/dificuldade","dificuldade/"])if(!core.includes(t))throw Error('core sem '+t);
for(const f of ['public/desafio-v13.html','templates/desafio-base.html']){
 const s=read(f);
 for(const t of ['dificuldade-1525','O que achou da dificuldade?','How was the difficulty?','⚽ GOAL!','Next in sequence','⏱ Wait for the run','💪 Power'])
  if(!s.includes(t))throw Error(f+' sem '+t);
 const scripts=[...s.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 scripts.forEach((c,i)=>new vm.Script(c,{filename:f+':'+i}));
 console.log('OK',f,scripts.length,'scripts');}
const m=read('public/hbr2-modelos.html');
for(const t of ['dm-row','dm-full','mega1525-css','dificuldade-planilha-1525','admin/dificuldade'])
 if(!m.includes(t))throw Error('modelos sem '+t);
[...m.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach((x,i)=>new vm.Script(x[1],{filename:'modelos:'+i}));
console.log('RESUMO: 1525 OK player-i18n dificuldade-estrelas modelos-imessage-celular');

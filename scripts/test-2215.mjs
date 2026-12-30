import fs from 'node:fs';import assert from 'node:assert';
for(const f of ['public/desafio-v13.html','templates/desafio-base.html']){
 const t=fs.readFileSync(f,'utf8');
 assert(t.includes('id="bar"'),f+' bar presente');
 assert(!t.includes("$('bar').classList"),f+' ui sem bar.classList sem guard');
 assert(t.includes("$('bar')?.classList.toggle('shot-selected'"),f+' ui guard');
 assert(t.includes("goRow.id!=='bar'"),f+' arruma nao renomeia bar');
 assert(t.includes("renomeado.id='bar'"),f+' auto-cura bar');
 const scripts=[...t.matchAll(/<script(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 scripts.forEach((s,i)=>{try{new Function(s)}catch(e){throw new Error(f+' script '+i+': '+e.message)}});
 console.log('OK',f,scripts.length,'scripts parse');
}
console.log('test-2215 OK');

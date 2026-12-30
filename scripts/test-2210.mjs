import fs from 'node:fs';import vm from 'node:vm';let n=0;const ok=(c,m)=>{if(!c)throw new Error(m);n++;console.log('OK',m)};
for(const f of ['public/desafio-v13.html','templates/desafio-base.html','public/hbr2-modelos.html','index.html','public/hbr2-avaliacao.html','public/hbr2-bifurcacao.html','public/hbr2-desafio/latest.html']){
 const h=fs.readFileSync(f,'utf8');const re=/<script(?![^>]*src=)([^>]*)>([\s\S]*?)<\/script>/gi;let m,i=0;
 while(m=re.exec(h)){i++;if(/ld\+json/.test(m[1]))continue;new vm.Script(m[2],{filename:f+':'+i});}
 ok(i>0,f+' '+i+' scripts parse');}
for(const f of ['public/desafio-v13.html','templates/desafio-base.html']){const h=fs.readFileSync(f,'utf8');
 ok((h.match(/let actionEndpointMouseEnabled=/g)||[]).length===1,f+' uma declaracao endpoint');
 ok(h.includes('let actionEndpointMouseEnabled=false'),f+' mover linhas desligado');
 ok((h.match(/const lineDragToggle=/g)||[]).length===1,f+' um lineDragToggle');}
const w=fs.readFileSync('worker/hbr2-model-cycle.mjs','utf8');
ok(w.includes('patch2210'),'worker guard patch2210');
ok(!w.includes("includes('let actionEndpointMouseEnabled=true')"),'worker sem guard =true');
ok(w.includes('let actionEndpointMouseEnabled=false;const lineDragToggle'),'toggle injetado nasce desligado');
// simula geracao: template com =false nao recebe 2a declaracao
const tpl=fs.readFileSync('templates/desafio-base.html','utf8');
let seen=false;const gen=tpl.replace(/let actionEndpointMouseEnabled=(?:true|false);/g,m=>{if(seen)return '';seen=true;return 'let actionEndpointMouseEnabled=false;'});
ok(seen&&(gen.match(/let actionEndpointMouseEnabled=/g)||[]).length===1,'lab gerado uma declaracao');
const re=/<script(?![^>]*src=)([^>]*)>([\s\S]*?)<\/script>/gi;let m;while(m=re.exec(gen)){if(/ld\+json/.test(m[1]))continue;new vm.Script(m[2])}
ok(true,'lab gerado scripts parse sem cascata');
console.log('test-2210 OK',n,'asserts');

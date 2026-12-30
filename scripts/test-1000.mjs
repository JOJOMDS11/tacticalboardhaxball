import fs from 'node:fs';import assert from 'node:assert';import {execSync} from 'node:child_process';
const htmls=['public/desafio-v13.html','templates/desafio-base.html','public/hbr2-modelos.html','public/hbr2-desafio/latest.html','index.html','public/hbr2-avaliacao.html','public/hbr2-bifurcacao.html'];
for(const f of htmls){const t=fs.readFileSync(f,'utf8');
 const scripts=[...t.matchAll(/<script(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 scripts.forEach((s,i)=>{try{new Function(s)}catch(e){throw new Error(f+' script '+i+': '+e.message)}});
 console.log('OK parse',f,scripts.length);}
for(const f of ['public/desafio-v13.html','templates/desafio-base.html']){const t=fs.readFileSync(f,'utf8');
 assert(t.includes('id="bar"')&&t.includes("$('bar')?.classList"),f+' classList guard');
 assert(t.includes("goRow.id!=='bar'"),f+' bar nao renomeado');
 assert((t.match(/let actionEndpointMouseEnabled/g)||[]).length===1,f+' sem duplicada');
 assert(t.includes('jojo-gif')||t.includes('Salvar GIF'),f+' gif');
 assert(/THOR, responde/.test(t),f+' thor responde');}
const red=fs.readFileSync('public/_redirects','utf8')+fs.readFileSync('netlify.toml','utf8');
for(const r of ['/desafios','/modelos','/avaliacao','/bifurcacao','/cofre','/solucao','/lab'])assert(red.includes(r),'rota '+r);
for(const cmd of ['node scripts/test-2215.mjs','node scripts/test-2210.mjs','node scripts/test-2205.mjs','node scripts/test-2156.mjs','node scripts/test-2150.mjs','node scripts/test-2136.mjs','node --check main.js','node --check worker/hbr2-model-cycle.mjs']){execSync(cmd,{stdio:'pipe'});console.log('OK',cmd)}
for(const f of ['public/desafio-v13.html','templates/desafio-base.html']){const t=fs.readFileSync(f,'utf8');
 assert(t.includes('Arrastando '+''+'')||t.includes('Arrastando '),f+' arrastar');
 assert(t.includes('clicar no campo não move'),f+' sem clicar pra mover');
 assert(!t.includes('o.mv[i]={x:cl(p.x,PLAYER_LIMIT_X),y:cl(p.y,PLAYER_LIMIT_Y)};mode=null'),f+' mover nao teleporta');
 assert(!t.includes('o.c={i:d.i,x:p.x,y:p.y}'),f+' carregar nao teleporta');}
assert(fs.readFileSync('public/challenge-app.js','utf8').includes('MutationObserver'),'desafio monta na rota direta');
assert(fs.readFileSync('index.html','utf8').includes('Material+Symbols+Outlined'),'icones fonte');
assert(fs.readFileSync('main.js','utf8').includes('novidade nao bloqueia'),'modal novo nao bloqueia desafio');
assert(fs.readFileSync('public/hbr2-modelos.html','utf8').includes('AbortSignal.timeout(12000)'),'modelos timeout');
assert(fs.readFileSync('public/hbr2-bifurcacao.html','utf8').includes('const metricas=loadMetrics()'),'bifurcacao metricas paralelo');
assert(fs.readFileSync('public/hbr2-desafio/latest.html','utf8').includes('versao direta na mesma origem'),'latest direto');
const vc=JSON.parse(fs.readFileSync('vercel.json','utf8'));
assert(vc.redirects.some(r=>r.source==='/replays'&&r.destination.endsWith('/replays')),'vercel replays sem asterisco');
assert(vc.redirects.every(r=>!r.destination.includes('*')),'vercel sem asterisco');
console.log('OK patch1000 mouse/mount/latest/redirect');
console.log('test-1000 PATCH1000 OK');

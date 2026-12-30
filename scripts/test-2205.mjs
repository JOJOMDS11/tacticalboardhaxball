import fs from 'node:fs';import vm from 'node:vm';let n=0;const ok=(c,m)=>{if(!c)throw new Error(m);n++;console.log('OK',m)};
for(const f of ['public/desafio-v13.html','templates/desafio-base.html','public/hbr2-modelos.html','index.html','public/hbr2-avaliacao.html','public/hbr2-bifurcacao.html','public/hbr2-desafio/latest.html']){
 const h=fs.readFileSync(f,'utf8');const re=/<script(?![^>]*src=)([^>]*)>([\s\S]*?)<\/script>/gi;let m,i=0;
 while(m=re.exec(h)){i++;if(/ld\+json/.test(m[1]))continue;new vm.Script(m[2],{filename:f+':'+i});}
 ok(i>0,f+' '+i+' scripts parse');
 ok(!/\/\/ patch2150:[^\n]*\},true\);/.test(h),f+' sem comentario comendo fechamento');
}
for(const f of ['public/desafio-v13.html','templates/desafio-base.html']){const h=fs.readFileSync(f,'utf8');
 ok(h.includes("mode='chute'},true);"),f+' handler chute fechado');
 ok(h.includes('return;if(!o.c'),f+' handler carregar fechado');
 ok(h.includes('),leva=!!alvo'),f+' leva/action declarados');
 ok(h.includes('patch2200'),f+' base 2200 junta');}
const nt=fs.readFileSync('netlify.toml','utf8'),rd=fs.readFileSync('public/_redirects','utf8');
for(const r of ['/replays','/desafios','/tactical-board','/modelos','/avaliacao','/bifurcacao','/cofre','/solucao','/lab'])ok(nt.includes('from = "'+r+'"')&&rd.includes(r+' '),'rota '+r);
ok(nt.includes('to = "/404.html"'),'desconhecida 404');
import('node:child_process').then(()=>{});ok(fs.readFileSync('main.js','utf8').includes('class TabSystem'),'main.js presente');
console.log('test-2205 OK',n,'asserts');

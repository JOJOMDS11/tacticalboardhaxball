import fs from 'node:fs';
for(const f of ['public/desafio-v13.html','templates/desafio-base.html']){
 const t=fs.readFileSync(f,'utf8');
 const must=['engatilhaProximoDesafio','cenarioDaMemoria','próximo já engatilhado','jojo-desafio-design-1318','how.after(lang)','campo.before(wait)','chute livre (não é obrigatório)','o.k?.h','Passes','neste lance'];
 for(const m of must) if(!t.includes(m)) throw new Error(f+' sem '+m);
 if(t.includes("'1 chute obrigatório pendente'")) throw new Error(f+' chute obrigatorio');
 if(t.includes("say('Solicitando cenário tático")) throw new Error(f+' loading eterno');
 // sintaxe de todos os scripts inline
 const scripts=[...t.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 scripts.forEach((s,i)=>new Function(s));
 console.log('OK',f,scripts.length,'scripts');
}
console.log('RESUMO: desafio-design-memoria-1318 OK memoria sem-loading proximo-engatilhado sem-chute-obrigatorio bandeiras esperar-forca null-h');

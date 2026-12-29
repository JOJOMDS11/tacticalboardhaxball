import fs from 'node:fs';import assert from 'node:assert';
for(const f of ['public/desafio-v13.html','templates/desafio-base.html']){
 const t=fs.readFileSync(f,'utf8');
 assert(t.includes('DOMINAR E SE MOVER'),f+' botao');
 assert(!t.includes("'➜ CARREGAR'"),f+' sem carregar');
 assert(t.includes('pv.s.own!=null)return{i:pv.s.own'),f+' domina receptor');
 assert(t.includes('if(o.c&&s.own===o.c.i)'),f+' dominar antes do passe');
 assert(t.includes("sim(s,copia(o),false)"),f+' preview sem azul');
 assert(t.includes('btn.hidden=!!hard'),f+' preview so facil');
 assert(t.includes('Não consome tentativa'),f+' preview nao consome');
 for(const m of t.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]);
}
console.log('RESUMO: test-preview-dominar-1620 OK facil-sem-azul dificil-sem-preview dominar-receptor-e-portador');

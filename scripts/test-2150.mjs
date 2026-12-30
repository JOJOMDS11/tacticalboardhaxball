import fs from 'node:fs';import assert from 'node:assert';
for(const f of ['templates/desafio-base.html','public/desafio-v13.html']){
 const t=fs.readFileSync(f,'utf8');
 const ok=(c,m)=>{assert(c,f+' '+m);console.log('OK',f,m)};
 ok(t.includes('let actionEndpointMouseEnabled=false'),'mover linhas desligado padrao');
 ok(t.includes('Mover linhas: desligado'),'botao ativar/desativar presente');
 ok(t.includes("congelado('carry')||!actionEndpointMouseEnabled"),'clicar rota nao vira carregar');
 ok(t.includes("chain[kicked]?.t==='chute')&&!!o.mv[s.own]"),'chute espera corrida');
 ok(t.includes('window.jojoJogadaSalva?.ultima?.()'),'GIF Claude via accessor');
 ok(t.includes('plannedShot(order)?1:0'),'contagem chute planejado');
 ok(!t.includes('Gol rejeitado: cada desafio precisa'),'sem gol rejeitado regra velha');
 ok(t.includes('__thorTestandoSolucao2150'),'lab nao perde vida');
 ok(t.includes('__thorUltimoResultado2150'),'memoria ultimo resultado');
 ok(t.includes('thorResponde2150'),'THOR responde fim/gol');
 ok(t.includes('patch2136'),'base 2136 junta');
}
const gif=fs.readFileSync('public/jojo-gif.js','utf8');
assert(gif.includes('DEFESA')&&gif.includes('clarão roxo'));console.log('OK gif DEFESA pequeno + flash roxo gol');
console.log('test-2150 OK');

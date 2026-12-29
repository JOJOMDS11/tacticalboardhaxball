import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
const assert=(c,m)=>{if(!c)throw new Error(m)};
for(const p of ['public/desafio-v13.html','templates/desafio-base.html']){
 const s=read(p);
 assert(s.includes('patch1645'),'patch1645 '+p);
 assert(s.includes('pretendido'),'dominar receptor pretendido '+p);
 assert(s.includes('último passe'),'quem bola ultimo receptor '+p);
 assert(s.includes("chain[kicked]?.t==='passe'"),'chute nao espera movimento '+p);
 assert(s.includes('Tabela só no botão TABELA, nunca sozinha'),'tabela nao automatica '+p);
 assert(s.includes('ehInfinito()&&!hard'),'preview so facil infinito '+p);
 assert(s.includes('[-9999,-9999]'),'azul removido preview '+p);
 assert(s.includes('F.length/140'),'preview rapido '+p);
 assert(s.includes('min-height:64px'),'botoes grandes '+p);
 for(const m of s.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]);
}
const mod=read('public/hbr2-modelos.html');
for(const t of ['Gráfico do teste do gerador','Nome do teste: Teste do gerador','O que ele está aprendendo','TRAVA AQUI','Onde ele trava','Apagou do cofre porque já incorporou','Abrir a versão do desafio do THOR','Voltar ao topo'])
 assert(mod.includes(t),'modelos '+t);
for(const m of mod.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]);
const main=read('main.js');
assert(main.includes("replays:'/replays'")&&main.includes('pushState'),'redirect rota abas');
// main.js e modulo (import.meta): sintaxe conferida fora
const red=read('public/_redirects');
for(const r of ['/desafios ','/replays ','/tactical-board ','/lab ']) assert(red.includes(r),'redirect '+r);
console.log('RESUMO: test-1645 OK graficos benchmark foco mapa-trava timeline preview-rapido-sem-azul dominar-VL tabela-manual chute-executa botoes-grandes rotas');

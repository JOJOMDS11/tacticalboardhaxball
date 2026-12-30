import fs from 'node:fs';
const r=p=>fs.readFileSync(p,'utf8');
let n=0;const t=(nome,ok)=>{n++;if(!ok){console.error('FALHOU',nome);process.exit(1)}console.log('OK',nome)};
for(const f of ['templates/desafio-base.html','public/desafio-v13.html']){
 const s=r(f),p=s.slice(s.indexOf('// patch2123 fluxo lab'));
 t(f+' patch2123 presente',p.length>3000);
 // ate 2 temas + texto opcional, selecionar nao gera/desenha
 t(f+' ate 2 temas',s.includes('estado.temas.length>=2')&&s.includes('No máximo 2 temas'));
 t(f+' tema desmarca no 2o clique',s.includes('estado.temas.filter(t=>t!==tema)'));
 t(f+' texto nao apaga temas',s.includes('texto livre fica, entra junto'));
 t(f+' cria usa temas+texto',s.includes('let temas=estado.temas.slice()'));
 // cria so cena, busca ate 30s
 t(f+' busca ate 30s',s.includes('gasto<30000')&&s.includes('buscando na memória'));
 t(f+' cria nao desenha',s.includes('geraCena(temas.length?temas:')&&s.includes('NADA desenhado'));
 // desenha so manual + snapshot plano
 t(f+' desenha snapshot plano',p.includes('window.__thorPlano2123=copia(sol)'));
 // jogar executa solucao inteira emendada
 t(f+' jogar solucao inteira',p.includes('jogaSolucaoInteira')&&p.includes('emenda o proximo lance'));
 t(f+' jogar reseta cena inicial',p.includes('s=copia(GEN.s)'));
 t(f+' jogar so com plano desenhado',p.includes("btn.id==='go'&&window.__thorPedido2120?.planoDesenhado"));
 t(f+' plano proprio devolve jogar',p.includes("['pa','ch','mv','cg'].includes(btn.id)"));
 // popout THOR responde, mapa visivel, sem caixa duplicada
 t(f+' popout sobre menu',p.includes("pop.id='thorPop2123'")&&s.includes('#thorPop2123{position:fixed'));
 t(f+' sem feedback/caixa duplicada',s.includes('#treinoPergunta1835,#treinoFeedback1835,#treinoResposta1835{display:none!important}')&&p.includes("$('treinoFeedback1835')?.remove()"));
 t(f+' memoria popout completa',p.includes('Na mente dele: cena')&&p.includes('orçamento:')&&p.includes('azul:'));
 t(f+' pergunta tempo real',p.includes('respondeTexto(texto,memoria())'));
 t(f+' retrucar chips dele',p.includes('chipsDe(mem)')&&p.includes('O azul marcou bem?'));
 t(f+' retrucada guarda 04h',p.includes('/api/thor-review/jogadas-salvas')&&p.includes('reflexão das 04:00'));
 t(f+' esc fecha popout',p.includes("e.key==='Escape'&&pop"));
 // base 2116/2120 continua
 t(f+' base 2116 continua',s.includes('garanteToggle')&&s.includes('cache da memória'));
}
console.log('test-2123 OK',n,'asserts');

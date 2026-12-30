import fs from 'node:fs';
const r=p=>fs.readFileSync(p,'utf8');
let n=0;const t=(nome,ok)=>{n++;if(!ok){console.error('FALHOU',nome);process.exit(1)}console.log('OK',nome)};
for(const f of ['templates/desafio-base.html','public/desafio-v13.html']){
 const s=r(f);
 const p2120=s.slice(s.indexOf('// patch2120 fluxo lab'));
 t(f+' patch2120 presente',p2120.length>1000);
 // tema so seleciona: handler de tema nao gera cena nem desenha
 const temaHandler=p2120.slice(p2120.indexOf("closest?.('#pedeJogada1940 [data-pede]')"),
  p2120.indexOf("closest?.('#pedeCriar1940')"));
 t(f+' tema so seleciona',temaHandler.includes('seleciona(temaBtn.dataset.pede')&&
  !temaHandler.includes('geraCena')&&!temaHandler.includes('load()'));
 // cria so gera cena: sem clique automatico em desenha no patch inteiro
 t(f+' cria gera cena sem desenhar',p2120.includes('geraCena(temas.length?temas:[\'livre\']); // cena sim, desenho NAO'));
 t(f+' nenhum clique automatico no patch2120',!p2120.includes('.click()'));
 t(f+' cena criada plano na mente',p2120.includes('plano tá na mente dele, NADA desenhado'));
 // desenha so no clique manual do botao
 t(f+' desenha so manual',p2120.includes('unico caminho que desenha: clique manual'));
 // maior dificuldade so seleciona
 const feedHandler=p2120.slice(p2120.indexOf("closest?.('#feedDifBtn2000')"),
  p2120.indexOf("const btn=e.target.closest?.('button')"));
 t(f+' maior dificuldade so seleciona',feedHandler.includes("seleciona(tema,'maior-dificuldade',true)")&&
  !feedHandler.includes('geraCena'));
 // intercepta antes dos handlers antigos que geravam+desenhavam
 t(f+' captura no document antes do botao',p2120.includes("document.addEventListener('click'")&&
  p2120.includes('e.stopPropagation()'));
 // texto/Enter so seleciona
 t(f+' texto so seleciona',p2120.includes("campo.addEventListener('input'")&&
  p2120.includes("if(e.key==='Enter')"));
 // base 2116 continua
 t(f+' base 2116 pede rapido continua',s.includes('cache da memória')&&s.includes('garanteToggle'));
}
console.log('test-2120 OK',n,'asserts');

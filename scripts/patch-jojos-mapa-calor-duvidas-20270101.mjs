// Patch jojos 01/01/2027 01:38 - mapa de calor: ELE TEM QUE TER DUVIDAS
// E GERAR OS BOTOES SIM, mesmo sem posição guardada (0/200).
// Causa: camada nova recusava ("sem posição não invento calor/dúvida/botão")
// e o Gerar dependia de dados.opcoesPorPosicao; sem posição, nada nascia.
// Este bloco vai no fim de hbr2-modelos.html e vence as camadas antigas:
//  - botões de dúvida nascem sozinhos ao abrir, sem posição nenhuma;
//  - clicar zona / aba GK-VL-PV-Geral / "Gerar dúvida da zona" gera 5 botões;
//  - se a API trouxer opcoesPorPosicao reais, usa elas; sem API/sem opcoes,
//    usa dúvidas reais do jogo por posição+zona (nunca fica sem botão);
//  - escolher até 2 + Enviar postá no mesmo endpoint de feedback do mapa;
//  - textos de recusa ("não invento dúvida/botão") sao trocados.
// SEM Desafio/latest. Nenhum .py. Idempotente.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const log = []; let falhou = false;
function patch(path, fn, opcional = false) {
  if (!existsSync(path)) { log.push((opcional ? 'PULA ' : 'FALTA ') + path); if (!opcional) falhou = true; return; }
  const antes = readFileSync(path, 'utf8'); const depois = fn(antes);
  if (depois === null) { falhou = true; return; }
  if (depois !== antes) { writeFileSync(path, depois); log.push('PATCH ' + path); }
  else log.push('SEM MUDANCA ' + path);
}
const BLOCO = `<script id="jojosMapaCalorDuvidas">
(function(){try{
if(window.__jMapaDuvInit)return;window.__jMapaDuvInit=true;
var css=document.createElement('style');css.textContent=[
'#mapaOpcoes .jMapaOp{display:block;width:100%;text-align:left;margin:8px 0;padding:14px 16px;border-radius:12px;border:2px solid #4a4180;background:#241f3d;color:#ece8ff;font-size:16px;font-weight:700;line-height:1.35;cursor:pointer;box-sizing:border-box}',
'#mapaOpcoes .jMapaOp:hover{background:#322a52}',
'#mapaOpcoes .jMapaOp.sel{background:#7c3aed!important;border-color:#ffe14a!important;color:#fff!important}',
'#mapaOpcoes .jMapaTitulo{font-size:17px;font-weight:900;margin:12px 0 4px}'
].join('\\n');document.head.appendChild(css);
var BANCO={
GK:['Saio pra abafar quem vem com a bola ou fico na linha esperando o chute?',
'Fecho o canto curto ou protejo o meio do gol quando a bola vem pela parede?',
'No rebote, ataco a bola de novo ou volto pra linha pra não deixar o gol vazio?',
'Quando o PV azul recebe de costas, adianto pra cortar o passe ou espero ele girar?',
'Defendo adiantado pra diminuir o ângulo ou colado na linha pra reagir no chute?'],
VL:['Acompanho o PV azul até o fim ou solto ele pro GK e fecho a linha do passe?',
'Pressiono quem tá com a bola ou espero o passe pra interceptar no meio?',
'Na saída, toco curto pro GK/PV ou carrego pra parede pra ganhar campo?',
'Quando perco a bola, volto correndo pra tras ou tento roubar na hora?',
'Cubro o meio ou a parede quando o azul ataca pelo meu lado?'],
PV:['Chuto direto, uso a parede ou espero o VL chegar pra tabelar?',
'Seguro a bola de costas esperando apoio ou giro pra cima do marcador?',
'Ataco o espaco entre GK e VL ou fico aberto pra receber o passe?',
'Quando o chute não tá limpo, volto a bola pro VL ou tento o fake shot?',
'Pressiono a saída azul ou volto pra fechar o meio na defesa?'],
geral:['Nessa zona, o certo é pressionar a bola ou fechar a linha do passe?',
'Vale usar a parede aqui ou a parede entrega a bola pro azul?',
'Quem tem que atacar a bola e quem tem que cobrir atrás?',
'O erro aqui é de posicionamento, de tempo de reação ou de escolha do passe/chute?',
'Segurar a bola esperando apoio ou acelerar antes do azul se fechar?']};
var dadosApi=null,apiTentou=false,sel=[],posAtual='geral',zonaAtual='';
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function posDaTela(){
 var b=document.querySelector('#mapaTabs button[aria-pressed="true"]');
 if(b&&b.dataset&&b.dataset.pos)return b.dataset.pos;
 return posAtual||'geral';}
function zonaDaTela(){
 var z=document.querySelector('#mapaBox .zona-calor.sel');
 if(z&&z.dataset&&z.dataset.zona)return z.dataset.zona;
 return zonaAtual||'';}
function ondeZona(z){
 if(!z)return'no campo inteiro';
 var p=z.split('-'),l=+p[0],c=+p[1];
 return (c<2?'perto do gol vermelho':c<4?'no meio do campo':'perto do gol azul')+', '+(l<2?'na parte de cima':'na parte de baixo')+' (zona '+z+')';}
function opsPara(pos,zona){
 var reais=dadosApi&&dadosApi.opcoesPorPosicao&&dadosApi.opcoesPorPosicao[pos];
 if(reais&&reais.length)return reais.slice(0,5);
 var base=(BANCO[pos]||BANCO.geral).slice();
 if(zona){var p=zona.split('-'),giro=((+p[0])*6+(+p[1]))%base.length;
  base=base.slice(giro).concat(base.slice(0,giro));}
 return base.slice(0,5);}
function render(pos,zona){
 var box=document.getElementById('mapaOpcoes');if(!box)return false;
 pos=pos||posDaTela();zona=(zona==null?zonaDaTela():zona);
 posAtual=pos;zonaAtual=zona;sel=[];
 var ops=opsPara(pos,zona);
 var ex=document.getElementById('mapaExplica');
 if(ex)ex.textContent='\\uD83E\\uDDE0 Dúvida dele no mapa '+(pos==='geral'?'geral':pos)+' '+ondeZona(zona)+': ele trava ali e quer saber o que fazer. Mesmo sem posição guardada no cofre, dúvida ele tem sim \\u2014 escolhe nos 5 botões a mais próxima da verdade (até 2) e/ou digita teu feedback. Entra na reflexão das 04:00.';
 box.innerHTML='<p class="jMapaTitulo">\\uD83E\\uDDE0 Escolhe a dúvida mais próxima (5 botões):</p>'+
  ops.map(function(o,i){return '<button type="button" class="jMapaOp mapa-op-btn" data-op="'+esc(o)+'">'+(i+1)+'. '+esc(o)+'</button>';}).join('');
 box.querySelectorAll('.jMapaOp').forEach(function(b){b.onclick=function(){
  var op=b.dataset.op,resp=document.getElementById('mapaResp');
  if(sel.indexOf(op)>=0)sel=sel.filter(function(x){return x!==op;});
  else if(sel.length>=2){if(resp)resp.textContent='Máximo 2 temas \\u2014 desmarca um pra trocar.';return;}
  else sel.push(op);
  box.querySelectorAll('.jMapaOp').forEach(function(x){x.classList.toggle('sel',sel.indexOf(x.dataset.op)>=0);});
  if(resp)resp.textContent=sel.length?('Escolhido ('+sel.length+'/2): '+sel.join(' + ')+' \\u2014 agora apertá Enviar feedback pro THOR (pode digitar junto).'):'Nenhum tema escolhido.';};});
 return true;}
function buscaApi(){
 if(apiTentou)return;apiTentou=true;
 try{fetch('/api/thor-review/admin/mapa-calor',{credentials:'same-origin',cache:'no-store'})
  .then(function(r){return r.ok?r.json():null;})
  .then(function(j){if(j){dadosApi=j;
    var box=document.getElementById('mapaOpcoes');
    if(box&&!box.querySelector('.jMapaOp.sel'))render();}})
  .catch(function(){});}catch(e){}}
function trocaRecusa(){
 var sec=document.getElementById('mapa-calor');if(!sec)return;
 sec.querySelectorAll('p,div,span').forEach(function(el){
  if(el.children.length)return;
  var t=el.textContent||'';
  if(/Sem zona quente|não invento calor|Sem dados nessa zona|não invento dúvida|Sem posição (guardada|gravada) não entra/.test(t)){
   if(t.indexOf('Campo Bazinga')>=0){el.textContent=t.replace(/Sem posição (guardada|gravada) não entra[^.]*\./,'Sem posição guardada ainda \u2014 dúvida e botões geram mesmo assim.');}
   else{el.textContent='🧠 Sem posição guardada ainda — mas dúvida ele tem sim: escolhe GK/VL/PV/Geral, clica numa zona do campo ou aperta Gerar dúvida da zona, que os 5 botões nascem aqui embaixo.';}}});}
function garante(){
 trocaRecusa();
 var box=document.getElementById('mapaOpcoes');
 if(box&&!box.querySelector('.jMapaOp'))render();}
document.addEventListener('click',function(e){
 var t=e.target;
 var gerar=t.closest&&t.closest('#mapaGerar');
 var zonaEl=t.closest&&t.closest('#mapaBox .zona-calor');
 var tab=t.closest&&t.closest('#mapaTabs button');
 if(gerar){setTimeout(function(){render(posDaTela(),zonaDaTela());},60);}
 else if(zonaEl){var z=zonaEl.dataset.zona;setTimeout(function(){render(posDaTela(),z);},60);}
 else if(tab){var p=tab.dataset.pos;setTimeout(function(){render(p,'');},60);}
 var enviar=t.closest&&t.closest('#mapaEnviar');
 if(enviar&&sel.length){
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  var texto=(document.getElementById('mapaTexto')||{}).value||'';
  var resp=document.getElementById('mapaResp');
  fetch('/api/thor-review/admin/mapa-calor/feedback',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({posição:posAtual,zona:zonaAtual,opcaoEscolhida:sel.join(' + '),texto:texto.trim()})})
   .then(function(r){return r.json().catch(function(){return{};}).then(function(d){return{ok:r.ok,d:d,status:r.status};});})
   .then(function(x){if(resp)resp.textContent=x.ok?('\\uD83E\\uDDE0 '+(x.d.thorResponde||'Recebi tua resposta, jojos. Entra na reflexão das 04:00.')):('Erro '+x.status+': '+(x.d.error||'não consegui enviar agora'));})
   .catch(function(){if(resp)resp.textContent='Não consegui enviar agora \\u2014 confere a conexão e tentá de novo. Tua escolha continua marcada.';});
 }},true);
buscaApi();
var tentativas=0;
var timer=setInterval(function(){tentativas++;garante();
 if(document.querySelector('#mapaOpcoes .jMapaOp')||tentativas>40)clearInterval(timer);},300);
document.addEventListener('DOMContentLoaded',function(){buscaApi();garante();});
new MutationObserver(function(){trocaRecusa();}).observe(document.body,{childList:true,subtree:true});
}catch(e){}})();
<\/script>`;
patch('public/hbr2-modelos.html', s => {
  if (s.includes('id="jojosMapaCalorDuvidas"')) return s;
  return s.replace(/\s*$/, '') + '\n' + BLOCO + '\n';
});
console.log(log.join('\n'));
if (falhou) { console.error('FALHOU jojosMapaCalorDuvidas'); process.exit(1); }
console.log('OK jojosMapaCalorDuvidas');

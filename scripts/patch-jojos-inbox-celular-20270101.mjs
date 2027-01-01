// Patch jojos 01/01/2027 — Inbox celularzinho (Agente 3).
// Lista fechada tipo iMessage agrupada por dia -> clicar abre a mensagem
// preenchendo o telefone -> voltar pra lista. Motor do inbox intacto
// (mesmo fetch/confirm/recibo); camada DOM por cima, idempotente.
// SEM Desafio (desafio-v13/latest/templates nao sao tocados).
// Conserta tambem o conflito j18/j44: o modal era movido pra dentro do
// telefoninho escondido e o botao amarelo abria invisivel.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const log = []; let falhou = false;
function patch(path, fn, opcional = false) {
  if (!existsSync(path)) { log.push((opcional ? 'PULA ' : 'FALTA ') + path); if (!opcional) falhou = true; return; }
  const antes = readFileSync(path, 'utf8'); const depois = fn(antes);
  if (depois === null) { falhou = true; return; }
  if (depois !== antes) { writeFileSync(path, depois); log.push('PATCH ' + path); }
  else log.push('SEM MUDANCA ' + path);
}
const BLOCO = `<script id="jojosInboxCelular">
(function(){try{
if(window.__jCelInit)return;window.__jCelInit=true;
var css=document.createElement('style');css.textContent=[
/* mata as camadas velhas que brigavam (j18 telefoninho / j44 lista) */
'#j18InboxBtn,#j44Lista,#j44Voltar{display:none!important}',
'#j18Fone{position:fixed!important;inset:0!important;width:auto!important;height:auto!important;background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important;overflow:visible!important;pointer-events:none!important}',
/* j18 sequestra ate o botao amarelo pra dentro do fone escondido: casca
   sempre presente, invisivel e sem bloquear clique; botao/modal clicaveis */
'#j18Fone[hidden]{display:block!important}',
'#j18Fone .j18top{display:none!important}',
'#j18Fone #thorInboxModal,#thorInboxBtn{pointer-events:auto!important}',
/* o telefone */
'#thorInboxModal{padding:10px!important}',
'#thorInboxDialog{width:min(412px,96vw)!important;height:min(844px,96dvh)!important;max-height:96dvh!important;border-radius:40px!important;border:3px solid #9b7cff!important;padding:14px 16px 18px!important;overflow-y:auto!important;overflow-x:hidden!important;box-sizing:border-box!important;scrollbar-width:thin}',
'#jCelStatus{position:sticky;top:-14px;z-index:5;display:flex;justify-content:space-between;align-items:center;margin:-14px -16px 10px;padding:12px 22px 8px;background:#171529;font-size:13px;font-weight:900;color:#f6f3ff}',
'#jCelStatus .jCelNotch{width:110px;height:22px;background:#000;border-radius:999px}',
'#thorInboxDialog h2{font-size:21px!important}',
'#thorInboxCount{display:block;font-size:12px!important;margin-top:2px}',
'#thorInboxClose{border-radius:999px!important;padding:9px 16px!important}',
'#jCelVoltar{display:none;background:#241f3d;color:#fff;border:1px solid #9b7cff;border-radius:999px;padding:9px 16px;font-weight:900;font-size:15px;cursor:pointer;flex:none}',
'#thorInboxDialog.jcel-aberta #jCelVoltar{display:inline-block}',
'#thorInboxDialog.jcel-aberta #jCelStatus .jCelNotch{display:none}',
'#jCelStatus{gap:10px}',
/* some a navegacao velha: dia/tipo/chips sao substituidos pela lista */
'#thorInboxNav,#thorInboxTipos,.thor-msg-nav{display:none!important}',
/* lista iMessage */
'#jCelLista{display:none;flex-direction:column}',
'#thorInboxDialog.jcel-lista #jCelLista{display:flex}',
'#thorInboxDialog.jcel-lista #thorInboxList{display:none!important}',
'#thorInboxDialog.jcel-aberta #thorInboxList{display:block!important}',
'.jCelDia{position:sticky;top:34px;z-index:4;background:#171529;color:#ffd34d;font-weight:900;font-size:13px;padding:10px 4px 6px}',
'.jCelItem{display:flex;gap:12px;align-items:center;width:100%;text-align:left;background:transparent;border:0;border-bottom:1px solid #332b52;padding:13px 4px;color:#f6f3ff;cursor:pointer;box-sizing:border-box;font:inherit}',
'.jCelItem:active{background:#241f3d}',
'.jCelAvatar{flex:none;width:48px;height:48px;border-radius:50%;background:linear-gradient(135deg,#7655dd,#9b7cff);display:flex;align-items:center;justify-content:center;font-size:24px}',
'.jCelMeio{flex:1;min-width:0}',
'.jCelTopo{display:flex;justify-content:space-between;gap:8px;align-items:baseline}',
'.jCelTipo{font-weight:900;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.jCelData{flex:none;font-size:12px;color:#aaa4bc;font-weight:700}',
'.jCelTrecho{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14px;color:#c9c2e8;line-height:1.4;margin-top:2px}',
'.jCelDot{flex:none;width:11px;height:11px;border-radius:50%;background:#0a84ff}',
'.jCelLida{flex:none;color:#8fe3b0;font-size:13px;font-weight:900}',
'.jCelSeta{flex:none;color:#6f6795;font-size:20px;font-weight:900}',
'#jCelVazio{padding:22px 6px;color:#d8d2f5;font-size:15px;line-height:1.55}',
/* mensagem aberta preenchendo o telefone */
'#thorInboxDialog .thor-inbox-item{border-top:0!important;padding:6px 0!important;display:block!important}',
'#thorInboxDialog .thor-inbox-item textarea{border-radius:16px!important;padding:12px!important;font-size:16px!important}',
'#thorInboxDialog .thor-inbox-actions button{border-radius:999px!important;min-height:52px!important;font-size:15px!important}',
'#thorInboxConfirmDialog{width:min(380px,94vw)!important;border-radius:28px!important}'
].join('\\n');document.head.appendChild(css);
var TIPO={avaliacao:'⭐ Avaliação',bifurcacao:'⑂ Bifurcação',retrucada:'↩ Retrucada','cofre-duvida':'🤔 Cofre','thor-desafios':'🧠 Desafio'};
var receipts=null,carregando=false;
function esc(t){return String(t==null?'':t).replace(/[<>&"]/g,function(c){return{'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c];});}
function limpa(t){return String(t==null?'':t).replace(/\\s*\\[[^\\]]*\\]\\s*/g,' ').replace(/\\s+/g,' ').trim();}
function diaDe(r){return String(r.date||'').slice(0,10);}
function fmtDia(d){var p=d.split('-');return p.length===3?(p[2]+'/'+p[1]+'/'+p[0]):d;}
function trecho(r){return limpa(r.thorResponde||r.interpretacao||r.comentarioOriginal||(r.lance&&r.lance.label)||'Mensagem do THOR');}
function dialog(){return document.getElementById('thorInboxDialog');}
function vista(nome){var d=dialog();if(!d)return;d.classList.remove('jcel-lista','jcel-aberta');d.classList.add(nome);d.scrollTop=0;}
function montaEstrutura(){
 var d=dialog();if(!d||document.getElementById('jCelLista'))return !!d;
 var status=document.createElement('div');status.id='jCelStatus';
 var agora=new Date();var hh=String(agora.getHours()).padStart(2,'0'),mm=String(agora.getMinutes()).padStart(2,'0');
 status.innerHTML='<span>'+hh+':'+mm+'</span><span class="jCelNotch"></span><span>🤖 THOR</span>';
 d.prepend(status);
 var cab=d.querySelector('div'); /* linha titulo + fechar */
 var voltar=document.createElement('button');voltar.id='jCelVoltar';voltar.type='button';voltar.textContent='‹ Mensagens';
 voltar.onclick=function(){vista('jcel-lista');buscaLista();};
 if(cab)cab.prepend(voltar);
 /* esconde o textao explicativo dentro do telefone */
 d.querySelectorAll(':scope > div').forEach(function(el){
   if(/Mensagem do THOR: bifurca/.test(el.textContent||''))el.style.display='none';
 });
 var lista=document.createElement('div');lista.id='jCelLista';
 var alvo=document.getElementById('thorInboxList');
 if(alvo&&alvo.parentElement===d)d.insertBefore(lista,alvo);else d.appendChild(lista);
 if(!d.classList.contains('jcel-aberta'))vista('jcel-lista');
 return true;
}
function abreMensagem(r){
 /* dirige o motor existente: filtro Todos -> dia -> chip da mensagem */
 var todos=document.querySelector('[data-inbox-tipo="todos"]');if(todos)todos.click();
 var input=document.getElementById('thorInboxDate');
 if(input&&input.value!==diaDe(r)){input.value=diaDe(r);input.dispatchEvent(new Event('change',{bubbles:true}));}
 var doDia=(receipts||[]).filter(function(x){return diaDe(x)===diaDe(r);});
 var idx=doDia.indexOf(r);
 var chips=[...document.querySelectorAll('[data-inbox-msg]')];
 function confere(){return !!document.querySelector('[data-inbox-sim="'+CSS.escape(String(r.receiptId))+'"],#inboxTxt-'+CSS.escape(String(r.receiptId)));}
 if(chips[idx])chips[idx].click();
 if(!r.confirmed&&!confere()){
   for(var i=0;i<chips.length;i++){chips[i].click();if(confere())break;}
 }
 vista('jcel-aberta');
}
function desenhaLista(){
 var lista=document.getElementById('jCelLista');if(!lista)return;
 if(!receipts||!receipts.length){
   lista.innerHTML='<div id="jCelVazio">📭 Nenhuma mensagem do THOR ainda.<br><span style="color:#aaa4bc;font-size:13px">Bifurcação votada gera mensagem na hora; o resto cai na reflexão dele e a resposta volta aqui.</span></div>';
   vista('jcel-lista');return;
 }
 var html='',diaAtual='';
 receipts.forEach(function(r,i){
   var dia=diaDe(r);
   if(dia!==diaAtual){diaAtual=dia;html+='<div class="jCelDia">'+esc(fmtDia(dia))+'</div>';}
   html+='<button type="button" class="jCelItem" data-jcel="'+i+'">'
     +'<span class="jCelAvatar">🤖</span>'
     +'<span class="jCelMeio"><span class="jCelTopo"><span class="jCelTipo">'+esc(TIPO[r.sourceType]||r.sourceType||'THOR')+'</span>'
     +'<span class="jCelData">'+esc(fmtDia(dia).slice(0,5))+'</span></span>'
     +'<span class="jCelTrecho">'+esc(trecho(r))+'</span></span>'
     +(r.confirmed?'<span class="jCelLida">✓</span>':'<span class="jCelDot" title="não lida"></span>')
     +'<span class="jCelSeta">›</span></button>';
 });
 lista.innerHTML=html;
 lista.querySelectorAll('[data-jcel]').forEach(function(b){
   b.onclick=function(){abreMensagem(receipts[Number(b.getAttribute('data-jcel'))]);};
 });
}
function buscaLista(){
 if(carregando)return;carregando=true;
 fetch('/api/thor-review/inbox',{credentials:'same-origin'})
  .then(function(r){if(!r.ok)throw new Error('http '+r.status);return r.json();})
  .then(function(d){receipts=(d&&d.receipts)||[];desenhaLista();})
  .catch(function(){
    var lista=document.getElementById('jCelLista');
    if(lista)lista.innerHTML='<div id="jCelVazio">⚠️ Não consegui carregar o inbox agora — <b>tuas mensagens NÃO foram apagadas</b>, é só a leitura que falhou.</div>';
  })
  .then(function(){carregando=false;});
}
function fone(){return document.getElementById('j18Fone');}
function liga(){
 var btn=document.getElementById('thorInboxBtn');
 if(btn&&!btn.dataset.jCel){
   btn.dataset.jCel='1';
   btn.addEventListener('click',function(){
     var f=fone();if(f)f.hidden=false; /* conserta abertura invisivel */
     montaEstrutura();vista('jcel-lista');buscaLista();
   },true);
 }
 var fechar=document.getElementById('thorInboxClose');
 if(fechar&&!fechar.dataset.jCel){fechar.dataset.jCel='1';
   fechar.addEventListener('click',function(){var f=fone();if(f)f.hidden=true;});}
 var sim=document.getElementById('thorInboxConfirmSim');
 if(sim&&!sim.dataset.jCel){sim.dataset.jCel='1';
   sim.addEventListener('click',function(){
     setTimeout(function(){vista('jcel-lista');buscaLista();},1600);
   });}
}
function dedupeApagar(){
 var d=dialog();if(!d)return;var vistos=0;
 d.querySelectorAll('button').forEach(function(b){
   if(/apagar esta mensagem/i.test(b.textContent||'')){vistos++;if(vistos>1)b.style.display='none';}
 });
}
montaEstrutura();liga();
setInterval(function(){montaEstrutura();liga();dedupeApagar();},1200);
}catch(e){}})();
<\/script>`;
const alvos = [
  ['public/hbr2-avaliacao.html', false],
  ['public/hbr2-cofre.html', false],
  ['public/hbr2-bifurcacao.html', true],
  ['public/hbr2-thor-desafios.html', true],
  ['public/hbr2-modelos.html', true],
];
for (const [path, opcional] of alvos) {
  patch(path, s => {
    // aud104/j44 fechou script com <\/script> literal: o navegador engole
    // o script seguinte inteiro. Repara o fechamento antes de injetar.
    s = s.split('<\\/script>').join('</script>');
    if (s.includes('id="jojosInboxCelular"')) return s;
    if (!s.includes('thorInboxBtn')) { log.push('SEM INBOX ' + path); return s; }
    if (!s.includes('</body>')) { log.push('ANCORA </body> ' + path); return null; }
    return s.replace('</body>', BLOCO + '\n</body>');
  }, opcional);
}
console.log(log.join('\n'));
if (falhou) { console.error('FALHOU jojosInboxCelular'); process.exit(1); }
console.log('OK jojosInboxCelular');

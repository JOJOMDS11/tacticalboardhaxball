// Patch jojos 01/01/2027 00:44 — Cofre + Inbox CELULARZINHO. SEM Desafio, SEM Modelos.
// Roda DEPOIS de patch-jojos-2318 e patch-jojos-2344 (aud104). Idempotente.
// Inbox: celularzinho do ladinho, lista de mensagens fechada, clicar abre a
// conversa DENTRO do celular preenchendo ele, voltar pra lista no topo do
// celular (iMessage). Nao volta pro inbox horrivel antigo nem pra tela cheia.
// Cofre: feita fica visivel, pendente com Enviar grande, texto limpa so apos
// confirmacao, duvida+amostra embaixo igual resposta, calendario do lado com
// faltam N vermelho, gravar trecho unico em destaque, opcoes mesma cor.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const log=[]; let falhou=false;
function patch(path,fn,opcional=false){
  if(!existsSync(path)){log.push((opcional?'PULA ':'FALTA ')+path); if(!opcional)falhou=true; return;}
  const antes=readFileSync(path,'utf8'); const depois=fn(antes);
  if(depois===null){falhou=true;return;}
  if(depois!==antes){writeFileSync(path,depois);log.push('PATCH '+path);} else log.push('SEM MUDANCA '+path);
}
const BLOCO=`<script id="jojos0044">
(function(){try{
var PAG=/cofre/.test(location.pathname)?'cofre':/bifurc/.test(location.pathname)?'bifurcacao':'avaliacao';
var css=document.createElement('style');css.textContent=[
'html,body{overflow-x:hidden!important;max-width:100%}',
/* ===== INBOX CELULARZINHO ===== */
'#thorInboxModal{position:fixed!important;inset:auto!important;right:14px!important;bottom:14px!important;z-index:10001!important;background:transparent!important;padding:0!important;pointer-events:none!important}',
'#thorInboxModal.aberto{display:block!important}',
'#thorInboxDialog{pointer-events:auto!important;width:min(398px,calc(100vw - 20px))!important;height:min(748px,calc(100dvh - 28px))!important;max-height:calc(100dvh - 28px)!important;box-sizing:border-box!important;background:#0f0e1d!important;border:3px solid #3a3560!important;border-radius:38px!important;padding:0!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;color:#f6f3ff!important;box-shadow:0 18px 60px rgba(0,0,0,.7)!important;font-family:system-ui,sans-serif!important}',
'#j44Notch{flex:0 0 auto;display:flex;justify-content:center;padding:8px 0 2px;background:#17142e}',
'#j44Notch i{display:block;width:110px;height:20px;background:#000;border-radius:999px}',
'#j44Top{flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:8px 14px 10px;background:#17142e;border-bottom:1px solid #332b52}',
'#j44Top .j44ava{flex:0 0 auto;width:40px;height:40px;border-radius:50%;background:linear-gradient(135deg,#7c12c9,#9b7cff);display:grid;place-items:center;font-weight:900;font-size:19px;color:#fff;border:2px solid #e9b7ff}',
'#j44Top .j44tit{flex:1 1 auto;min-width:0;text-align:center}',
'#j44Top .j44tit b{display:block;font-size:17px;line-height:1.15}',
'#j44Top .j44tit span{display:block;font-size:12px;opacity:.72}',
'#j44VoltarLista{flex:0 0 auto;background:none;border:0;color:#b79cff;font-weight:900;font-size:16px;cursor:pointer;padding:8px 2px;visibility:hidden}',
'#j44FecharFone{flex:0 0 auto;background:#241f3d;border:1px solid #4b4269;color:#fff;border-radius:50%;width:34px;height:34px;font-weight:900;cursor:pointer}',
'#thorInboxDialog .j44corpo{flex:1 1 auto;overflow-y:auto;overflow-x:hidden;padding:10px 12px 16px;box-sizing:border-box;scrollbar-width:thin}',
'#thorInboxDialog h2{display:none!important}',
'#thorInboxNav,#thorInboxTipos{margin:2px 0 10px!important}',
'#j44Conversas{display:flex;flex-direction:column}',
'.j44conversa{display:flex;gap:11px;align-items:center;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid #262144;padding:12px 6px;color:#f6f3ff;cursor:pointer;box-sizing:border-box;font:inherit}',
'.j44conversa:hover,.j44conversa:focus-visible{background:#1a1733;border-radius:14px;outline:2px solid #9b7cff}',
'.j44conversa .j44ava2{flex:0 0 auto;width:48px;height:48px;border-radius:50%;background:linear-gradient(135deg,#4c1d95,#7c12c9);display:grid;place-items:center;font-weight:900;font-size:20px;color:#fff}',
'.j44conversa .j44meio{flex:1 1 auto;min-width:0}',
'.j44conversa b{display:flex;gap:7px;align-items:center;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.j44conversa .j44prev{display:block;font-size:14px;opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}',
'.j44conversa .j44ponto{flex:0 0 auto;width:12px;height:12px;border-radius:50%;background:#ffd60a}',
'.j44conversa .j44ok{flex:0 0 auto;color:#4ade80;font-weight:900}',
'.j44conversa .j44seta{flex:0 0 auto;opacity:.45;font-size:20px;font-weight:900}',
'#thorInboxList .thor-inbox-item{display:none!important;border:0!important;padding:4px 2px 14px!important}',
'#thorInboxList .thor-inbox-item.j44aberta{display:block!important}',
'#thorInboxList .thor-inbox-item textarea{width:100%!important;box-sizing:border-box!important;border-radius:18px!important;padding:12px 14px!important;font-size:15px!important}',
'.j44rapidas{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0 2px}',
'.j44rapidas button{background:#241f3d;color:#f6f3ff;border:1px solid #9b7cff;border-radius:999px;padding:9px 14px;font-weight:900;cursor:pointer;font-size:14px}',
'.j44vazia{padding:26px 10px;text-align:center;opacity:.8;font-size:15px;line-height:1.5}',
'@media(max-width:560px){#thorInboxModal{right:8px!important;bottom:8px!important}#thorInboxDialog{width:calc(100vw - 16px)!important;height:min(760px,calc(100dvh - 16px))!important;border-radius:30px!important}}',
/* ===== COFRE ===== */
'#cofreFeitas{display:block!important;background:#0d2b18!important;border:2px solid #22c55e!important;border-radius:14px!important;padding:12px 16px!important;margin:12px 0!important;font-size:16px!important;color:#dcfce7!important}',
'#cofreDuvidasList{display:flex;flex-direction:column;gap:16px}',
'.j44card{display:flex!important;flex-direction:column!important;background:#141126;border:2px solid #4b4269;border-radius:18px;padding:16px!important;box-sizing:border-box;max-width:100%}',
'.j44card.j44feita{border-color:#22c55e!important;opacity:.92}',
'.j44card .j44duvida{order:1;font-size:19px!important;line-height:1.5!important;background:#1d1838;border:1px solid #9b7cff;border-radius:14px;padding:14px 16px!important;margin:0 0 12px!important}',
'.j44card .j44amostra{order:2;margin:0 0 12px!important;max-width:100%}',
'.j44card .j44amostra canvas,.j44card .j44amostra video,.j44card .j44amostra img{max-width:100%!important;height:auto!important;border-radius:12px}',
'.j44card .j44resposta{order:3}',
'.j44card textarea{width:100%!important;box-sizing:border-box!important;min-height:96px;border-radius:14px!important;padding:12px 14px!important;font-size:16px!important}',
'.j44enviar{background:#9b7cff!important;color:#090914!important;font-weight:900!important;border:0!important;border-radius:999px!important;padding:14px 30px!important;font-size:17px!important;cursor:pointer!important;margin-top:12px!important;align-self:flex-end}',
'.j44gravar{outline:3px solid #ffd60a!important;background:#3a2f00!important;color:#ffe97a!important;font-weight:900!important;font-size:16px!important;border-radius:999px!important;padding:12px 22px!important;cursor:pointer!important}',
'.j44opcao{background:#241f3d!important;color:#f6f3ff!important;border:2px solid #6d5bb5!important;border-radius:999px!important;padding:11px 18px!important;font-weight:800!important;cursor:pointer!important;margin:4px!important;font-size:15px!important}',
'.j44opcao[aria-pressed="true"],.j44opcao.sel,.j44opcao.selecionada{border-color:#ffd60a!important;background:#4c1d95!important;box-shadow:0 0 0 2px #ffd60a66!important}',
'.j44opcao[aria-pressed="true"]::before,.j44opcao.sel::before{content:"✓ "}',
'#cofreCalBtn{min-height:44px!important;padding:10px 18px!important;font-weight:900!important;font-size:15px!important;color:#f6f3ff!important;background:#241f3d!important;border:2px solid #9b7cff!important;border-radius:999px!important;cursor:pointer!important}',
'#cofreCalBtn:empty::after{content:"📅 Calendário"}',
'@media(max-width:560px){#j18InboxBtn{padding:10px 14px!important;font-size:13px!important;right:8px!important;bottom:8px!important}}',
'#j44Faltam{display:inline-flex;gap:7px;align-items:center;background:#2b0d12;border:2px solid #ff3b30;border-radius:999px;padding:8px 16px;font-weight:900;color:#fff;margin:6px 8px;vertical-align:middle;font-size:15px}',
'#j44Faltam b{color:#ff3b30;font-size:1.5em;line-height:1}',
'.j44calLado{display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap;vertical-align:middle}'
].join('\\n');document.head.appendChild(css);
function txt(el){return (el&&el.textContent||'').replace(/\\s+/g,' ').trim();}
function botoes(raiz){return [...(raiz||document).querySelectorAll('button,a,[role=button]')];}
function visivel(el){return !!el&&el.offsetParent!==null&&getComputedStyle(el).display!=='none';}

/* ---------- INBOX CELULARZINHO ---------- */
var abertaId=null;
function idMsg(m,i){return m.dataset.receiptId||m.id||('msg-'+i+'-'+txt(m).slice(0,40));}
function tituloMsg(m,i){
 var h=m.querySelector('h3,h4,strong,b');
 var t=h?txt(h):'';
 if(t.length>3&&t.length<70)return t;
 var tipo=(txt(m).match(/(avaliação|bifurcação|cofre|desafio|diário|reflexão|solução)/i)||[])[1];
 return tipo?('THOR · '+tipo):('Mensagem '+(i+1)+' do THOR');
}
function inboxCelular(){
 /* desfaz telefoninho antigo (j18Fone) e lista do aud104: celular novo manda */
 var fone=document.getElementById('j18Fone');
 var modal=document.getElementById('thorInboxModal');
 var dialog=document.getElementById('thorInboxDialog');
 if(fone&&modal&&fone.contains(modal)){document.body.appendChild(modal);}
 if(dialog&&modal&&dialog.parentElement!==modal){modal.appendChild(dialog);}
 if(fone){fone.hidden=true;fone.style.display='none';}
 var btnAntigo=document.getElementById('j18InboxBtn'); if(btnAntigo)btnAntigo.style.display='none';
 var btnInbox=document.getElementById('thorInboxBtn');
 if(btnInbox&&fone&&fone.contains(btnInbox)){document.body.appendChild(btnInbox);btnInbox.style.display='';}
 ['j44Lista','j44Voltar'].forEach(function(id){var e=document.getElementById(id);if(e)e.remove();});
 if(!modal||!dialog)return;
 if(!dialog.querySelector('#j44Top')){
   var notch=document.createElement('div');notch.id='j44Notch';notch.innerHTML='<i></i>';
   var top=document.createElement('div');top.id='j44Top';
   top.innerHTML='<button type="button" id="j44VoltarLista" aria-label="Voltar pras mensagens">‹ Mensagens</button><div class="j44tit"><b>THOR</b><span id="j44Sub">mensagens</span></div><div class="j44ava">T</div><button type="button" id="j44FecharFone" aria-label="Fechar inbox">✕</button>';
   var corpo=document.createElement('div');corpo.className='j44corpo';
   [...dialog.childNodes].forEach(function(n){corpo.appendChild(n);});
   dialog.appendChild(notch);dialog.appendChild(top);dialog.appendChild(corpo);
   top.querySelector('#j44FecharFone').onclick=function(){
     var fechar=document.getElementById('thorInboxClose');
     if(fechar)fechar.click(); else modal.classList.remove('aberto');
   };
   top.querySelector('#j44VoltarLista').onclick=function(){abertaId=null;inboxCelular();};
 }
 var lista=document.getElementById('thorInboxList'); if(!lista)return;
 var msgs=[...lista.querySelectorAll(':scope > .thor-inbox-item')];
 if(!msgs.length)msgs=[...lista.children].filter(function(el){return txt(el).length>25&&el.querySelector('button,textarea');});
 msgs.forEach(function(m){m.classList.add('thor-inbox-item');});
 var conv=document.getElementById('j44Conversas');
 if(!conv){conv=document.createElement('div');conv.id='j44Conversas';lista.parentElement.insertBefore(conv,lista);}
 var nav=document.getElementById('thorInboxNav'),tipos=document.getElementById('thorInboxTipos');
 var voltar=document.getElementById('j44VoltarLista'),sub=document.getElementById('j44Sub');
 var aberta=null;
 msgs.forEach(function(m,i){if(idMsg(m,i)===abertaId)aberta=m;});
 if(abertaId&&!aberta)abertaId=null;
 /* reconstrói a lista fechada só quando muda o conjunto */
 var assinatura=msgs.map(function(m,i){return idMsg(m,i);}).join('|')+'#'+(abertaId||'');
 if(conv.dataset.assinatura!==assinatura){
   conv.dataset.assinatura=assinatura;conv.innerHTML='';
   if(!msgs.length){conv.innerHTML='<div class="j44vazia">Nenhuma mensagem do THOR ainda.<br>Quando ele responder, aparece aqui no celularzinho.</div>';}
   msgs.forEach(function(m,i){
     var t=txt(m),nova=/não lida|nao lida|\\bnova\\b/i.test(t),ok=/respondid|✓|enviado/i.test(t)&&!nova;
     var row=document.createElement('button');row.type='button';row.className='j44conversa';
     row.innerHTML='<span class="j44ava2">T</span><span class="j44meio"><b></b><span class="j44prev"></span></span>'+(nova?'<span class="j44ponto" title="nova"></span>':ok?'<span class="j44ok">✓</span>':'')+'<span class="j44seta">›</span>';
     row.querySelector('b').textContent=tituloMsg(m,i);
     row.querySelector('.j44prev').textContent=t.slice(0,110);
     row.onclick=function(){abertaId=idMsg(m,i);inboxCelular();
       var corpo=dialog.querySelector('.j44corpo');if(corpo)corpo.scrollTop=0;};
     conv.appendChild(row);
   });
 }
 conv.style.display=aberta?'none':'flex';
 lista.style.display=aberta?'block':'none';
 if(nav)nav.style.display=aberta?'none':'';
 if(tipos)tipos.style.display=aberta?'none':'';
 if(voltar)voltar.style.visibility=aberta?'visible':'hidden';
 if(sub)sub.textContent=aberta?'conversa aberta':(msgs.length?msgs.length+' mensagem(ns) · clica pra abrir':'mensagens');
 msgs.forEach(function(m){m.classList.toggle('j44aberta',m===aberta);if(m===aberta)m.style.display='';});
 if(aberta)rapidas(aberta);
}
function rapidas(m){
 if(m.querySelector('.j44rapidas'))return;
 var ta=m.querySelector('textarea'); if(!ta)return;
 if(botoes(m).some(function(b){return /^(concordo|discordo|quase|retrucar)/i.test(txt(b));}))return;
 var row=document.createElement('div');row.className='j44rapidas';
 [['👍 Concordo','Concordo. '],['👎 Discordo','Discordo. '],['🤏 Quase','Quase — '],['↩ Retrucar','']].forEach(function(par){
   var b=document.createElement('button');b.type='button';b.textContent=par[0];
   b.onclick=function(){
     if(par[1]&&ta.value.indexOf(par[1].trim())!==0)ta.value=par[1]+ta.value;
     ta.focus();ta.dispatchEvent(new Event('input',{bubbles:true}));
   };
   row.appendChild(b);
 });
 ta.parentElement.insertBefore(row,ta);
}

/* ---------- COFRE ---------- */
function calendarioLado(){
 var chipVelho=document.getElementById('j18Dias'); if(chipVelho)chipVelho.style.display='none';
 if(PAG!=='cofre')return;
 var dev=null;
 document.querySelectorAll('.j31badge,.j25bar,.j31bar,[class*=dias-devendo]').forEach(function(el){
   var m=txt(el).match(/devendo:?\\s*(\\d+)|(\\d+)\\s*dias?\\s*(de lições\\s*)?devendo/i); if(m)dev=+(m[1]||m[2]);
   var bar=el.closest('div'); if(bar&&/hoje|devendo/i.test(txt(bar))&&!bar.querySelector('#cofreCalBtn'))bar.style.display='none'; else el.style.display='none';
 });
 if(dev===null){var m=document.body.innerText.match(/faltam\\s*(\\d+)|((\\d+)\\s*dias?\\s*(de lições\\s*)?devendo)/i);if(m)dev=+(m[1]||m[3]);}
 var cal=document.getElementById('cofreCalBtn');
 if(cal&&!txt(cal))cal.textContent='📅 Calendário';
 var chip=document.getElementById('j44Faltam');
 if(dev!==null&&cal){
   if(!chip){chip=document.createElement('span');chip.id='j44Faltam';}
   var chipHtml='faltam <b>'+dev+'</b> dia(s)'; if(chip.innerHTML!==chipHtml)chip.innerHTML=chipHtml;
   var wrap=cal.closest('.calwrap')||cal;
   if(chip.parentElement!==wrap.parentElement||chip.previousElementSibling!==wrap)wrap.after(chip);
 }
}
function cofre(){
 if(PAG!=='cofre')return;
 calendarioLado();
 var feitas=document.getElementById('cofreFeitas');
 if(feitas){feitas.style.display='block';if(!txt(feitas))feitas.textContent='Nenhuma dúvida enviada hoje ainda.';}
 var lista=document.getElementById('cofreDuvidasList'); if(!lista)return;
 var cards=[...lista.children].filter(function(el){return txt(el).length>15;});
 cards.forEach(function(card){
   card.classList.add('j44card');
   var t=txt(card),feita=/respondida|já enviada|✓ feita|feita ✓/i.test(t);
   card.classList.toggle('j44feita',feita);
   if(feita&&card.style.display==='none')card.style.display=''; /* feita fica */
   /* dúvida em cima, amostra embaixo igual resposta, resposta por último */
   [...card.children].forEach(function(el){
     var et=txt(el);
     if(el.querySelector('canvas,video,img')&&!el.querySelector('textarea'))el.classList.add('j44amostra');
     else if(el.querySelector('textarea'))el.classList.add('j44resposta');
     else if(et.length>25&&!el.querySelector('button'))el.classList.add('j44duvida');
   });
   /* gravar trecho único em destaque; gravar frame some */
   var gravadores=botoes(card).filter(function(b){return /gravar/i.test(txt(b));});
   var trecho=null;
   gravadores.forEach(function(b){
     if(/gravar frame/i.test(txt(b))){b.style.display='none';return;}
     if(!trecho){trecho=b;b.classList.add('j44gravar');if(!/gravar trecho/i.test(txt(b)))b.textContent='⏺ Gravar trecho';}
     else b.style.display='none';
   });
   /* opções mesma cor, marcador visível */
   botoes(card).forEach(function(b){
     var bt=txt(b);
     if(/enviar|responder|gravar|ver lance|replay|calend/i.test(bt))return;
     if(bt.length>0&&bt.length<42&&!b.classList.contains('j44enviar')){
       b.classList.add('j44opcao');
       if(!b.dataset.j44op){b.dataset.j44op='1';b.addEventListener('click',function(){
         botoes(card).forEach(function(x){if(x.classList.contains('j44opcao'))x.setAttribute('aria-pressed','false');});
         b.setAttribute('aria-pressed','true');
       });}
     }
   });
   /* pendente com Enviar grande; feita sem enviar de novo */
   var enviar=botoes(card).find(function(b){return /^(enviar|responder|salvar resposta)/i.test(txt(b));});
   if(enviar){enviar.classList.add('j44enviar');if(feita)enviar.style.display='none';}
   else if(!feita&&card.querySelector('textarea')&&!card.querySelector('.j44enviar')){
     var form=card.querySelector('form');
     if(form){var b=document.createElement('button');b.type='submit';b.className='j44enviar';b.textContent='Enviar';form.appendChild(b);}
   }
 });
}
/* texto limpa SÓ após confirmação; rascunho dos outros cards não some */
var rascunhos=new Map();
document.addEventListener('click',function(e){
 var b=e.target.closest&&e.target.closest('button'); if(!b)return;
 if(!/^(enviar|responder|salvar)/i.test(txt(b)))return;
 document.querySelectorAll('#cofreDuvidasList textarea').forEach(function(ta){rascunhos.set(ta,ta.value);});
 var card=b.closest('#cofreDuvidasList > *');
 setTimeout(function(){
   rascunhos.forEach(function(v,ta){
     var dono=ta.closest('#cofreDuvidasList > *');
     if(dono!==card&&!ta.value&&v)ta.value=v; /* devolve rascunho alheio */
   });
 },1300);
 if(card){
   var ta=card.querySelector('textarea'); var tentativas=0;
   var timer=setInterval(function(){
     tentativas++;
     if(/respondida|enviado|salvo no servidor|✓/i.test(txt(card))){if(ta)ta.value='';clearInterval(timer);}
     else if(tentativas>50)clearInterval(timer); /* sem confirmação, não limpa */
   },300);
 }
},true);
var rodando=false,agendado=null;
function roda(){if(rodando)return;rodando=true;try{inboxCelular();cofre();}catch(e){}rodando=false;}
function agenda(){if(agendado)return;agendado=setTimeout(function(){agendado=null;roda();},250);}
roda();setInterval(roda,1400);
new MutationObserver(agenda).observe(document.body,{childList:true,subtree:true});
}catch(e){}})();
</script>`;
for(const [path,opcional] of [['public/hbr2-avaliacao.html',false],['public/hbr2-cofre.html',false],['public/hbr2-bifurcacao.html',true]]){
  patch(path,s=>{
    s=s.replace(/<\\+\/script>/g,'</script>'); // aud104 gravou <\/script>: script nunca fechava
    if(s.includes('id="jojos0044"'))return s;
    if(!s.includes('</body>')){log.push('ANCORA </body> '+path);return null;}
    return s.replace('</body>',BLOCO+'\n</body>');
  },opcional);
}
console.log(log.join('\n'));
if(falhou){console.error('FALHOU jojos0044');process.exit(1);}
console.log('OK jojos0044');

// Patch jojos aud104 31/12/2026 23:44 — roda DEPOIS do patch-jojos-2318.
// Avaliação/Cofre/Bifurcação: header novo, reportar bug em outro lugar
// (canto esquerdo, longe do inbox), replay em cima do campo (Avaliação),
// inbox tipo iMessage: lista fechada, clicar abre preenchendo, voltar lista.
// Idempotente, camada DOM defensiva. SEM Desafios, SEM Modelos.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const log=[]; let falhou=false;
function patch(path,fn,opcional=false){
  if(!existsSync(path)){log.push((opcional?'PULA ':'FALTA ')+path); if(!opcional)falhou=true; return;}
  const antes=readFileSync(path,'utf8'); const depois=fn(antes);
  if(depois===null){falhou=true;return;}
  if(depois!==antes){writeFileSync(path,depois);log.push('PATCH '+path);} else log.push('SEM MUDANCA '+path);
}
const BLOCO=`<script id="jojos2344">
(function(){try{
var PAG=/cofre/.test(location.pathname)?'cofre':/bifurc/.test(location.pathname)?'bifurcacao':'avaliacao';
var css=document.createElement('style');css.textContent=[
'html,body{overflow-x:hidden!important;max-width:100%}',
/* header novo: faixa roxa chamativa, titulo grande, botoes pill */
'header,#cab,.cabecalho,[class*=header i]{background:linear-gradient(110deg,#2a1450,#4c1d95 55%,#7c12c9)!important;border:2px solid #e9b7ff!important;border-radius:16px!important;padding:12px 16px!important;margin:8px auto!important;max-width:min(1400px,calc(100vw - 16px))!important;box-sizing:border-box!important;color:#fff!important}',
'header h1,header h2,#cab h1{font-size:clamp(22px,3vw,34px)!important;font-weight:900!important;color:#fff!important;margin:0!important;text-align:center!important}',
'header button,header a,#cab button{border-radius:999px!important;font-weight:900!important;min-height:40px!important;padding:8px 16px!important}',
/* reportar bug em outro lugar: canto inferior esquerdo, longe do inbox */
'.j44bug{position:fixed!important;left:14px!important;bottom:14px!important;z-index:9997!important;background:#ffd60a!important;color:#1a1200!important;border:2px solid #000!important;border-radius:999px!important;padding:12px 18px!important;font-weight:900!important;font-size:15px!important;cursor:pointer!important;box-shadow:0 6px 24px rgba(0,0,0,.45)!important}',
/* replay em cima do campo */
'#j44ReplayBar{display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;margin:6px auto;max-width:min(1200px,calc(100vw - 16px))}',
'#j44ReplayBar button{background:#7c12c9;color:#fff;border:2px solid #e9b7ff;border-radius:999px;padding:11px 20px;font-weight:900;font-size:15px;cursor:pointer}',
/* inbox iMessage: lista fechada -> abre preenchendo -> voltar */
'#j44Lista{display:flex;flex-direction:column;gap:8px}',
'.j44item{display:block;width:100%;text-align:left;background:#1d1a33;border:1px solid #4b4269;border-radius:14px;padding:12px 14px;color:#f6f3ff;cursor:pointer;box-sizing:border-box}',
'.j44item b{display:block;font-size:15px;margin-bottom:2px}',
'.j44item span{display:block;font-size:13px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.j44item .j44nova{color:#ffd60a;font-weight:900}',
'#j44Voltar{background:#241f3d;color:#fff;border:1px solid #9b7cff;border-radius:999px;padding:9px 16px;font-weight:900;cursor:pointer;margin-bottom:10px}',
'.j44aberta{display:block!important}'
].join('\\n');document.head.appendChild(css);
function txt(el){return (el&&el.textContent||'').replace(/\\s+/g,' ').trim();}
function botoes(){return [...document.querySelectorAll('button,a,[role=button]')];}
/* reportar bug: um so, canto esquerdo */
function bug(){
 var v=botoes().filter(function(b){return /reportar bug/i.test(txt(b));});
 v.slice(1).forEach(function(b){b.style.display='none';});
 if(v[0]&&!v[0].classList.contains('j44bug')){v[0].classList.add('j44bug');document.body.appendChild(v[0]);}
}
/* replay em cima do campo (Avaliacao): barra colada acima do canvas */
function replayCima(){
 if(PAG!=='avaliacao')return;
 var cv=document.querySelector('canvas'); if(!cv||document.getElementById('j44ReplayBar'))return;
 var bar=document.createElement('div');bar.id='j44ReplayBar';
 var btn=document.getElementById('j18ReplayBtn');
 if(btn){bar.appendChild(btn);btn.textContent='▶ Replay + digitar';}
 else{
  var b=document.createElement('button');b.type='button';b.textContent='▶ Replay + digitar (popup)';
  b.onclick=function(){var alvo=document.getElementById('j18ReplayBtn');if(alvo)alvo.click();};
  bar.appendChild(b);
 }
 cv.parentElement.insertBefore(bar,cv);
}
/* inbox iMessage dentro do telefoninho j18Fone */
function mensagens(box){
 var lista=box.querySelector('#thorInboxList');
 var filhos=lista?[...lista.children]:[...box.children];
 return filhos.filter(function(el){
   return el.id!=='j44Lista'&&el.id!=='j44Voltar'&&txt(el).length>25&&
     el.querySelector('button,a,textarea');
 });
}
function inboxIMessage(){
 var fone=document.getElementById('j18Fone'); if(!fone||fone.hidden)return;
 var corpo=fone.querySelector('#j18FoneCorpo')||fone;
 var box=corpo.querySelector('#thorInboxDialog,#thorInboxModal,.thor-inbox,[id*=inbox i],[class*=inbox i]')||corpo;
 var msgs=mensagens(box);
 if(msgs.length<2)return;
 var lista=document.getElementById('j44Lista');
 if(!lista){
   lista=document.createElement('div');lista.id='j44Lista';
   var voltar=document.createElement('button');voltar.id='j44Voltar';voltar.type='button';
   voltar.textContent='‹ Mensagens';voltar.style.display='none';
   voltar.onclick=function(){
     msgs.forEach(function(m){m.style.display='none';m.classList.remove('j44aberta');});
     lista.style.display='flex';voltar.style.display='none';
   };
   box.prepend(voltar);box.prepend(lista);
   msgs.forEach(function(m,i){
     var t=txt(m);
     var item=document.createElement('button');item.type='button';item.className='j44item';
     var nova=/não lida|nao lida|nova/i.test(t);
     item.innerHTML='<b>'+(nova?'<span class="j44nova">● </span>':'')+'Mensagem '+(i+1)+' do THOR</b><span></span>';
     item.querySelector('span:last-child').textContent=t.slice(0,90);
     item.onclick=function(){
       lista.style.display='none';
       msgs.forEach(function(x){x.style.display='none';x.classList.remove('j44aberta');});
       m.style.display='block';m.classList.add('j44aberta');
       voltar.style.display='inline-block';
       fone.scrollTop=0;
     };
     lista.appendChild(item);
     m.style.display='none';
   });
 }
}
function roda(){try{bug();replayCima();inboxIMessage();}catch(e){}}
roda();setInterval(roda,1200);
new MutationObserver(function(){roda();}).observe(document.body,{childList:true,subtree:true});
}catch(e){}})();
<\\/script>`;
for(const [path,opcional] of [['public/hbr2-avaliacao.html',false],['public/hbr2-cofre.html',false],['public/hbr2-bifurcacao.html',true]]){
  patch(path,s=>{
    if(s.includes('id="jojos2344"'))return s;
    if(!s.includes('</body>')){log.push('ANCORA </body> '+path);return null;}
    return s.replace('</body>',BLOCO+'\n</body>');
  },opcional);
}
console.log(log.join('\n'));
if(falhou){console.error('FALHOU jojos2344');process.exit(1);}
console.log('OK jojos2344');

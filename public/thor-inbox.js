/* jojos-inbox-clique: insertBefore nunca quebra (thor-inbox.js:84) */
(function(){try{if(window.__jCliqueGuarda)return;window.__jCliqueGuarda=true;
var orig=Node.prototype.insertBefore;
Node.prototype.insertBefore=function(novo,ref){
  if(ref&&ref.parentNode!==this){
    if(novo.parentNode===this)return novo; /* ja ta aqui: nao move, senao observer loopa */
    return this.appendChild(novo);
  }
  return orig.call(this,novo,ref);
};}catch(e){}})();
(function(){
var btn=document.getElementById('thorInboxBtn'),modal=document.getElementById('thorInboxModal');
if(!btn||!modal||document.getElementById('thorInboxDock'))return;
var M='html body #thorInboxDock ',I=M+'.thor-inbox-item';
var css=[
'html body #thorInboxDock{display:block;width:min(560px,calc(100% - 24px));margin:12px auto;font-family:Inter,system-ui,sans-serif;text-align:left}',
M+'#thorInboxBtn{position:static!important;display:flex!important;width:100%;justify-content:center;align-items:center;gap:8px;animation:none;margin:0;min-height:48px;border-radius:12px!important;background:#9b7cff!important;color:#090914!important;border:0!important;box-shadow:none!important;font-size:15px!important}',
'html body #thorInboxDock.aberto #thorInboxBtn{display:none!important}',
M+'#thorInboxModal{position:static!important;inset:auto;z-index:auto!important;padding:0!important;background:none!important;width:100%;max-width:none!important}',
M+'#thorInboxModal.aberto{display:block}',
M+'#thorInboxDialog{width:100%!important;max-width:none!important;max-height:none!important;overflow:visible!important;margin:0!important;box-sizing:border-box;background:#121121!important;border:1px solid #443b74!important;border-radius:16px!important;box-shadow:none;padding:16px!important;font-size:15px;line-height:1.45}',
M+'#thorInboxDialog h2{font-size:22px;font-weight:800}',
M+'#thorInboxCount{display:inline-block;font-size:12px!important;font-weight:700;background:#ffc95c;color:#1a1200!important;border-radius:99px;padding:3px 10px;vertical-align:middle}',
M+'#thorInboxCount:empty{display:none}',
M+'#thorInboxClose{background:#9b7cff!important;color:#090914!important;min-height:40px;white-space:nowrap}',
M+'#thorInboxDialog>div:nth-child(2){margin:8px 0!important;color:#b8b2d4!important}',
M+'#thorInboxNav{background:none!important;border:0!important;padding:0!important}',
M+'#thorInboxDate,'+M+'#thorInboxCalBtn{flex:1;min-width:0;background:#0c0b1a!important;border-color:#2d2950!important;min-height:40px;color-scheme:dark}',
M+'#thorInboxNav button{background:#211d3d!important;border:1px solid #2d2950!important;border-radius:10px!important;font-size:13px!important;min-height:40px}',
M+'#thorInboxPrev::after{content:" Ant."}',M+'#thorInboxNext::before{content:"Próx. "}',
M+'#thorInboxDayInfo{flex-basis:100%;color:#b8b2d4!important;font-size:12px!important}',
M+'#thorInboxTipos button,'+M+'#thorInboxLida button,'+M+'.thor-msg-chip{background:#211d3d!important;color:#b8b2d4!important;border:1px solid #2d2950!important;border-radius:99px!important;padding:7px 12px!important;font:700 12px/1.3 Inter,system-ui,sans-serif!important;min-height:36px;cursor:pointer}',
M+'#thorInboxTipos button.sel,'+M+'#thorInboxLida button[aria-pressed=true],'+M+'.thor-msg-chip[aria-current=true]{background:#3b1470!important;color:#f6f3ff!important;border-color:#9b7cff!important}',
M+'.thor-msg-chip:disabled{opacity:.35}',
M+'#thorInboxLida{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 8px}',
M+'.thor-msg-nav{display:flex;gap:6px;flex-wrap:wrap}',
I+'{display:flex;flex-direction:column;gap:10px;background:#17142e!important;border:1px solid #9b7cff!important;border-radius:14px!important;padding:14px!important;margin:10px 0 0!important;font-size:15px;line-height:1.5}',
I+'>*{margin:0!important}',
I+' .thor-responde{background:#211d3d!important;border:1px solid #443b74!important;padding:10px 12px!important}',
I+' .thor-responde>div:nth-child(2){font-size:15px!important;line-height:1.5!important}',
I+' a[href]{display:block!important;margin:8px 0 0!important;text-align:center;background:#ffc95c!important;color:#1a1200!important;border-radius:10px!important;padding:12px!important}',
I+' .jojos2002-bar{display:none!important}',
I+' .j08-bar{margin:0;border-top:1px solid #2d2950}',
I+' .j08-bar>button{flex:1 1 90px;min-height:40px;font-size:13px}',
I+' .j08-bar>button:nth-of-type(4){display:none}',
I+' .j08-retrucar{order:-1}',
I+' .j08-retrucar::before{content:"Retrucar o THOR";font-size:12px;font-weight:700}',
I+' .j08-enviar{width:100%}',
I+' textarea{background:#0c0b1a!important;border:1px solid #2d2950!important;border-radius:10px;font-size:16px;min-height:64px;margin:0!important;width:100%;box-sizing:border-box;color:#f6f3ff}',
I+' .ti-conferir{background:#211d3d;color:#f6f3ff;border:1px solid #443b74;border-radius:10px;min-height:44px;font:700 13px Inter,system-ui,sans-serif;cursor:pointer}',
I+':not(.ti-aberto)>textarea,'+I+':not(.ti-aberto)>.thor-inbox-actions{display:none}',
I+' .thor-inbox-actions{position:static;background:none;border:0;padding:0}',
M+'#thorInboxCalBtn:empty::before{content:"📅 Escolher dia"}',
'html body #jojos1953-bar{position:static!important;display:flex;justify-content:flex-end;margin:8px 12px}',
'html body #jojos1953-bar button{position:static!important}',
I+' .aud55-apagar{display:none!important}',
I+' .j08-retrucar>.j08-enviar{flex:none;min-height:46px}',
I+' .aud59-apagar{background:none;border:1px solid #4a1020;color:#ff7d8a;font-size:13px;padding:8px}'
].join('\n');
var st=document.createElement('style');st.textContent=css;document.body.appendChild(st);

var dock=document.createElement('div');dock.id='thorInboxDock';
var header=document.querySelector('header');
if(header)header.insertAdjacentElement('afterend',dock);
else{var alvo=document.querySelector('main,.wrap')||document.body;alvo.insertBefore(dock,alvo.firstChild);}
dock.appendChild(btn);dock.appendChild(modal);
modal.removeAttribute('aria-modal');modal.setAttribute('role','region');
document.getElementById('thorInboxClose').textContent='Recolher';

var lida='todos';
window.__thorFiltroLida=function(r){return lida==='todos'||(lida==='lida')===!!r.confirmed;};
var filtro=document.createElement('div');filtro.id='thorInboxLida';
[['todos','Lidas e não lidas'],['nao','Não lidas'],['lida','Lidas']].forEach(function(p){
 var b=document.createElement('button');b.type='button';b.textContent=p[1];b.setAttribute('aria-pressed',String(p[0]===lida));
 b.onclick=function(){lida=p[0];
  filtro.querySelectorAll('button').forEach(function(x){x.setAttribute('aria-pressed',String(x===b));});
  if(window.__thorRedraw)window.__thorRedraw();};
 filtro.appendChild(b);
});
var list=document.getElementById('thorInboxList');
list.parentNode.insertBefore(filtro,list);

var cal=document.getElementById('thorInboxCalBtn');
if(cal&&typeof window.thorCalPop!=='function'){
 var dia=document.createElement('input');dia.type='date';dia.id='thorInboxDate';dia.setAttribute('aria-label','Escolher dia do inbox');
 dia.onchange=function(){if(window.__thorSetDay)window.__thorSetDay(dia.value);};
 cal.parentNode.replaceWith(dia);
}

var badge=document.getElementById('thorInboxBadge'),count=document.getElementById('thorInboxCount');
function ajusta(){
 var aberto=modal.classList.contains('aberto');
 if(dock.classList.contains('aberto')!==aberto)dock.classList.toggle('aberto',aberto);
 if(btn.parentNode!==dock)dock.insertBefore(btn,modal);
 var n=badge.style.display==='none'?0:Number(badge.textContent)||0;
 var txt=n?n+(n===1?' não lida':' não lidas'):'';
 if(count.textContent!==txt)count.textContent=txt;
 document.querySelectorAll('#thorInboxTipos button').forEach(function(b){
  if(!b.classList.contains('sel')&&/118, 85, 221|#7655dd/.test(b.getAttribute('style')||''))b.classList.add('sel');});
 list.querySelectorAll('.thor-inbox-item').forEach(function(it){
  var ta=it.querySelector(':scope > textarea');
  if(ta&&!it.querySelector(':scope > .ti-conferir')){
   var c=document.createElement('button');c.type='button';c.className='ti-conferir';c.textContent='Conferir a leitura do THOR';
   c.setAttribute('aria-expanded','false');
   c.onclick=function(){c.setAttribute('aria-expanded',String(it.classList.toggle('ti-aberto')));};
   it.insertBefore(c,ta);
  }
  var dt=it.firstElementChild,iso=dt&&!dt.children.length&&dt.textContent.match(/^(\d{4})-(\d\d)-(\d\d)/);
  if(iso)dt.textContent=dt.textContent.replace(iso[0],iso[3]+'/'+iso[2]+'/'+iso[1]);
  var bar=it.querySelector(':scope > .j08-bar');
  if(bar&&!bar.dataset.ti){bar.dataset.ti='1';var f=document.activeElement;
   bar.querySelectorAll(':scope > button')[3].click();document.activeElement.blur();if(f&&f!==document.body&&f.focus)f.focus({preventScroll:true});}
 });
}
new MutationObserver(ajusta).observe(dock,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style']});
ajusta();
})();

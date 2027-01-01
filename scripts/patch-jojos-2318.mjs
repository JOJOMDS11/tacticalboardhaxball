// Patch jojos aud101 31/12/2026 23:18 — Cofre/Avaliação/Bifurcação/Inbox.
// SEM Desafios, SEM Modelos. Idempotente. Roda sobre 1931+1936+1953+2002+2008
// e inbox-thor.patch (GPT) se presente; camada DOM defensiva por cima.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const log=[]; let falhou=false;
function patch(path,fn,opcional=false){
  if(!existsSync(path)){log.push((opcional?'PULA ':'FALTA ')+path); if(!opcional)falhou=true; return;}
  const antes=readFileSync(path,'utf8'); const depois=fn(antes);
  if(depois===null){falhou=true;return;}
  if(depois!==antes){writeFileSync(path,depois);log.push('PATCH '+path);} else log.push('SEM MUDANCA '+path);
}
const BLOCO=`<script id="jojos2318">
(function(){try{
var PAG=/cofre/.test(location.pathname)?'cofre':/bifurc/.test(location.pathname)?'bifurcacao':'avaliacao';
var css=document.createElement('style');css.textContent=[
'html,body{overflow-x:hidden!important;max-width:100%}',
'.j18chip{display:inline-flex;gap:6px;align-items:center;background:#17142e;border:1px solid #4b4269;border-radius:999px;padding:6px 12px;font-weight:800;color:#f6f3ff;margin:4px}',
'.j18chip b{color:#ff3b30;font-size:1.25em}',
'#j18InboxBtn{position:fixed;right:14px;bottom:14px;z-index:9998;background:#9b7cff;color:#090914;border:0;border-radius:999px;padding:13px 18px;font-weight:900;font-size:15px;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.45)}',
'#j18Fone{position:fixed;right:14px;bottom:70px;z-index:9999;width:min(400px,calc(100vw - 28px));height:min(720px,calc(100dvh - 90px));background:#121121;border:2px solid #9b7cff;border-radius:28px;overflow:auto;padding:14px;box-sizing:border-box;color:#f6f3ff;box-shadow:0 12px 40px rgba(0,0,0,.6)}',
'#j18Fone[hidden]{display:none!important}',
'#j18Fone .j18top{display:flex;justify-content:space-between;align-items:center;font-weight:900;margin-bottom:8px}',
'#j18Fone button{cursor:pointer}',
'#j18Modal{position:fixed;inset:0;z-index:10000;background:rgba(9,9,20,.85);display:flex;align-items:center;justify-content:center}',
'#j18Modal[hidden]{display:none!important}',
'#j18Modal .j18box{background:#121121;border:1px solid #9b7cff;border-radius:16px;width:min(920px,calc(100vw - 24px));max-height:94dvh;overflow:auto;padding:14px;box-sizing:border-box;color:#f6f3ff}',
'#j18Modal iframe{width:100%;height:70dvh;border:0;border-radius:10px;background:#000}',
'#j18Modal canvas{width:100%;background:#222;border-radius:10px}',
'#j18Modal textarea{width:100%;min-height:90px;box-sizing:border-box;margin-top:8px}',
'.j18gravar{outline:3px solid #ffd60a!important;font-weight:900!important;font-size:1.05em!important}',
'.j18duvida{font-size:1.12em!important;line-height:1.45!important;background:#17142e;border:1px solid #9b7cff;border-radius:12px;padding:14px!important;margin:12px 0!important}',
'.j18enviar{background:#9b7cff!important;color:#090914!important;font-weight:900!important;border:0!important;border-radius:999px!important;padding:11px 20px!important;cursor:pointer}'
].join('\\n');document.head.appendChild(css);
function txt(el){return (el&&el.textContent||'').replace(/\\s+/g,' ').trim();}
function botoes(){return [...document.querySelectorAll('button,a,[role=button]')];}
/* dias devendo: tira barra hoje/calendario horrivel, chip do lado do titulo */
function dias(){
  var dev=null;
  document.querySelectorAll('.j31badge,.j25bar,.j31bar,[class*=dias-devendo]').forEach(function(el){
    var m=txt(el).match(/devendo:?\\s*(\\d+)/i); if(m)dev=+m[1];
    var bar=el.closest('div'); if(bar&&/hoje|devendo/i.test(txt(bar)))bar.style.display='none'; else el.style.display='none';
  });
  botoes().forEach(function(b){ if(/^(▸|▾)?\\s*(calendário \\/ outros dias|expandir dias|só hoje|mostrar só hoje)/i.test(txt(b))) b.style.display='none'; });
  if(dev===null){var m=document.body.innerText.match(/(\\d+)\\s*dias?\\s*(de lições\\s*)?devendo/i); if(m)dev=+m[1];}
  if(dev!==null&&!document.getElementById('j18Dias')){
    var h=document.querySelector('h1,h2,header'); var chip=document.createElement('span');chip.id='j18Dias';chip.className='j18chip';
    chip.innerHTML=(PAG==='bifurcacao'?'Bifurcação do dia · ':'')+'faltam <b>'+dev+'</b> dia(s) de lições';
    if(h)h.appendChild(chip); else document.body.prepend(chip);
  }
}
/* um reportar bug so */
function bug(){var v=botoes().filter(function(b){return /reportar bug/i.test(txt(b));}); v.slice(1).forEach(function(b){b.style.display='none';});}
/* sem spoiler fora; gravar trecho/frame = uma opcao, com destaque */
function gravar(){
  botoes().forEach(function(b){var t=txt(b);
    if(/sem spoiler/i.test(t))b.style.display='none';
    if(/gravar frame/i.test(t))b.style.display='none';
    if(/gravar trecho|gravar jogada|gravar\\/salvar/i.test(t)){b.classList.add('j18gravar'); if(/gravar jogada|gravar\\/salvar/i.test(t))b.textContent='⏺ Gravar trecho';}
  });
  document.querySelectorAll('label,span,p,small').forEach(function(el){if(el.children.length===0&&/confirmar sem spoiler|sem spoilers/i.test(txt(el)))el.style.display='none';});
}
/* inbox popup telefoninho do ladinho; ver lance abre popup, nao direciona */
function modal(html){
  var m=document.getElementById('j18Modal');
  if(!m){m=document.createElement('div');m.id='j18Modal';document.body.appendChild(m);}
  m.innerHTML='<div class="j18box"><div style="display:flex;justify-content:flex-end"><button type="button" id="j18Fecha">✕ Fechar</button></div>'+html+'</div>';
  m.hidden=false; m.querySelector('#j18Fecha').onclick=function(){m.hidden=true;m.innerHTML='';};
  return m;
}
function inbox(){
  var box=document.querySelector('#thorInboxDialog,#thorInboxModal,.thor-inbox,[id*=inbox i],[class*=inbox i]');
  if(box&&box.id!=='j18Fone'&&!box.closest('#j18Fone')){
    var fone=document.getElementById('j18Fone');
    if(!fone){fone=document.createElement('div');fone.id='j18Fone';fone.hidden=true;
      fone.innerHTML='<div class="j18top"><span>📥 Inbox do THOR</span><button type="button" id="j18FoneFecha">✕</button></div><div id="j18FoneCorpo"></div>';
      document.body.appendChild(fone);
      fone.querySelector('#j18FoneFecha').onclick=function(){fone.hidden=true;};
      var btn=document.createElement('button');btn.id='j18InboxBtn';btn.type='button';btn.textContent='📥 Inbox THOR';
      btn.onclick=function(){fone.hidden=!fone.hidden;};document.body.appendChild(btn);
    }
    var corpo=fone.querySelector('#j18FoneCorpo');
    if(box.parentElement!==corpo){box.style.display='';box.removeAttribute('hidden');corpo.appendChild(box);}
  }
  botoes().forEach(function(b){
    if(/ver (o )?lance/i.test(txt(b))&&!b.dataset.j18){
      b.dataset.j18='1';
      b.addEventListener('click',function(e){
        var href=b.href||b.dataset.href||b.getAttribute('data-url');
        if(href&&!/^#/.test(href)){e.preventDefault();e.stopImmediatePropagation();
          modal('<iframe src="'+href.replace(/"/g,'&quot;')+'" title="Lance"></iframe>');}
      },true);
    }
  });
}
/* popup replay + digitar na mesma tela, sem scroll */
function replayPopup(){
  if(document.getElementById('j18ReplayBtn'))return;
  var cv=document.querySelector('canvas'); if(!cv)return;
  var btn=document.createElement('button');btn.id='j18ReplayBtn';btn.type='button';btn.className='j18chip';
  btn.textContent='▶ Replay + digitar (popup)';
  btn.onclick=function(){
    var m=modal('<canvas id="j18Cv"></canvas><textarea id="j18Txt" placeholder="Digita vendo o lance..."></textarea>');
    var c2=m.querySelector('#j18Cv'),ta=m.querySelector('#j18Txt');
    var main=document.querySelector('textarea');
    if(main)ta.value=main.value;
    ta.oninput=function(){if(main){main.value=ta.value;main.dispatchEvent(new Event('input',{bubbles:true}));}};
    var timer=setInterval(function(){
      if(m.hidden){clearInterval(timer);return;}
      var src=document.querySelector('canvas'); if(!src)return;
      if(c2.width!==src.width){c2.width=src.width;c2.height=src.height;}
      try{c2.getContext('2d').drawImage(src,0,0);}catch(_){}
    },100);
  };
  (document.querySelector('h1,h2,header')||document.body).appendChild(btn);
}
/* Cofre: feita fica, pendente tem enviar, limpa texto, duvida amostra embaixo */
function cofre(){
  if(PAG!=='cofre')return;
  document.querySelectorAll('[class*=duvida i],[class*=cofre i],article,section').forEach(function(el){
    var t=txt(el); if(t.length<20||t.length>4000)return;
    if(/respondida|feita|✓/i.test(t)&&el.style.display==='none')el.style.display='';
    if(/pendente/i.test(t)&&!el.querySelector('.j18enviar')&&!botoes.call(null).length){}
  });
  document.querySelectorAll('form').forEach(function(f){
    if(f.dataset.j18)return; f.dataset.j18='1';
    f.addEventListener('submit',function(){setTimeout(function(){f.querySelectorAll('textarea').forEach(function(t){t.value='';});},300);});
  });
  botoes().forEach(function(b){
    if(/^(enviar|responder|salvar)/i.test(txt(b))&&!b.dataset.j18limpa){
      b.dataset.j18limpa='1';
      b.addEventListener('click',function(){setTimeout(function(){
        document.querySelectorAll('textarea').forEach(function(t){if(t.value&&t.closest('form,section,article,div'))t.value='';});
      },800);});
    }
  });
  document.querySelectorAll('[class*=duvida i],[id*=duvida i]').forEach(function(el){
    if(txt(el).length>15)el.classList.add('j18duvida');
  });
  /* pendentes sem enviar: botao que clica no enviar existente da pagina */
  document.querySelectorAll('*').forEach(function(el){
    if(el.children.length===0&&/^pendentes?$/i.test(txt(el))){
      var pai=el.closest('section,article,div'); if(!pai||pai.querySelector('.j18enviar'))return;
      var b=document.createElement('button');b.type='button';b.className='j18enviar';b.textContent='Enviar pendentes';
      b.onclick=function(){var alvo=botoes().find(function(x){return x!==b&&/^(enviar|responder)/i.test(txt(x));}); if(alvo)alvo.click();};
      pai.appendChild(b);
    }
  });
}
function roda(){try{dias();bug();gravar();inbox();replayPopup();cofre();}catch(e){}}
roda(); setInterval(roda,1500);
new MutationObserver(function(){roda();}).observe(document.body,{childList:true,subtree:true});
}catch(e){}})();
<\/script>`;
for(const [path,opcional] of [['public/hbr2-avaliacao.html',false],['public/hbr2-cofre.html',false],['public/hbr2-bifurcacao.html',true]]){
  patch(path,s=>{
    if(s.includes('id="jojos2318"'))return s;
    if(!s.includes('</body>')){log.push('ANCORA </body> '+path);return null;}
    return s.replace('</body>',BLOCO+'\n</body>');
  },opcional);
}
console.log(log.join('\n'));
if(falhou){console.error('FALHOU jojos2318');process.exit(1);}
console.log('OK jojos2318');

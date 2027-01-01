// Patch jojos 01/01/2027 01:02 — Inbox celular: clicar na mensagem ABRE.
// Causa (reproduzida em Chromium): duas camadas brigando. A j44 esconde
// .thor-inbox-item (so mostra .j44aberta) e o motor thor-inbox.js quebra no
// MutationObserver.ajusta com insertBefore em no que nao e mais filho
// (NotFoundError thor-inbox.js:84) -> telefone abre em branco.
// Conserto: guarda no insertBefore (referencia invalida vira appendChild,
// nunca quebra), j44 sai da frente do inbox (celular jCel manda), mensagem
// aberta forcada visivel e, se o motor nao renderizar, card com o texto
// completo da mensagem (nunca branco). SEM Desafio. Idempotente.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const log = []; let falhou = false;
function patch(path, fn, opcional = false) {
  if (!existsSync(path)) { log.push((opcional ? 'PULA ' : 'FALTA ') + path); if (!opcional) falhou = true; return; }
  const antes = readFileSync(path, 'utf8'); const depois = fn(antes);
  if (depois === null) { falhou = true; return; }
  if (depois !== antes) { writeFileSync(path, depois); log.push('PATCH ' + path); }
  else log.push('SEM MUDANCA ' + path);
}
const GUARDA = `/* jojos-inbox-clique: insertBefore nunca quebra (thor-inbox.js:84) */
(function(){try{if(window.__jCliqueGuarda)return;window.__jCliqueGuarda=true;
var orig=Node.prototype.insertBefore;
Node.prototype.insertBefore=function(novo,ref){
  if(ref&&ref.parentNode!==this){
    if(novo.parentNode===this)return novo; /* ja ta aqui: nao move, senao observer loopa */
    return this.appendChild(novo);
  }
  return orig.call(this,novo,ref);
};}catch(e){}})();
`;
const BLOCO = `<script id="jojosInboxClique">
${GUARDA}(function(){try{
if(window.__jCliqueInit)return;window.__jCliqueInit=true;
var css=document.createElement('style');css.textContent=[
/* celular jCel manda no inbox: j44 nao esconde mais a mensagem */
'#j44Conversas,#j44Top,#j44Notch{display:none!important}',
'#thorInboxDialog .j44corpo{display:block!important;overflow:visible!important;padding:0!important}',
'#thorInboxDialog.jcel-aberta #thorInboxList{display:block!important}',
'#thorInboxDialog.jcel-aberta #thorInboxList .thor-inbox-item{display:block!important;visibility:visible!important;opacity:1!important}',
'#thorInboxDialog.jcel-lista #thorInboxList{display:none!important}',
'.jCliqueCard{background:#1d1838;border:1px solid #9b7cff;border-radius:18px;padding:16px;margin:8px 0;color:#f6f3ff;line-height:1.55;font-size:16px}',
'.jCliqueCard b{color:#ffd34d}.jCliqueCard .jCliqueOrig{opacity:.75;font-size:14px;margin-top:10px}'
].join('\\n');document.head.appendChild(css);
function esc(t){return String(t==null?'':t).replace(/[<>&"]/g,function(c){return{'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c];});}
function dialog(){return document.getElementById('thorInboxDialog');}
function itemVisivel(){
 var lista=document.getElementById('thorInboxList');if(!lista)return null;
 var item=lista.querySelector('.thor-inbox-item');
 if(!item||item.textContent.trim().length<10)return null;
 return (item.offsetParent!==null&&getComputedStyle(item).display!=='none')?item:null;
}
function forcaAberta(){
 var d=dialog();if(!d||!d.classList.contains('jcel-aberta'))return;
 var lista=document.getElementById('thorInboxList');if(!lista)return;
 if(lista.style.display!=='block')lista.style.display='block';
 lista.querySelectorAll('.thor-inbox-item').forEach(function(m){
   if(m.style.display!=='block')m.style.display='block';
   if(m.style.visibility!=='visible')m.style.visibility='visible';
   if(m.style.opacity!=='1')m.style.opacity='1';
 });
}
function fallback(idx){
 if(itemVisivel())return;
 fetch('/api/thor-review/inbox',{credentials:'same-origin'})
  .then(function(r){return r.json();})
  .then(function(d){
    if(itemVisivel())return;
    var recs=(d&&d.receipts)||[];var r=recs[idx]||recs[0];if(!r)return;
    var lista=document.getElementById('thorInboxList');if(!lista)return;
    lista.style.display='block';
    lista.innerHTML='<div class="thor-inbox-item" style="display:block"><div class="jCliqueCard">'
      +'<b>'+esc((r.lance&&r.lance.label)||'Mensagem do THOR')+'</b>'
      +'<p>'+esc(r.thorResponde||r.interpretacao||'Mensagem do THOR')+'</p>'
      +(r.comentarioOriginal?'<p class="jCliqueOrig">Teu comentário: '+esc(r.comentarioOriginal)+'</p>':'')
      +'</div></div>';
  }).catch(function(){});
}
document.addEventListener('click',function(e){
 var b=e.target.closest&&e.target.closest('.jCelItem');if(!b)return;
 var idx=Number(b.getAttribute('data-jcel')||0);
 [120,450,1000].forEach(function(ms){setTimeout(function(){forcaAberta();if(ms===1000)fallback(idx);},ms);});
},true);
/* sem interval: j44 reagenda a cada mutacao e vira ping-pong. So no clique
   e quando a classe do dialog muda pra aberta. */
var d0=dialog();
if(d0)new MutationObserver(function(){forcaAberta();}).observe(d0,{attributes:true,attributeFilter:['class']});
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
    s = s.split('<\\/script>').join('</script>');
    if (s.includes('id="jojosInboxClique"')) return s;
    if (!s.includes('thorInboxBtn')) { log.push('SEM INBOX ' + path); return s; }
    if (!s.includes('</body>')) { log.push('ANCORA </body> ' + path); return null; }
    return s.replace('</body>', BLOCO + '\n</body>');
  }, opcional);
}
/* motor: guarda direto no thor-inbox.js, se existir no repo */
for (const path of ['public/thor-inbox.js', 'public/js/thor-inbox.js', 'thor-inbox.js']) {
  patch(path, s => s.includes('jojos-inbox-clique') ? s : GUARDA + s, true);
}
console.log(log.join('\n'));
if (falhou) { console.error('FALHOU jojosInboxClique'); process.exit(1); }
console.log('OK jojosInboxClique');

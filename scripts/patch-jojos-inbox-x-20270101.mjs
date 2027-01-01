// Patch jojos 01/01/2027 01:11 - Inbox celular: X minimizar/fechar VISIVEL no topo.
// Causa: o conserto do clique (jojosInboxClique) esconde #j44Top, que era onde
// morava o X antigo (#j44FecharFone) -> celular ficou sem X pra minimizar.
// Conserto: X novo, fixo, ancorado no canto superior direito do celular,
// fora da area que rola, sempre visivel enquanto o inbox esta aberto.
// Clicar minimiza/fecha; clicar no botao do inbox reabre normal.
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
const BLOCO = `<script id="jojosInboxX">
(function(){try{
if(window.__jXInit)return;window.__jXInit=true;
var css=document.createElement('style');css.textContent=[
'#jXFechar{position:fixed!important;z-index:100060!important;width:42px!important;height:42px!important;min-width:42px!important;border-radius:50%!important;border:2px solid #9b7cff!important;background:#241f3d!important;color:#fff!important;font-size:20px!important;font-weight:900!important;line-height:1!important;cursor:pointer!important;display:none;align-items:center;justify-content:center;padding:0!important;margin:0!important;box-shadow:0 4px 16px rgba(0,0,0,.55)!important;pointer-events:auto!important;visibility:visible!important;opacity:1!important}',
'#jXFechar:hover{background:#3a2f63!important}',
'#jXFechar:active{transform:scale(.94)}',
'#thorInboxModal.jx-minimizado{display:none!important}',
'#jCelStatus,#thorInboxDialog .jCelStatus{padding-right:64px!important;box-sizing:border-box!important}'
].join('\\n');document.head.appendChild(css);
var x=document.createElement('button');
x.type='button';x.id='jXFechar';x.textContent='\\u2715';
x.title='Minimizar o celular do THOR';
x.setAttribute('aria-label','Minimizar/fechar o celular do THOR');
document.body.appendChild(x);
function modal(){return document.getElementById('thorInboxModal');}
function dialog(){return document.getElementById('thorInboxDialog');}
function aberto(){
 var m=modal(),d=dialog();if(!m||!d)return false;
 if(m.classList.contains('jx-minimizado'))return false;
 if(getComputedStyle(m).display==='none')return false;
 var r=d.getBoundingClientRect();
 return r.width>80&&r.height>80;
}
function ancora(){
 if(!aberto()){x.style.display='none';return;}
 var r=dialog().getBoundingClientRect();
 x.style.display='flex';
 x.style.top=Math.max(6,r.top+10)+'px';
 x.style.left=Math.max(6,r.right-52)+'px';
}
function minimiza(){
 var m=modal();if(!m)return;
 var fechar=document.getElementById('thorInboxClose');
 if(fechar)fechar.click();
 /* se o motor nao fechou (ou reabriu), minimiza na marra sem quebrar a reabertura */
 setTimeout(function(){
   if(aberto())m.classList.add('jx-minimizado');
   ancora();
 },60);
 x.style.display='none';
}
x.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();minimiza();},true);
/* reabrir: qualquer clique no botao do inbox limpa o minimizado antes do motor abrir */
document.addEventListener('click',function(e){
 var b=e.target.closest&&e.target.closest('#thorInboxBtn');if(!b)return;
 var m=modal();if(m)m.classList.remove('jx-minimizado');
 setTimeout(ancora,80);setTimeout(ancora,350);
},true);
window.addEventListener('resize',ancora);
document.addEventListener('scroll',ancora,true);
setInterval(ancora,400);
ancora();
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
    if (s.includes('id="jojosInboxX"')) return s;
    if (!s.includes('thorInboxBtn')) { log.push('SEM INBOX ' + path); return s; }
    if (!s.includes('</body>')) { log.push('ANCORA </body> ' + path); return null; }
    return s.replace('</body>', BLOCO + '\n</body>');
  }, opcional);
}
console.log(log.join('\n'));
if (falhou) { console.error('FALHOU jojosInboxX'); process.exit(1); }
console.log('OK jojosInboxX');

// Patch jojos 01/01/2027 01:34 - loguinho inbox refeito: "MENSAGENS DO THOR".
// Pedido dele: texto exatamente MENSAGENS DO THOR, discreto no canto esquerdo,
// sem chamar tanta atencao e sem atrapalhar a area. Badge de nao lidas fica.
// Roda DEPOIS do patch-jojos-header-inbox (cabecalho base + canto esquerdo);
// este bloco vai no fim do arquivo e vence as camadas antigas. Se o header
// ja estiver instalado, este so troca o rotulo. SEM Desafio/latest. Nenhum .py.
// Idempotente.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const log = []; let falhou = false;
function patch(path, fn, opcional = false) {
  if (!existsSync(path)) { log.push((opcional ? 'PULA ' : 'FALTA ') + path); if (!opcional) falhou = true; return; }
  const antes = readFileSync(path, 'utf8'); const depois = fn(antes);
  if (depois === null) { falhou = true; return; }
  if (depois !== antes) { writeFileSync(path, depois); log.push('PATCH ' + path); }
  else log.push('SEM MUDANCA ' + path);
}
const BLOCO = `<script id="jojosInboxMensagensThor">
(function(){try{
if(window.__jMTInit)return;window.__jMTInit=true;
var css=document.createElement('style');css.textContent=[
/* loguinho discreto: canto esquerdo inferior, pequeno, sem pulso/brilho */
'html body #thorInboxBtn{position:fixed!important;left:14px!important;right:auto!important;bottom:14px!important;top:auto!important;z-index:940!important;width:auto!important;max-width:230px!important;min-height:0!important;display:inline-flex!important;align-items:center!important;gap:7px!important;padding:8px 13px!important;border-radius:999px!important;background:#241f3d!important;border:1.5px solid #4a4180!important;color:#d9d3ff!important;font-size:12.5px!important;font-weight:800!important;letter-spacing:.06em!important;line-height:1.1!important;white-space:nowrap!important;box-shadow:0 4px 14px rgba(0,0,0,.45)!important;animation:none!important;opacity:.94!important;visibility:visible!important;pointer-events:auto!important;flex:none!important;margin:0!important;cursor:pointer!important}',
'html body #thorInboxBtn:hover{background:#322a52!important;opacity:1!important}',
'html body #thorInboxBtn.tem-nova{animation:none!important}',
'html body #thorInboxBadge{background:#7c3aed!important;color:#fff!important;border:0!important;font-size:12px!important;font-weight:900!important;padding:2px 8px!important;border-radius:999px!important;min-width:0!important;letter-spacing:0!important}',
'@media(max-width:640px){html body #thorInboxBtn{left:10px!important;bottom:10px!important;font-size:12px!important;padding:8px 12px!important;max-width:calc(100vw - 20px)!important}}'
].join('\\n');document.head.appendChild(css);
function arruma(){
 var b=document.getElementById('thorInboxBtn');
 if(!b)return;
 if(b.parentElement!==document.body)document.body.appendChild(b);
 /* rotulo exatamente MENSAGENS DO THOR (sem a palavra inbox: a camada
    anterior so mexe em texto com "inbox", entao nao desfaz este rotulo) */
 var achou=false;
 for(var i=0;i<b.childNodes.length;i++){var n=b.childNodes[i];
   if(n.nodeType===3){n.textContent='\\uD83D\\uDCAC MENSAGENS DO THOR ';achou=true;}}
 if(!achou){var t=document.createTextNode('\\uD83D\\uDCAC MENSAGENS DO THOR ');
   b.insertBefore(t,b.firstChild);}
 b.setAttribute('aria-label','Mensagens do THOR');
 b.title='Mensagens do THOR';
}
arruma();
document.addEventListener('DOMContentLoaded',arruma);
setInterval(arruma,400);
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
    if (s.includes('id="jojosInboxMensagensThor"')) return s;
    return s.replace(/\s*$/, '') + '\n' + BLOCO + '\n';
  }, opcional);
}
console.log(log.join('\n'));
if (falhou) { console.error('FALHOU jojosInboxMensagensThor'); process.exit(1); }
console.log('OK jojosInboxMensagensThor');

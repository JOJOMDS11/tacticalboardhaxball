// Patch jojos 01/01/2027 01:29 - Inbox discreto canto esquerdo + cabecalho base Cofre.
// Causa: camada antiga jogou #thorInboxBtn pra dentro do cabecalho, virando pilula
// gigante no topo chamando atencao e cobrindo a area. Cabecalho Avaliacao virou
// bloco roxo gigante; base aprovada e a do Cofre (titulo pequeno + botoes grandes).
// Cofre: titulo "Duvidas do cofre" duplicado (brand + botao) some, fica so o botao.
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
const BLOCO = `<script id="jojosHeaderInbox">
(function(){try{
if(window.__jHInit)return;window.__jHInit=true;
var css=document.createElement('style');css.textContent=[
/* --- cabecalho base (ultima imagem do Cofre): fundo escuro, sem bloco roxo --- */
'html body header{background:transparent!important;border:0!important;box-shadow:none!important;padding:16px 0 4px!important}',
'html body header .wrap.top,header .top{background:transparent!important;border:0!important;box-shadow:none!important;display:flex!important;flex-direction:column!important;align-items:flex-start!important;gap:12px!important;width:100%!important;max-width:1180px!important;margin:0 auto!important;padding:0 18px!important;box-sizing:border-box!important}',
'html body header .brand{display:flex!important;align-items:center!important;gap:10px!important}',
'html body header .brand .mark{width:34px!important;height:34px!important;border-radius:9px!important;background:#6d4bd8!important;color:#fff!important;display:flex!important;align-items:center!important;justify-content:center!important;font-weight:900!important;font-size:14px!important;flex:0 0 auto!important}',
'html body header .brand strong{font-size:17px!important;color:#f6f3ff!important}',
'html body header .brand small{display:none!important}',
/* linha de botoes */
'html body header .row,header .actions{display:flex!important;flex-wrap:wrap!important;align-items:center!important;justify-content:flex-start!important;gap:10px!important;width:100%!important}',
/* 3 botoes principais grandes roxos, igual base */
'html body header a.back[href="/avaliacao"],header a.back[href="/bifurcacao"],header a.back[href="/cofre"]{flex:0 1 215px!important;min-height:62px!important;display:flex!important;align-items:center!important;justify-content:center!important;text-align:center!important;padding:12px 16px!important;border-radius:12px!important;background:linear-gradient(135deg,#7c3aed,#6d28d9)!important;border:2px solid #8b5cf6!important;color:#fff!important;font-size:17px!important;font-weight:900!important;line-height:1.15!important;text-decoration:none!important;box-shadow:none!important;box-sizing:border-box!important;margin:0!important}',
'html body header a.back[aria-current="page"]{border-color:#e9d5ff!important;box-shadow:0 0 0 2px #a78bfa55!important}',
/* secundarios pequenos escuros: Modelos / Sair / Voltar */
'html body header a.back[href="/modelos"],header a.back[href="/"],header button.back#logout,header button.back#logoutBtn{flex:0 0 auto!important;min-height:44px!important;display:inline-flex!important;align-items:center!important;padding:9px 16px!important;border-radius:10px!important;background:#17142b!important;border:1.5px solid #37315e!important;color:#e8e4ff!important;font-size:14.5px!important;font-weight:800!important;text-decoration:none!important;cursor:pointer!important;box-sizing:border-box!important;margin:0!important}',
'html body header a.back,html body header button.back{order:1!important;margin:0!important}',
/* quem/foco discretos, sem esticar */
'html body header .pill{order:3!important;flex:0 0 auto!important;background:#17142b!important;border:1px solid #37315e!important;color:#c9c3ea!important;font-size:13px!important;padding:7px 12px!important;border-radius:999px!important;max-width:100%!important}',
'html body header select{order:3!important;flex:0 1 230px!important;max-width:230px!important;min-height:40px!important;background:#17142b!important;color:#e8e4ff!important;border:1.5px solid #37315e!important;border-radius:10px!important;padding:8px 10px!important;font:inherit!important;font-size:14px!important}',
'html body #j18Dias{font-size:13px!important;padding:6px 12px!important}',
/* --- inbox discreto: canto esquerdo inferior, pequeno, sem pulso --- */
'html body #thorInboxBtn{position:fixed!important;left:14px!important;right:auto!important;bottom:14px!important;top:auto!important;z-index:940!important;width:auto!important;max-width:190px!important;min-height:0!important;display:inline-flex!important;align-items:center!important;gap:7px!important;padding:8px 13px!important;border-radius:999px!important;background:#241f3d!important;border:1.5px solid #4a4180!important;color:#d9d3ff!important;font-size:13.5px!important;font-weight:800!important;line-height:1.1!important;box-shadow:0 4px 14px rgba(0,0,0,.45)!important;animation:none!important;opacity:.94!important;visibility:visible!important;pointer-events:auto!important;flex:none!important;margin:0!important}',
'html body #thorInboxBtn:hover{background:#322a52!important;opacity:1!important}',
'html body #thorInboxBtn.tem-nova{animation:none!important}',
'html body #thorInboxBadge{background:#7c3aed!important;color:#fff!important;border:0!important;font-size:12px!important;font-weight:900!important;padding:2px 8px!important;border-radius:999px!important;min-width:0!important}',
'@media(max-width:640px){html body header a.back[href="/avaliacao"],header a.back[href="/bifurcacao"],header a.back[href="/cofre"]{flex:1 1 140px!important;min-height:54px!important;font-size:15px!important}html body #thorInboxBtn{left:10px!important;bottom:10px!important;font-size:13px!important;padding:8px 12px!important}}'
].join('\\n');document.head.appendChild(css);
function arruma(){
 /* Cofre: titulo duplicado some (fica o botao Duvidas do cofre) */
 var brand=document.querySelector('html body header .brand');
 if(brand&&/d[uú]vidas do cofre/i.test(brand.textContent||''))brand.style.setProperty('display','none','important');
 document.querySelectorAll('h1,h2,h3').forEach(function(h){if(/d[uú]vidas do cofre/i.test(h.textContent||''))h.style.setProperty('display','none','important');});
 /* wrapper antigo agrupando os 3 botoes quebra a linha: dissolve */
 document.querySelectorAll('header a.back').forEach(function(a){var p=a.parentElement;
   if(p&&!p.classList.contains('actions')&&!p.classList.contains('row')&&p.tagName!=='HEADER')
     p.style.setProperty('display','contents','important');});
 /* inbox: volta pro body, canto esquerdo, rotulo curto */
 var b=document.getElementById('thorInboxBtn');
 if(b){
   if(b.parentElement!==document.body)document.body.appendChild(b);
   b.style.removeProperty('width');b.style.removeProperty('transform');
   for(var i=0;i<b.childNodes.length;i++){var n=b.childNodes[i];
     if(n.nodeType===3&&/inbox/i.test(n.textContent))n.textContent='\\uD83D\\uDCE5 Inbox ';}
 }
}
arruma();
document.addEventListener('DOMContentLoaded',arruma);
setInterval(arruma,600);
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
    if (s.includes('id="jojosHeaderInbox"')) return s;
    /* Fim do arquivo de proposito: camadas antigas (aud90) vem DEPOIS do </body>
       e puxam o inbox pro cabecalho + position:static. Ultimo bloco vence. */
    return s.replace(/\s*$/, '') + '\n' + BLOCO + '\n';
  }, opcional);
}
console.log(log.join('\n'));
if (falhou) { console.error('FALHOU jojosHeaderInbox'); process.exit(1); }
console.log('OK jojosHeaderInbox');

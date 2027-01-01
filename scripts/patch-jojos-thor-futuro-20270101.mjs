// Patch futuro THOR (jojos 01/01/2027 01:57-01:58):
// 1) Modelos: mapa com CALOR vermelho de verdade + bola onde ele tem dúvida;
//    notas dos jogadores alinhadas (centro/meio, sem CSS antigo brigando).
// 2) Latest (SÓ latest, desafio v13 intacto): abrir THOR funciona, sem
//    Quadro Tático/Como Jogar, campo um pouco menor, menu do ladinho,
//    só Etapa/Movimentos/ticks, sem rolar pra baixo.
// Idempotente: rodar de novo troca a camada, não duplica.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const MARK = 'jojos-thor-futuro-20270101';
function injeta(path, bloco) {
  if (!existsSync(path)) { console.log('AUSENTE (pulei):', path); return false; }
  let s = readFileSync(path, 'utf8');
  const re = new RegExp('<!--' + MARK + '-->[\\s\\S]*?<!--/' + MARK + '-->', 'g');
  s = s.replace(re, '');
  const wrapped = '<!--' + MARK + '-->' + bloco + '<!--/' + MARK + '-->';
  s = s.includes('</body>') ? s.replace('</body>', wrapped + '</body>') : s + wrapped;
  writeFileSync(path, s);
  console.log('OK', path, s.length);
  return true;
}

/* ---------- MODELOS: mapa calor + bola da dúvida + notas alinhadas ---------- */
const modelos = `
<style id="${MARK}-css">
/* notas alinhadas: vence o td:last-child{min-width:340px} e o vertical-align:top antigos */
#jogadoresNotadosList .sheet{table-layout:fixed!important;width:100%!important}
#jogadoresNotadosList .sheet th,#jogadoresNotadosList .sheet td{vertical-align:middle!important;min-width:0!important;padding:7px 8px!important;line-height:1.3!important}
#jogadoresNotadosList .sheet th:nth-child(1),#jogadoresNotadosList .sheet td:nth-child(1){width:20%!important;text-align:left!important}
#jogadoresNotadosList .sheet th:nth-child(2),#jogadoresNotadosList .sheet td:nth-child(2){width:12%!important;text-align:center!important}
#jogadoresNotadosList .sheet th:nth-child(3),#jogadoresNotadosList .sheet td:nth-child(3){width:44%!important;text-align:left!important}
#jogadoresNotadosList .sheet th:nth-child(4),#jogadoresNotadosList .sheet td:nth-child(4){width:12%!important;text-align:center!important;font-variant-numeric:tabular-nums}
#jogadoresNotadosList .sheet th:nth-child(5),#jogadoresNotadosList .sheet td:nth-child(5){width:12%!important;text-align:center!important;font-variant-numeric:tabular-nums}
#jogadoresNotadosList .sheet td.num{font-weight:900;font-size:16px}
/* mapa: calor vermelho + bola da dúvida por cima das zonas */
#mapaBox{position:relative!important}
#mapaCalorHeat0204{position:absolute;inset:0;pointer-events:none;z-index:2;border-radius:inherit}
#mapaBolaDuvida0204{position:absolute;z-index:4;pointer-events:none;transform:translate(-50%,-50%);font-size:30px;line-height:1;filter:drop-shadow(0 2px 4px #000);animation:mapaBolaPulso0204 1.6s ease-in-out infinite}
#mapaBolaDuvida0204 small{display:block;font-size:10px;font-weight:900;color:#fff;background:#c81e1e;border-radius:6px;padding:2px 5px;text-align:center;white-space:nowrap;transform:translateX(-18%)}
@keyframes mapaBolaPulso0204{0%,100%{scale:1}50%{scale:1.18}}
@media (prefers-reduced-motion:reduce){#mapaBolaDuvida0204{animation:none}}
</style>
<script>
(function(){
  var padrao={GK:'1-1',VL:'1-2',PV:'1-3',geral:'1-2'};
  function posAtual(){
    var b=document.querySelector('#mapaTabs button[aria-pressed="true"],#mapaTabs button.ativo,#mapaTabs button.sel');
    return (b&&(b.dataset.pos||b.textContent.trim()))||'geral';
  }
  function pinta(){
    var box=document.getElementById('mapaBox'); if(!box) return;
    var zonas=[].slice.call(box.querySelectorAll('.zona-calor')); if(!zonas.length) return;
    var vals=zonas.map(function(z){return parseInt(z.textContent)||0;});
    var max=Math.max.apply(null,vals.concat([0]));
    var sel=box.querySelector('.zona-calor.sel');
    var quente=zonas[vals.indexOf(max)];
    var foco=(sel&&sel.dataset.zona)||(max>0&&quente&&quente.dataset.zona)||padrao[posAtual()]||'1-2';
    var p=foco.split('-'), l=+p[0]||0, c=+p[1]||0;
    var cx=(c+0.5)*100/6, cy=(l+0.5)*25;
    // calor: com dado real escala pelo máximo; sem posição (0/200) o vermelho
    // marca ONDE está a dúvida (foco), sem inventar contagem nenhuma.
    var blobs=zonas.map(function(z,i){
      var zp=z.dataset.zona.split('-'), zx=(+zp[1]+0.5)*100/6, zy=(+zp[0]+0.5)*25;
      var forca=max>0?vals[i]/max:(z.dataset.zona===foco?1:0.12);
      if(forca<=0) return '';
      var a=(0.25+0.65*forca).toFixed(2), r=Math.round(9+13*forca);
      return 'radial-gradient(circle at '+zx+'% '+zy+'%, rgba(255,30,20,'+a+') 0%, rgba(255,90,0,'+(a*0.55).toFixed(2)+') '+r+'%, transparent '+(r+9)+'%)';
    }).filter(Boolean).join(',');
    var heat=document.getElementById('mapaCalorHeat0204');
    if(!heat){heat=document.createElement('div');heat.id='mapaCalorHeat0204';box.appendChild(heat);}
    if(heat.style.background!==blobs) heat.style.background=blobs;
    var bola=document.getElementById('mapaBolaDuvida0204');
    if(!bola){bola=document.createElement('div');bola.id='mapaBolaDuvida0204';bola.innerHTML='⚽<small>dúvida aqui</small>';box.appendChild(bola);}
    bola.style.left=cx+'%'; bola.style.top=cy+'%';
    bola.title='Bola onde ele tem dúvida: zona '+foco+(max>0?' (calor '+max+')':' (sem posição guardada no cofre ainda)');
  }
  var t=null; function agenda(){clearTimeout(t);t=setTimeout(pinta,60);}
  new MutationObserver(agenda).observe(document.body,{childList:true,subtree:true});
  document.addEventListener('click',function(e){
    if(e.target.closest&&e.target.closest('#mapaBox .zona-calor,#mapaTabs button,#mapaGerar')) agenda();
  },true);
  agenda(); setTimeout(pinta,600); setTimeout(pinta,1600);
})();
</script>`;

/* ---------- LATEST: abrir THOR + menu do lado + sem quadro/como jogar ---------- */
const latest = `
<style id="${MARK}-css">
/* latest do THOR: ele já sabe como funciona — fora Quadro Tático e Como Jogar */
#navTopo1835 a[href="/tactical-board"],#howToPlayButton,#howToPlayDialog{display:none!important}
html,body{overflow-x:hidden!important}
body{max-height:100dvh}
/* campo um pouco menor pra caber menu do ladinho sem rolar pra baixo */
body.lab2000 #layoutLab2000,body #layoutLab2000{grid-template-columns:minmax(0,1fr) 320px!important;align-items:start!important}
#thorLateral2000{max-height:calc(100dvh - 120px)!important;overflow:auto!important}
canvas#c{max-height:calc(100dvh - 190px)!important;width:auto!important;max-width:100%!important}
body.painelThorFechado #thorLateral2000{display:none!important}
body:not(.painelThorFechado) #thorLateral2000{display:block!important}
#thorAbrir0204{position:fixed;top:10px;right:10px;z-index:99999;background:#7c3aed;color:#fff;border:2px solid #c4b5fd;border-radius:12px;padding:12px 18px;font:900 16px system-ui;cursor:pointer;box-shadow:0 6px 20px #000a}
#thorAbrir0204:hover{background:#8b5cf6}
@media(max-width:900px){body #layoutLab2000{grid-template-columns:minmax(0,1fr)!important}#thorLateral2000{max-height:none!important}canvas#c{max-height:52dvh!important}}
</style>
<script>
(function(){
  function lateral(){return document.getElementById('thorLateral2000');}
  function aplica(){
    var fechado=document.body.classList.contains('painelThorFechado');
    var b=document.getElementById('thorAbrir0204');
    if(b){b.textContent=fechado?'🧠 THOR ‹ abrir':'🧠 THOR › fechar';b.setAttribute('aria-expanded',String(!fechado));}
    var lado=lateral(); if(lado) lado.style.display=fechado?'none':'block';
    try{localStorage.setItem('jojoPainelThor2010',fechado?'fechado':'aberto');}catch(e){}
  }
  function garante(){
    // causa do "clico em abrir e não abre": camadas antigas disputavam o
    // onclick do toggle e o estado fechado ficava salvo. Botão próprio,
    // sempre visível, um dono só do clique.
    document.body.classList.add('lab2000');
    if(!document.getElementById('thorAbrir0204')){
      var b=document.createElement('button');
      b.type='button'; b.id='thorAbrir0204';
      b.addEventListener('click',function(){
        document.body.classList.toggle('painelThorFechado'); aplica();
      });
      document.body.appendChild(b);
    }
    aplica();
  }
  // abre já mostrando o negocinho dele (não nasce fechado/escondido)
  document.body.classList.remove('painelThorFechado');
  garante(); setTimeout(garante,400); setTimeout(garante,1200);
})();
</script>`;

let ok = 0;
if (injeta('public/hbr2-modelos.html', modelos)) ok++;
if (injeta('public/hbr2-desafio/latest.html', latest)) ok++;
if (!ok) { console.error('nenhum arquivo alvo achado — rodar da raiz do repo'); process.exit(1); }
console.log('RESUMO-PY-OK patch futuro THOR: mapa calor+bola, notas alinhadas, latest menu lado (v13 intacto)');

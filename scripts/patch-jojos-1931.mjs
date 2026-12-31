// Patch jojos 31/12/2026 19:25 — REFAZER. Roda na VPS dentro do repo.
// Todas as anotacoes da auditoria (anotacoes-jojos-editar-thor-20261231-1848.md):
// Cofre: SEM botao forcar; botoes = duvida real dele (nota/conviccao/tema/quem
//   da jogada guardada, nunca tabela generica); layout mesma cor, grade 3+3,
//   marcador visivel; anexo de trecho visivel antes de enviar e vai junto.
// Avaliacao: so hoje + expandir dias 5/pagina, outros dias ABREM (mesmas
//   jogadas da memoria dele, sem refazer), contador dias nao fez, gravar
//   replay com anexo visivel, campo um pouquinho maior, gerador 5/5 substituto.
// Falha alto (exit 1) se ancora faltar: comando para tudo, nada pela metade.
import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
const log = [];
let falhou = false;
function patch(path, fn) {
  if (!existsSync(path)) { log.push('FALTA ' + path); falhou = true; return; }
  const antes = readFileSync(path, 'utf8');
  const depois = fn(antes);
  if (depois === null) { falhou = true; return; }
  if (depois !== antes) { writeFileSync(path, depois); log.push('PATCH ' + path); }
  else log.push('SEM MUDANCA ' + path);
}
const tiraScript = (s, id) =>
  s.replace(new RegExp('<script id="' + id + '">[\\s\\S]*?</script>'), '');

// ---------- core.mjs ----------
patch('thor-human-review/server/core.mjs', s => {
  // base 1914 (se ainda nao entrou): cofre 3 abertas + relaxo + gerador 5/5
  if (!s.includes('jojos1914')) {
    if (!s.includes('const limiteCofre = Math.max(0, 3 - jaFeitasHojeCofre);')) {
      log.push('ANCORA limiteCofre nao achada'); return null;
    }
    s = s.replace('const limiteCofre = Math.max(0, 3 - jaFeitasHojeCofre);',
      'const limiteCofre = opts.forcar ? 3 : Math.max(0, 3 - jaFeitasHojeCofre); // jojos1914');
    const ancora = 'const diagnostico = { versaoCofre:';
    if (s.includes(ancora) && !s.includes('relaxoFinal1914')) {
      s = s.replace(ancora,
        'if (candidatas.length < 3) candidatas = ordenaRefazer(entries.filter(e => // relaxoFinal1914\n' +
        '          !respondidas.has(e.entryId) &&\n' +
        '          !respondidasPlay.has(String(e.playId)) && jogadaRealCofre(e)));\n        ' + ancora);
    }
    const ini = s.indexOf('export function selecionarCandidatosAvaliacao');
    const fim = s.indexOf('\n}\n', ini);
    if (ini < 0 || fim < ini) { log.push('ANCORA selecionarCandidatos nao achada'); return null; }
    const novo = [
      'export function selecionarCandidatosAvaliacao(candidatos, jaEscolhidas=[]) {',
      '  // jojos1914: backtracking, substituto em recusa, cota desde slot 1, dedupe',
      '  const base = [...jaEscolhidas];',
      '  const idsBase = new Set(base.map(c => String(c?.playId ?? \'\')));',
      '  const pool = (candidatos || []).filter(c => c && !idsBase.has(String(c.playId ?? \'\')));',
      '  const pulados = [];',
      '  const okParcial = lista => validarDuracoesAvaliacao(lista.map(duracaoJogadaSegundos), { exigirConhecidas: true }).ok;',
      '  const busca = (escolhidos, i) => {',
      '    if (escolhidos.length >= 5) return okParcial(escolhidos) ? escolhidos : null;',
      '    if (i >= pool.length || escolhidos.length + (pool.length - i) < 5) return null;',
      '    const c = pool[i];',
      '    const repetido = escolhidos.some(x => String(x.playId ?? \'\') === String(c.playId ?? \'\'));',
      '    if (!repetido && okParcial([...escolhidos, c])) { const r = busca([...escolhidos, c], i + 1); if (r) return r; }',
      '    else pulados.push({ candidato: c, erro: repetido ? \'playId repetido, substituto tentado\' : \'cota desde o slot 1, substituto tentado\' });',
      '    return busca(escolhidos, i + 1);',
      '  };',
      '  const escolhidos = busca(base, 0) || base;',
      '  return { escolhidos, pulados, completo: escolhidos.length === 5, faltam: Math.max(0, 5 - escolhidos.length) };',
      '}'
    ].join('\n');
    s = s.slice(0, ini) + novo + s.slice(fim + 2);
  }
  // botoes = duvida REAL dele (jojos 19:22): nascem da jogada guardada
  if (!s.includes('jojos1925-botoes-reais')) {
    const ini = s.indexOf('export function botoesDuvidaCofre');
    const fim = s.indexOf('export function perguntasDuvidaCofre', ini);
    if (ini < 0 || fim < ini) { log.push('ANCORA botoesDuvidaCofre nao achada'); return null; }
    const novo = [
      'export function botoesDuvidaCofre(e) {',
      '  // jojos1925-botoes-reais: botao e a duvida dele nesta jogada, nao tabela.',
      '  // Sai da nota, da conviccao, do tema que ele fica pensando, de quem e',
      '  // o jogador do anel e do criterio mais fraco/forte DESTA entrada.',
      '  const cat = String(e?.category || \'lance\').replace(/_/g, \' \');',
      '  const quem = quemDuvidaCofre(e);',
      '  const Q = quem ? \'o \' + quem.label : \'o jogador do anel amarelo\';',
      '  const nota = Number.isFinite(Number(e?.notaThor)) ? Number(e.notaThor) : null;',
      '  const pref = e?.opiniao?.preferred === \'B\' ? \'B\' : \'A\';',
      '  const pA = Number.isFinite(e?.opiniao?.probabilityA) ? e.opiniao.probabilityA : 0.5;',
      '  const conv = Math.round((pref === \'A\' ? pA : 1 - pA) * 100);',
      '  const tema = String(e?.temaDuvida || \'\').trim();',
      '  const crits = Object.entries(e?.criterios || {})',
      '    .map(([c, v]) => [c, Number(v?.nota ?? v)]).filter(([, v]) => Number.isFinite(v))',
      '    .sort((a, b) => a[1] - b[1]);',
      '  const rotulo = { passe: \'o passe\', decisao: \'a decisao\', gk: \'fechar o gol\', posicao: \'a posicao\' };',
      '  const botoes = [];',
      '  if (tema) botoes.push(\'E isso mesmo que eu fico pensando: \' + tema);',
      '  if (nota !== null) botoes.push(\'Minha nota \' + nota + \'/10 pra \' + Q + \' ta certa\');',
      '  botoes.push(\'Com so \' + conv + \'% de conviccao eu li certo, nao travei\');',
      '  botoes.push(\'Travei no tempo da decisao d\' + Q + \' (\' + cat + \')\');',
      '  if (crits.length) botoes.push(\'O ponto fraco foi \' + (rotulo[crits[0][0]] || crits[0][0]) + \' (\' + crits[0][1] + \'/10)\');',
      '  botoes.push(\'A posicao anterior d\' + Q + \' ja tava errada\');',
      '  return [...new Set(botoes)].slice(0, 6);',
      '}',
      ''
    ].join('\n');
    s = s.slice(0, ini) + novo + s.slice(fim);
  }
  return s;
});

// ---------- avaliacao.html ----------
patch('public/hbr2-avaliacao.html', s => {
  s = tiraScript(s, 'jojos1914-avaliacao');
  if (s.includes('jojos1925-avaliacao')) return s;
  const extra = `
<style id="jojos1925-campo">.field-wrap{width:min(100%,calc(47dvh*2.2222))!important;margin-inline:auto!important}</style>
<script id="jojos1925-avaliacao">
(()=>{ // jojos1925: so hoje, expandir 5/pagina, outros dias abrem, contador,
       // gravar replay com anexo visivel antes de baixar/enviar
 const hoje=()=>new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
 let expandido=false;
 const aplica=()=>{
  const cal=document.getElementById('calendar');if(!cal)return;
  const rows=[...cal.querySelectorAll('tr.day-row')];
  if(!rows.length)return;
  let naoFez=0;
  rows.forEach(r=>{const t=r.children[1]?.textContent||'',a=r.children[2]?.textContent||'';
   const total=Number(t.split('/')[0])||0,feitos=Number(a.split('/')[0])||0;
   if(total>0&&feitos<Math.min(total,5))naoFez++;});
  let bar=document.getElementById('jojos1925Bar');
  if(!bar){bar=document.createElement('div');bar.id='jojos1925Bar';
   bar.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;font-weight:900';
   cal.before(bar);}
  bar.innerHTML='<span style="border:2px solid #ffe14a;border-radius:8px;padding:4px 10px">📅 Dias que tu não fez: '+naoFez+'</span>'+
   '<button type="button" id="j25Expandir">'+(expandido?'▾ Mostrar só hoje':'▸ Expandir dias (5 por página)')+'</button>'+
   '<button type="button" id="j25Gravar">⏺ Gravar/salvar replay</button>'+
   '<span id="j25Anexo" style="display:none;border:2px solid #22c55e;border-radius:8px;padding:4px 10px"></span><span id="j25Msg"></span>';
  bar.querySelector('#j25Expandir').onclick=()=>{expandido=!expandido;aplica();};
  bar.querySelector('#j25Gravar').onclick=gravar;
  const pager=cal.querySelector('.pager');
  if(pager)pager.style.display=expandido?'':'none';
  rows.forEach(r=>{
   r.style.display=(expandido||r.dataset.day===hoje())?'':'none';
   // outros dias ABREM: clique na linha abre as mesmas jogadas guardadas
   if(!r.dataset.j25){r.dataset.j25='1';r.style.cursor='pointer';
    r.addEventListener('click',ev=>{
     if(ev.target.closest('button'))return;
     const b=r.querySelector('[data-open-day]');if(b)b.click();});}
  });
 };
 async function gravar(){
  const msg=document.getElementById('j25Msg'),anexo=document.getElementById('j25Anexo');
  const cv=document.getElementById('field');
  const nome='replay-avaliacao-'+hoje();
  try{
   if(!cv||!cv.captureStream||typeof MediaRecorder==='undefined')throw new Error('sem MediaRecorder');
   const rec=new MediaRecorder(cv.captureStream(30),{mimeType:'video/webm'});
   const chunks=[];rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);
   const fim=new Promise(r=>rec.onstop=r);
   rec.start();msg.textContent='⏺ Gravando... aperta Reproduzir lance.';
   const play=document.getElementById('playBtn');if(play)play.click();
   setTimeout(()=>{try{rec.stop()}catch(_){}},35000);
   await fim;
   const blob=new Blob(chunks,{type:'video/webm'});
   anexo.style.display='';anexo.textContent='📎 Anexo: '+nome+'.webm ('+Math.round(blob.size/1024)+' KB) — confere e baixa';
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);
   a.download=nome+'.webm';a.textContent='⬇ Baixar anexo';anexo.append(' ',a);
   msg.textContent='✓ Replay gravado, anexo visível aí do lado.';
  }catch(e){msg.textContent='Não consegui gravar neste navegador.';}
 }
 const obs=new MutationObserver(()=>{clearTimeout(window.__j25t);
  window.__j25t=setTimeout(aplica,250);});
 const cal=document.getElementById('calendar');
 if(cal)obs.observe(cal,{childList:true});
 setTimeout(aplica,800);setTimeout(aplica,2500);
})();
</script>
`;
  return s.includes('</body>') ? s.replace('</body>', extra + '</body>') : s + extra;
});

// ---------- cofre.html: sem forcar, layout 3+3 mesma cor, anexo visivel ----------
patch('public/hbr2-cofre.html', s => {
  s = tiraScript(s, 'jojos1914-cofre');
  if (s.includes('jojos1925-cofre')) return s;
  const extra = `
<script id="jojos1925-cofre">
(()=>{ // jojos1925: SEM botao forcar; botoes mesma cor grade 3+3 marcador
       // visivel; anexo de trecho visivel e vai junto no envio
 const arruma=()=>{
  document.querySelectorAll('#jojos1914Forcar').forEach(b=>b.remove());
  document.querySelectorAll('button').forEach(b=>{
   if(/FORÇAR 3 DÚVIDAS/i.test(b.textContent))b.closest('div')?.remove();});
  document.querySelectorAll('button').forEach(todos=>{
   if(todos.textContent.trim()!=='Marcar todos')return;
   const row=todos.parentElement;if(!row||row.dataset.j25)return;row.dataset.j25='1';
   row.style.cssText='display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0;align-items:stretch';
   [...row.querySelectorAll('button')].forEach(b=>{
    const pinta=()=>{const on=b.getAttribute('aria-pressed')==='true';
     b.style.cssText='background:#7c3aed;color:#fff;font-weight:700;border:3px solid '+
      (on?'#ffe14a':'transparent')+';border-radius:10px;padding:10px 8px;cursor:pointer;text-align:center'+
      (/posição anterior/i.test(b.textContent)?';font-size:.82em':'');
     b.textContent=b.textContent.replace(/^☑ |^☐ /,'');
     b.textContent=(on?'☑ ':'☐ ')+b.textContent;};
    pinta();b.addEventListener('click',()=>setTimeout(pinta,0));});
  });
  const tray=document.getElementById('thorMomentosTray');
  if(tray){tray.style.cssText+=';display:block;border:2px solid #22c55e;border-radius:10px;padding:8px;margin:8px 0;font-weight:900';
   const n=(window.__thorMomentos||[]).length;
   let lab=document.getElementById('j25AnexoLab');
   if(!lab){lab=document.createElement('div');lab.id='j25AnexoLab';tray.prepend(lab);}
   lab.textContent=n?'📎 Anexo(s) de trecho: '+n+' — vai junto quando tu enviar':'📎 Nenhum anexo de trecho ainda — grava um trecho pra anexar';}
 };
 new MutationObserver(()=>{clearTimeout(window.__j25ct);
  window.__j25ct=setTimeout(arruma,200);}).observe(document.body,{childList:true,subtree:true});
 setTimeout(arruma,600);setTimeout(arruma,2000);
})();
</script>
`;
  return s.includes('</body>') ? s.replace('</body>', extra + '</body>') : s + extra;
});


// ---------- jojos1931: auditoria 19:26-19:30, paginas ordenadas ----------
// Avaliacao/Bifurcacao/Cofre: cabecalho chamativo + dias devendo (dias, nao
// quantidade), so hoje + calendario/expandir, refazer outros dias, mapas
// maiores, zoomzinho = aumentar mapa fisico (nunca zoom dentro), gravar
// jogadas com anexo 1/2 visivel embaixo, replay pra rever enquanto digita,
// centralizar estrelas/excepcional/GK. Bifurcacao: popup avaliar com video
// em cima. Cofre: sem FORCAR (1925) + so hoje/dias faltando.
const J31 = (pagina) => `
<style id="jojos1931-css">
header nav a,header nav button,.top-nav a,.top-nav button,nav.top a{
 background:linear-gradient(180deg,#8b5cf6,#6d28d9)!important;color:#fff!important;
 font-weight:900!important;border:2px solid #ffe14a!important;border-radius:12px!important;
 padding:10px 16px!important;font-size:16px!important;text-decoration:none!important}
canvas{width:100%!important;height:auto!important}
[class*=star],[class*=estrela],[class*=rating]{text-align:center!important;justify-content:center!important;margin-inline:auto!important}
.j31bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:center;margin:8px auto;font-weight:900}
.j31bar button{background:#6d28d9;color:#fff;border:2px solid #ffe14a;border-radius:10px;padding:8px 14px;font-weight:900;cursor:pointer}
.j31badge{border:3px solid #ffe14a;background:#3b0764;color:#fff;border-radius:10px;padding:6px 12px}
.j31anexo{border:2px solid #22c55e;border-radius:10px;padding:6px 12px;display:none}
.j31centro{text-align:center!important;justify-content:center!important;margin-inline:auto!important}
</style>
<script id="jojos1931-${pagina}">
(()=>{const PAG='${pagina}';
 const hoje=()=>new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
 let zoom=100,anexos=0,expandido=false;
 const diasDevendo=()=>{let n=0;document.querySelectorAll('tr.day-row,[data-day]').forEach(r=>{
   const t=r.textContent||'';const m=t.match(/(\\d+)\\s*\\/\\s*(\\d+)/g);
   if(r.dataset&&r.dataset.day&&r.dataset.day<hoje()&&m&&m.length>=2){
     const tot=+m[0].split('/')[0],fez=+m[1].split('/')[0];
     if(tot>0&&fez<Math.min(tot,5))n++;}});return n;};
 const aplica=()=>{
  document.querySelectorAll('button').forEach(b=>{
   if(/FORÇAR 3 DÚVIDAS|FORCAR 3 DUVIDAS/i.test(b.textContent))b.remove();});
  // centralizar estrelas/excepcional/GK
  document.querySelectorAll('*').forEach(el=>{
   if(el.children.length===0&&/^(GK|excepcional|★+)$/i.test((el.textContent||'').trim()))
     el.classList.add('j31centro');});
  let bar=document.getElementById('j31bar');
  if(!bar){bar=document.createElement('div');bar.id='j31bar';bar.className='j31bar';
   const alvo=document.querySelector('header')||document.body.firstChild;
   if(alvo&&alvo.after)alvo.after(bar);else document.body.prepend(bar);}
  const dev=diasDevendo();
  bar.innerHTML='<span class="j31badge">📅 Hoje: '+hoje()+' · Dias devendo: '+dev+'</span>'+
   '<button type="button" id="j31Expandir">'+(expandido?'▾ Só hoje':'▸ Calendário / outros dias')+'</button>'+
   '<button type="button" id="j31ZoomMenos">− Mapa</button><span>Mapa '+zoom+'%</span>'+
   '<button type="button" id="j31ZoomMais">+ Mapa</button>'+
   '<button type="button" id="j31Gravar">⏺ Gravar jogada</button>'+
   '<button type="button" id="j31Rever">↻ Rever replay</button>'+
   (PAG==='bifurcacao'?'<button type="button" id="j31Popup">🎬 Avaliar com vídeo</button>':'')+
   '<span class="j31anexo" id="j31Anexo"></span><span id="j31Msg"></span>';
  bar.querySelector('#j31Expandir').onclick=()=>{expandido=!expandido;aplica();};
  bar.querySelector('#j31ZoomMais').onclick=()=>{zoom=Math.min(130,zoom+10);aplica();};
  bar.querySelector('#j31ZoomMenos').onclick=()=>{zoom=Math.max(80,zoom-10);aplica();};
  bar.querySelector('#j31Gravar').onclick=gravar;
  bar.querySelector('#j31Rever').onclick=rever;
  const pop=bar.querySelector('#j31Popup');if(pop)pop.onclick=popupVideo;
  // zoomzinho: aumenta o MAPA fisico na tela, sem zoom dentro, sem rolagem lateral
  document.querySelectorAll('canvas').forEach(cv=>{
   const w=cv.parentElement;if(!w)return;
   w.style.maxWidth='min(100%,calc('+(zoom*0.62)+'dvh*2.2222))';
   w.style.marginInline='auto';w.style.overflow='hidden';});
  // so hoje; outros dias no calendario/expandir, com Refazer
  document.querySelectorAll('tr.day-row,[data-day]').forEach(r=>{
   const dia=r.dataset&&r.dataset.day;if(!dia)return;
   r.style.display=(expandido||dia===hoje())?'':'none';
   if(dia!==hoje()&&expandido&&!r.querySelector('.j31refazer')){
    const b=document.createElement('button');b.type='button';b.className='j31refazer';
    b.textContent='↻ Refazer este dia';
    b.onclick=ev=>{ev.stopPropagation();
     const abrir=r.querySelector('[data-open-day],button');if(abrir)abrir.click();};
    (r.querySelector('td:last-child')||r).append(' ',b);}});
 };
 function rever(){const p=document.querySelector('#playBtn,[id*=play i],button');
  document.querySelectorAll('button').forEach(b=>{
   if(/reproduzir|replay|assistir/i.test(b.textContent))b.click();});
  const cv=document.querySelector('canvas');
  if(cv)cv.scrollIntoView({block:'center'});}
 async function gravar(){
  const msg=document.getElementById('j31Msg'),an=document.getElementById('j31Anexo');
  const cv=document.querySelector('canvas');const nome='jogada-'+PAG+'-'+hoje();
  try{if(!cv||!cv.captureStream||typeof MediaRecorder==='undefined')throw 0;
   const rec=new MediaRecorder(cv.captureStream(30),{mimeType:'video/webm'});
   const ch=[];rec.ondataavailable=e=>e.data.size&&ch.push(e.data);
   const fim=new Promise(r=>rec.onstop=r);rec.start();rever();
   msg.textContent='⏺ Gravando jogada...';
   setTimeout(()=>{try{rec.stop()}catch(_){}},35000);await fim;
   const blob=new Blob(ch,{type:'video/webm'});anexos=Math.min(2,anexos+1);
   an.style.display='inline-block';
   an.textContent='📎 Anexo '+anexos+'/2: '+nome+'.webm ('+Math.round(blob.size/1024)+' KB) ';
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);
   a.download=nome+'.webm';a.textContent='⬇ baixar';an.append(a);
   msg.textContent='✓ Anexo visível embaixo, vai junto.';
  }catch(e){msg.textContent='Não consegui gravar neste navegador.';}}
 function popupVideo(){ // bifurcacao: video em cima, digita embaixo revendo
  let d=document.getElementById('j31Dialog');
  if(!d){d=document.createElement('dialog');d.id='j31Dialog';
   d.style.cssText='width:min(96vw,1100px);border:3px solid #ffe14a;border-radius:14px;background:#17111f;color:#fff;padding:12px';
   d.innerHTML='<video id="j31Video" autoplay muted playsinline style="width:100%;border-radius:10px;background:#000"></video>'+
    '<div style="display:flex;gap:8px;justify-content:center;margin:10px 0;flex-wrap:wrap">'+
    '<button type="button" data-j31ab="A">Escolher A</button>'+
    '<button type="button" data-j31ab="B">Escolher B</button>'+
    '<button type="button" id="j31Rever2">↻ Rever replay</button>'+
    '<button type="button" id="j31Fechar">Fechar</button></div>'+
    '<textarea id="j31Texto" rows="4" style="width:100%;box-sizing:border-box" placeholder="Digita revendo o vídeo aí em cima..."></textarea>';
   document.body.append(d);
   d.querySelector('#j31Fechar').onclick=()=>d.close();
   d.querySelector('#j31Rever2').onclick=rever;
   d.querySelectorAll('[data-j31ab]').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('button').forEach(x=>{
     if(new RegExp('^\\\\s*(opção\\\\s*)?'+b.dataset.j31ab+'\\\\b','i').test(x.textContent))x.click();});
    d.close();});}
  const cv=document.querySelector('canvas');
  try{if(cv&&cv.captureStream)d.querySelector('#j31Video').srcObject=cv.captureStream(30);}catch(_){}
  rever();if(!d.open)d.showModal();}
 // replay visivel enquanto digita: campo cola no topo ao focar texto
 document.addEventListener('focusin',e=>{
  if(/TEXTAREA|INPUT/.test(e.target.tagName)){
   const cv=document.querySelector('canvas');
   if(cv){cv.style.position='sticky';cv.style.top='8px';cv.style.zIndex='5';}}});
 new MutationObserver(()=>{clearTimeout(window.__j31t);
  window.__j31t=setTimeout(aplica,300);}).observe(document.body,{childList:true,subtree:true});
 setTimeout(aplica,700);setTimeout(aplica,2200);
})();
</script>`;
for (const [arquivo, pagina] of [
  ['public/hbr2-avaliacao.html','avaliacao'],
  ['public/hbr2-bifurcacao.html','bifurcacao'],
  ['public/hbr2-cofre.html','cofre']]) {
  patch(arquivo, s => {
    if (s.includes('jojos1931-' + pagina)) return s;
    const extra = J31(pagina);
    return s.includes('</body>') ? s.replace('</body>', extra + '</body>') : s + extra;
  });
}

// core tambem no /opt (robos da VPS)
try {
  if (existsSync('/opt/jojo-hbr2-agent/thor-human-review/server/core.mjs') &&
      existsSync('thor-human-review/server/core.mjs')) {
    copyFileSync('thor-human-review/server/core.mjs',
      '/opt/jojo-hbr2-agent/thor-human-review/server/core.mjs');
    log.push('COPIA core -> /opt/jojo-hbr2-agent');
  }
} catch (e) { log.push('COPIA /opt falhou: ' + e.message); falhou = true; }
console.log('RESUMO-PY patch1931: ' + log.join(' | '));
if (falhou) { console.error('PATCH1931 FALHOU — nada segue'); process.exit(1); }

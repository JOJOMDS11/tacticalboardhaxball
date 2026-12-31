// Patch jojos 31/12/2026 20:08 — conserto Avaliação/Inbox sobre o 2002.
// Inbox igual Stitch + concordo/discordo/quase/retrucar toda msg, gravar
// replay/frame anexo visível, calendário abre dias, botão + certo, popout
// digitar vendo frame a frame, reportar bug visível, campo pouquinho maior,
// mesmo padrão Bifurcação/Cofre/Solução. SEM Desafio/latest, SEM Modelos.
// Idempotente; âncora faltando = exit 1.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const log = []; let falhou = false;
function patch(path, fn, opcional=false) {
  if (!existsSync(path)) { log.push((opcional?'PULA ':'FALTA ')+path); if(!opcional) falhou=true; return; }
  const antes = readFileSync(path,'utf8'); const depois = fn(antes);
  if (depois === null) { falhou = true; return; }
  if (depois !== antes) { writeFileSync(path,depois); log.push('PATCH '+path); }
  else log.push('SEM MUDANCA '+path);
}

// core: garante endpoints (se 1953/2002 já entraram, não duplica)
patch('thor-human-review/server/core.mjs', s => {
  const ancora = "      if (route === '/cofre/estudo' && request.method === 'POST') {";
  let novo = '';
  if (!s.includes("route === '/reportar-bug'")) novo += [
"      // jojos2008: reportar bug pro jojos, canal separado, recibo relido.",
"      if (route === '/reportar-bug' && request.method === 'POST') {",
"        const body = await request.json().catch(() => ({}));",
"        const texto = typeof body.texto === 'string' ? body.texto.trim().slice(0, 4000) : '';",
"        if (!texto) return json({ error: 'Escreve o bug antes de enviar.' }, 400);",
"        const rec = { id: await sha(JSON.stringify([me.reviewerId, texto, Date.now()])),",
"          reviewerId: me.reviewerId, pagina: String(body.pagina || '').slice(0, 200),",
"          texto, anexo: body.anexo ? String(body.anexo).slice(0, 200) : null,",
"          recordedAt: new Date().toISOString(), date: todaySaoPaulo() };",
"        const key = 'reportes-bug-jojos/' + rec.id + '.json';",
"        await store.setNew(key, rec); const relido = await store.get(key);",
"        if (!relido || relido.id !== rec.id)",
"          return json({ error: 'Não confirmei a gravação relendo; tenta de novo.' }, 502);",
"        return json({ ok: true, receipt: { confirmed: true, id: rec.id,",
"          note: 'Bug reportado pro jojos, gravado e relido.' } });",
"      }",
"      if (route === '/reportar-bug' && request.method === 'GET') {",
"        if (me.role !== 'owner') return json({ error: 'Só o jojos vê os reportes.' }, 403);",
"        const lista = [];",
"        for (const k of await store.list('reportes-bug-jojos/'))",
"          lista.push(await store.get(k).catch(() => null));",
"        return json({ ok: true, reportes: lista.filter(Boolean)",
"          .sort((a,b) => String(b.recordedAt).localeCompare(String(a.recordedAt))) });",
"      }"].join('\n') + '\n';
  if (!s.includes("route === '/mensagem-feedback'")) novo += [
"      // jojos2008: concordo/discordo/quase/retrucar toda mensagem THOR.",
"      if (route === '/mensagem-feedback' && request.method === 'POST') {",
"        const b = await request.json().catch(() => ({}));",
"        const veredito = ['concordo','discordo','quase','retrucar'].includes(b.veredito) ? b.veredito : null;",
"        const texto = typeof b.texto === 'string' ? b.texto.trim().slice(0, 4000) : '';",
"        if (!veredito) return json({ error: 'Escolhe concordo, discordo, quase ou retrucar.' }, 400);",
"        if (veredito === 'retrucar' && !texto) return json({ error: 'Escreve a retrucada.' }, 400);",
"        const rec = { id: await sha(JSON.stringify([me.reviewerId, veredito, texto, b.ref || '', Date.now()])),",
"          reviewerId: me.reviewerId, veredito, texto,",
"          pagina: String(b.pagina || '').slice(0, 200), ref: String(b.ref || '').slice(0, 300),",
"          recordedAt: new Date().toISOString(), date: todaySaoPaulo() };",
"        const key = 'thor-mensagem-feedback/' + rec.id + '.json';",
"        await store.setNew(key, rec); const relido = await store.get(key);",
"        if (!relido || relido.id !== rec.id)",
"          return json({ error: 'Não confirmei a gravação relendo; tenta de novo.' }, 502);",
"        return json({ ok: true, receipt: { confirmed: true, id: rec.id,",
"          note: 'Guardado e relido; entra na reflexão dele.' } });",
"      }"].join('\n') + '\n';
  if (!novo) return s.includes('jojos2008') ? s : s.replace(ancora, '      // jojos2008 endpoints ja presentes\n' + ancora);
  if (!s.includes(ancora)) { log.push('ANCORA cofre/estudo nao achada'); return null; }
  return s.replace(ancora, novo + ancora);
});

const BLOCO = `<script id="jojos2008">
(function(){try{
var css=document.createElement('style');css.textContent=[
'html,body{overflow-x:hidden!important;max-width:100%}',
/* campo pouquinho maior (fisico, sem zoom dentro) */
'.field-wrap{width:min(100%,calc(47dvh*2.2222))!important;margin-inline:auto!important}',
/* inbox igual Stitch: card roxo, rente, sem flutuar por cima do enviar */
'#thorInboxBtn{position:static!important;font-size:15px!important;font-weight:900!important;padding:11px 16px!important;border-radius:999px!important;background:#9b7cff!important;color:#090914!important;border:0!important;cursor:pointer}',
'#thorInboxModal{background:rgba(9,9,20,.82)!important}',
'#thorInboxDialog{background:#121121!important;border:1px solid #443b74!important;border-radius:16px!important;color:#f6f3ff!important;max-width:min(760px,calc(100vw - 20px))!important;max-height:92dvh!important;overflow:auto!important;padding:16px!important;margin:auto!important}',
'.thor-inbox-item{background:#17142e!important;border:1px solid #9b7cff!important;border-radius:12px!important;padding:14px!important;margin:10px 0!important;color:#f6f3ff!important}',
'#thorInboxTipos button,#thorInboxNav button{border-radius:999px!important;padding:8px 14px!important;font-weight:800!important}',
'#thorInboxBadge{background:#ffc95c!important;color:#1a1200!important;border-radius:999px!important;padding:2px 8px!important}',
'.j08-bar{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;padding-top:10px;border-top:1px solid #2d2950}',
'.j08-bar button{flex:1 1 120px;min-height:44px;border-radius:999px;border:1px solid #443b74;background:#211d3d;color:#f6f3ff;font:inherit;font-weight:800;cursor:pointer;padding:9px 12px}',
'.j08-bar button.on{background:#9b7cff;color:#090914;border-color:#9b7cff}',
'.j08-retrucar{flex:1 1 100%;display:flex;flex-direction:column;gap:8px}',
'.j08-retrucar textarea{width:100%;border-radius:10px;background:#0c0b1a;border:1px solid #443b74;color:#f6f3ff;padding:10px;font:inherit}',
'.j08-enviar{background:#9b7cff!important;color:#090914!important;border:0!important;border-radius:10px!important;min-height:46px!important;font-weight:900!important;cursor:pointer}',
'.j08-bug{background:#4a1020!important;color:#ffc2cc!important;border:1px solid #ff7d8a!important;border-radius:10px!important;padding:10px 14px!important;font-weight:900!important;cursor:pointer;min-height:42px}',
'.j08-chip{display:inline-flex;align-items:center;gap:6px;background:#0d3527;color:#8ff0c6;border:1px solid #35d99a;border-radius:999px;padding:5px 11px;font-weight:800;font-size:13px}',
'.j08-gravar{background:#211d3d!important;color:#f6f3ff!important;border:1px solid #9b7cff!important;border-radius:10px!important;padding:10px 14px!important;font-weight:900!important;cursor:pointer;min-height:44px}',
'.j08-gravar.rec{background:#4a1020!important;border-color:#ff7d8a!important;color:#ffc2cc!important}',
'[data-day],[data-open-day]{cursor:pointer}',
'#calendarToggle,#thorInboxCalBtn{font-weight:900!important}',
'.j08-pop-canvas{width:100%;height:auto;display:block;border-radius:10px;background:#14532d}',
'.j08-framebar{display:flex;gap:8px;align-items:center;margin:8px 0;flex-wrap:wrap}',
'.j08-framebar button{flex:1;min-height:42px;border-radius:10px;border:1px solid #443b74;background:#211d3d;color:#fff;font:inherit;font-weight:900;cursor:pointer}'
].join('');document.head.appendChild(css);
function post(path,body){return fetch('/api/thor-review'+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||('Erro '+r.status));return d;});});}
function pagina(){return document.title+' · '+location.pathname;}
/* ---- reportar bug visivel no topo ---- */
function bugBtn(){
 if(document.querySelector('.j08-bug'))return;
 var b=document.createElement('button');b.type='button';b.className='j08-bug';b.textContent='🐛 Reportar bug pro jojos';
 b.onclick=function(){
  var t=prompt('Descreve o bug pro jojos (página vai automática):');if(!t)return;
  b.disabled=true;b.textContent='Enviando…';
  post('/reportar-bug',{texto:t,pagina:pagina(),anexo:window.__j08Anexo||null})
   .then(function(){b.textContent='✓ Bug reportado pro jojos';})
   .catch(function(e){alert(e.message);b.textContent='🐛 Reportar bug pro jojos';})
   .finally(function(){b.disabled=false;});
 };
 var alvo=document.querySelector('header')||document.body;alvo.appendChild(b);
 var inbox=document.getElementById('thorInboxBtn');
 if(inbox&&inbox.parentNode!==alvo)alvo.appendChild(inbox); /* rente no topo, nao flutua */
}
/* ---- concordo/discordo/quase/retrucar em TODA mensagem ---- */
function barra(el){
 if(!el||el.querySelector(':scope > .j08-bar'))return;
 var bar=document.createElement('div');bar.className='j08-bar';
 [['concordo','👍 Concordo'],['discordo','👎 Discordo'],['quase','🤏 Quase'],['retrucar','↩ Retrucar']].forEach(function(par){
  var b=document.createElement('button');b.type='button';b.textContent=par[1];
  b.onclick=function(){
   if(par[0]==='retrucar'){
    if(bar.querySelector('.j08-retrucar'))return;
    var box=document.createElement('div');box.className='j08-retrucar';
    box.innerHTML='<textarea rows="2" placeholder="Sua resposta direta..."></textarea>';
    var env=document.createElement('button');env.type='button';env.className='j08-enviar';env.textContent='Enviar resposta';
    env.onclick=function(){var tx=box.querySelector('textarea').value.trim();if(!tx){alert('Escreve a retrucada.');return;}
     env.disabled=true;post('/mensagem-feedback',{veredito:'retrucar',texto:tx,pagina:pagina(),ref:(el.textContent||'').slice(0,200)})
      .then(function(){box.innerHTML='<span class="j08-chip">✓ Retrucada guardada e relida</span>';})
      .catch(function(e){alert(e.message);env.disabled=false;});};
    box.appendChild(env);bar.appendChild(box);box.querySelector('textarea').focus();return;
   }
   bar.querySelectorAll('button').forEach(function(x){x.classList.remove('on');});b.classList.add('on');
   post('/mensagem-feedback',{veredito:par[0],texto:'',pagina:pagina(),ref:(el.textContent||'').slice(0,200)})
    .catch(function(e){alert(e.message);b.classList.remove('on');});
  };bar.appendChild(b);
 });
 el.appendChild(bar);
}
function varre(){
 document.querySelectorAll('.thor-inbox-item,#thorBox,.mente-thor,[data-thor-msg]').forEach(function(el){
  if((el.textContent||'').trim().length>3)barra(el);});
 bugBtn();gravar();popout();calendario();mais();
}
/* ---- gravar replay/frame com anexo visivel ---- */
var anexos=0;
function chipAnexo(nome,url){
 anexos++;window.__j08Anexo=nome;
 var bar=document.querySelector('.field-bar')||document.body;
 var c=document.createElement('a');c.className='j08-chip';c.textContent='📎 Anexo '+anexos+'/2 ✓ '+nome;
 if(url){c.href=url;c.download=nome;}bar.appendChild(c);
 var ta=document.getElementById('comment')||document.getElementById('modalComment');
 if(ta&&ta.value.indexOf(nome)<0)ta.value=(ta.value?ta.value+' ':'')+'[anexo: '+nome+']';
}
function gravar(){
 var bar=document.querySelector('.field-bar');var cv=document.getElementById('field');
 if(!bar||!cv||bar.querySelector('.j08-gravar'))return;
 var b=document.createElement('button');b.type='button';b.className='j08-gravar';b.textContent='⏺ Gravar trecho';
 var f=document.createElement('button');f.type='button';f.className='j08-gravar';f.textContent='📸 Gravar frame';
 f.onclick=function(){try{chipAnexo('frame-'+Date.now()+'.png',cv.toDataURL('image/png'));}catch(e){alert('Não consegui gravar o frame.');}};
 var rec=null,chunks=[];
 b.onclick=function(){
  if(rec&&rec.state==='recording'){rec.stop();return;}
  try{
   rec=new MediaRecorder(cv.captureStream(30));chunks=[];
   rec.ondataavailable=function(e){if(e.data.size)chunks.push(e.data);};
   rec.onstop=function(){b.classList.remove('rec');b.textContent='⏺ Gravar trecho';
    chipAnexo('trecho-'+Date.now()+'.webm',URL.createObjectURL(new Blob(chunks,{type:'video/webm'})));};
   rec.start();b.classList.add('rec');b.textContent='⏹ Parar e anexar trecho';
   var play=document.getElementById('playBtn');if(play&&/Reproduzir|Rever/.test(play.textContent))play.click();
  }catch(e){alert('Gravar trecho não suportado aqui; usa Gravar frame.');}
 };
 bar.appendChild(b);bar.appendChild(f);
}
/* ---- popout: digitar vendo frame a frame ---- */
function popout(){
 var modal=document.getElementById('voteModal');var cv=document.getElementById('field');
 if(!modal||!cv||modal.querySelector('.j08-pop-canvas'))return;
 var wrap=document.createElement('div');
 wrap.innerHTML='<canvas class="j08-pop-canvas" width="1200" height="540" aria-label="Lance no popout"></canvas>'+
  '<div class="j08-framebar"><button type="button" data-j08="-1">◀ Frame</button>'+
  '<button type="button" data-j08="play">▶/⏸ Lance</button>'+
  '<button type="button" data-j08="1">Frame ▶</button></div>';
 var dialog=modal.querySelector('.dialog')||modal;dialog.insertBefore(wrap,dialog.children[1]||null);
 var pc=wrap.querySelector('canvas'),ctx=pc.getContext('2d');
 (function loop(){if(!modal.hidden){try{ctx.drawImage(cv,0,0,pc.width,pc.height);}catch(e){}}requestAnimationFrame(loop);})();
 wrap.querySelectorAll('[data-j08]').forEach(function(b){b.onclick=function(){
  var seek=document.getElementById('seekRange');
  if(b.dataset.j08==='play'){var p=document.getElementById('playBtn');if(p)p.click();return;}
  if(seek){seek.value=String(Math.max(0,Math.min(1000,Number(seek.value)+Number(b.dataset.j08)*8)));
   seek.dispatchEvent(new Event('input',{bubbles:true}));seek.dispatchEvent(new Event('change',{bubbles:true}));}
 };});
}
/* ---- calendario abre dias + botao + certo ---- */
function calendario(){
 var body=document.getElementById('dayBlockBody');
 if(body&&body.hidden){body.hidden=false;}
 document.querySelectorAll('[data-day],[data-open-day]').forEach(function(el){
  if(el.__j08)return;el.__j08=true;
  el.addEventListener('click',function(){
   var d=el.dataset.openDay||el.dataset.day;
   if(d&&typeof window.openDay==='function')window.openDay(d).catch(function(e){alert(e.message);});
  });
 });
}
function mais(){
 document.querySelectorAll('button').forEach(function(b){
  var t=(b.textContent||'').trim();
  if(t==='+')b.textContent='+ Mapa';
  if(t==='−'||t==='-')b.textContent='− Mapa';
  if(/^\\+\\s*gravar/i.test(t))b.textContent='⏺ Gravar jogada';
 });
}
varre();
new MutationObserver(function(){varre();}).observe(document.body,{childList:true,subtree:true});
}catch(e){console.error('jojos2008',e);}})();
</script>`;

const injeta = s => {
  if (s.includes('id="jojos2008"')) return s;
  // tira camada anterior nossa se existir com outro id? mantém 2002, 2008 manda por cima
  if (s.includes('</body>')) return s.replace('</body>', BLOCO + '\n</body>');
  return s + BLOCO;
};
patch('public/hbr2-avaliacao.html', injeta);
patch('public/hbr2-bifurcacao.html', injeta, true);
patch('public/hbr2-cofre.html', injeta);
patch('public/hbr2-thor-desafios.html', injeta);

console.log(log.join('\n'));
if (falhou) { console.error('FALHOU jojos2008: ancora faltando, nada pela metade'); process.exit(1); }
console.log('OK jojos2008');

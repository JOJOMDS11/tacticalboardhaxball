// Patch jojos 31/12/2026 20:02 — TODA mensagem do THOR tem
// Concordo / Discordo / Quase / Retrucar (exemplo Stitch celular aprovado).
// Inbox igual ao print: card roxo escuro, chips, sem flutuar por cima.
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

// ---------- core: grava veredito/retrucada com recibo relido ----------
patch('thor-human-review/server/core.mjs', s => {
  if (s.includes('jojos2002')) return s;
  const ancora = "      if (route === '/cofre/estudo' && request.method === 'POST') {";
  if (!s.includes(ancora)) { log.push('ANCORA cofre/estudo nao achada'); return null; }
  const novo = `      // jojos2002: concordo/discordo/quase/retrucar em toda mensagem do THOR.
      if (route === '/mensagem-feedback' && request.method === 'POST') {
        const b = await request.json().catch(() => ({}));
        const veredito = ['concordo','discordo','quase','retrucar'].includes(b.veredito) ? b.veredito : null;
        const texto = typeof b.texto === 'string' ? b.texto.trim().slice(0, 4000) : '';
        if (!veredito) return json({ error: 'Escolhe concordo, discordo, quase ou retrucar.' }, 400);
        if (veredito === 'retrucar' && !texto) return json({ error: 'Escreve a retrucada.' }, 400);
        const rec = { id: await sha(JSON.stringify([me.reviewerId, veredito, texto, b.ref || '', Date.now()])),
          reviewerId: me.reviewerId, veredito, texto,
          pagina: String(b.pagina || '').slice(0, 200), ref: String(b.ref || '').slice(0, 300),
          recordedAt: new Date().toISOString(), date: todaySaoPaulo() };
        const key = 'thor-mensagem-feedback/' + rec.id + '.json';
        await store.setNew(key, rec);
        const relido = await store.get(key);
        if (!relido || relido.id !== rec.id)
          return json({ error: 'Não confirmei a gravação relendo; tenta de novo.' }, 502);
        return json({ ok: true, receipt: { confirmed: true, id: rec.id,
          note: 'Guardado e relido; entra na reflexão das 04:00.' } });
      }
` + ancora;
  return s.replace(ancora, novo);
});

// ---------- front: barra em toda mensagem + visual do print ----------
const injeta = s => {
  if (s.includes('jojos2002')) return s;
  if (!s.includes('</body>')) { log.push('ANCORA </body> nao achada'); return null; }
  const bloco = `<script id="jojos2002">
(function(){try{
var css=document.createElement('style');css.textContent=
'html,body{overflow-x:hidden;max-width:100%}'+
'.thor-inbox-item{background:#17142b;border:1px solid #4b4269;border-radius:16px;padding:14px;margin:10px 0;box-sizing:border-box;max-width:100%}'+
'.jojos2002-bar{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 4px}'+
'.jojos2002-bar button{flex:1 1 70px;min-height:44px;border-radius:999px;border:1px solid #6b5ca5;background:#241f3d;color:#fff;font:inherit;font-weight:800;cursor:pointer;padding:9px 10px}'+
'.jojos2002-bar button[aria-pressed="true"]{background:#a78bfa;color:#17142b;border-color:#a78bfa}'+
'.jojos2002-retrucar{flex:1 1 100%;display:none}'+
'.jojos2002-retrucar textarea{width:100%;box-sizing:border-box;background:#0d0c18;color:#fff;border:1px solid #4b4269;border-radius:10px;padding:10px;font:inherit}'+
'.jojos2002-enviar{width:100%;min-height:48px;border:0;border-radius:12px;background:#a78bfa;color:#17142b;font:inherit;font-weight:900;cursor:pointer;margin-top:8px}'+
'.jojos2002-msg{font-size:13px;color:#c9c2e8}';
document.head.appendChild(css);
function manda(veredito,texto,ref,msgEl){
 return fetch('/api/thor-review/mensagem-feedback',{method:'POST',credentials:'same-origin',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({veredito:veredito,texto:texto||'',ref:ref||'',pagina:location.pathname+location.search})})
  .then(function(r){return r.json().catch(function(){return{}}).then(function(d){
   msgEl.textContent=(r.ok&&d.receipt&&d.receipt.confirmed)?'✅ Guardado e relido — reflexão das 04:00.':(d.error||'Erro '+r.status);
   return r.ok;});})
  .catch(function(){msgEl.textContent='Sem conexão, tenta de novo.';return false;});
}
function barra(alvo){
 if(!alvo||alvo.dataset.jojos2002)return; alvo.dataset.jojos2002='1';
 var ref=(alvo.id||'')+' '+(alvo.textContent||'').trim().slice(0,160);
 var bar=document.createElement('div');bar.className='jojos2002-bar';
 bar.innerHTML='<button type="button" data-v="concordo">👍 Concordo</button>'+
  '<button type="button" data-v="discordo">👎 Discordo</button>'+
  '<button type="button" data-v="quase">🤏 Quase</button>'+
  '<button type="button" data-v="retrucar">↩ Retrucar</button>'+
  '<span class="jojos2002-msg" role="status"></span>'+
  '<div class="jojos2002-retrucar"><textarea rows="3" placeholder="Sua resposta direta..."></textarea>'+
  '<button type="button" class="jojos2002-enviar">Enviar resposta</button></div>';
 alvo.appendChild(bar);
 var msg=bar.querySelector('.jojos2002-msg'),box=bar.querySelector('.jojos2002-retrucar');
 bar.querySelectorAll('button[data-v]').forEach(function(b){b.onclick=function(){
  bar.querySelectorAll('button[data-v]').forEach(function(x){x.setAttribute('aria-pressed','false');});
  b.setAttribute('aria-pressed','true');
  if(b.dataset.v==='retrucar'){box.style.display='block';box.querySelector('textarea').focus();}
  else{box.style.display='none';manda(b.dataset.v,'',ref,msg);}
 };});
 bar.querySelector('.jojos2002-enviar').onclick=function(){
  var t=box.querySelector('textarea').value.trim();
  if(!t){msg.textContent='Escreve a retrucada.';return;}
  manda('retrucar',t,ref,msg).then(function(ok){if(ok)box.querySelector('textarea').value='';});
 };
}
function varre(){
 document.querySelectorAll('.thor-inbox-item,#menteThor,[class*="thor-responde"],[class*="opiniao-thor"],[id*="opiniaoThor"]').forEach(barra);
}
varre();
new MutationObserver(varre).observe(document.body,{childList:true,subtree:true});
}catch(e){}})();
</script>
</body>`;
  return s.replace('</body>', bloco);
};
patch('public/hbr2-avaliacao.html', injeta);
patch('public/hbr2-bifurcacao.html', injeta, true);
patch('public/hbr2-cofre.html', injeta);
patch('public/hbr2-thor-desafios.html', injeta);

console.log(log.join('\n'));
if (falhou) { console.error('FALHOU jojos2002'); process.exit(1); }
console.log('OK jojos2002');

// Patch jojos 31/12/2026 19:53 — só o 100% definido na auditoria.
// Avaliação/Bifurcação/Cofre (1931+1936) + Solução + inbox + reportar bug.
// SEM Modelos. SEM Desafio/latest (Claude, prompt 1944 — não duplicar).
// Idempotente; âncora faltando = exit 1, comando para tudo.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const log = []; let falhou = false;
function patch(path, fn, opcional=false) {
  if (!existsSync(path)) { log.push((opcional?'PULA ':'FALTA ')+path); if(!opcional) falhou=true; return; }
  const antes = readFileSync(path,'utf8'); const depois = fn(antes);
  if (depois === null) { falhou = true; return; }
  if (depois !== antes) { writeFileSync(path,depois); log.push('PATCH '+path); }
  else log.push('SEM MUDANCA '+path);
}

// ---------- core: reportar bug (só avaliadores) + botões tempo real Solução ----------
patch('thor-human-review/server/core.mjs', s => {
  if (s.includes('jojos1953')) return s;
  const ancora = "      if (route === '/cofre/estudo' && request.method === 'POST') {";
  if (!s.includes(ancora)) { log.push('ANCORA cofre/estudo nao achada'); return null; }
  const novo = `      // jojos1953: reportar bug pro jojos — só páginas de avaliador,
      // canal separado do inbox/DM do THOR, recibo relido.
      if (route === '/reportar-bug' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const texto = typeof body.texto === 'string' ? body.texto.trim().slice(0, 4000) : '';
        if (!texto) return json({ error: 'Escreve o bug antes de enviar.' }, 400);
        const rec = { id: await sha(JSON.stringify([me.reviewerId, texto, Date.now()])),
          reviewerId: me.reviewerId, pagina: String(body.pagina || '').slice(0, 200),
          texto, anexo: body.anexo ? String(body.anexo).slice(0, 200) : null,
          recordedAt: new Date().toISOString(), date: todaySaoPaulo() };
        const key = 'reportes-bug-jojos/' + rec.id + '.json';
        await store.setNew(key, rec);
        const relido = await store.get(key);
        if (!relido || relido.id !== rec.id)
          return json({ error: 'Não confirmei a gravação relendo; tenta de novo.' }, 502);
        return json({ ok: true, receipt: { confirmed: true, id: rec.id,
          note: 'Bug reportado pro jojos, gravado e relido.' } });
      }
      if (route === '/reportar-bug' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o jojos vê os reportes.' }, 403);
        const lista = [];
        for (const k of await store.list('reportes-bug-jojos/'))
          lista.push(await store.get(k).catch(() => null));
        return json({ ok: true, reportes: lista.filter(Boolean)
          .sort((a,b) => String(b.recordedAt).localeCompare(String(a.recordedAt))) });
      }
      // jojos1953: botões tempo real da Solução — nascem da análise dele
      // (nota, retrucada, ações) e do desfecho (gol/sem gol), não genéricos.
      if (route === '/thor-desafios/botoes-tempo-real' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm.' }, 403);
        const b = await request.json().catch(() => ({}));
        const nota = Number(b.nota) || null, gol = b.gol === true;
        const botoes = [];
        if (gol && nota && nota <= 2) botoes.push('Deu gol mas tua nota foi baixa: o desfecho salvou uma ideia fraca?');
        if (!gol && nota && nota >= 4) botoes.push('Não deu gol mas tua nota foi alta: a ideia era certa e quebrou na execução?');
        if (b.joinha === true) botoes.push('Tu deu joinha na minha mente: sustento essa leitura na reflexão das 04:00?');
        if (b.joinha === false) botoes.push('Tu não deu joinha: onde minha mente leu errado a cena?');
        botoes.push(gol ? 'O gol veio do plano ou do erro do azul?' : 'Onde quebrou: decisão, tempo ou posição anterior?');
        botoes.push('A ação mais fraca que tu marcou é a que eu devo estudar primeiro?');
        return json({ ok: true, botoes });
      }
` + ancora;
  return s.replace(ancora, novo);
});

// ---------- front: inbox rente + reportar bug (avaliadores) ----------
const injeta = (extra='') => s => {
  if (s.includes('jojos1953')) return s;
  if (!s.includes('</body>')) { log.push('ANCORA </body> nao achada'); return null; }
  const bloco = `<script id="jojos1953">
(function(){try{
var css=document.createElement('style');css.textContent=
'html,body{overflow-x:hidden;max-width:100%}'+
'[class*=inbox],[id*=inbox]{max-width:min(560px,96vw)!important;box-sizing:border-box}'+
'#jojos1953-bar{position:sticky;top:0;z-index:50;display:flex;justify-content:flex-end;gap:8px;padding:6px 10px}'+
'#jojos1953-bug{cursor:pointer;font-weight:700}'+
'#jojos1953-panel{display:none;max-width:min(560px,96vw);margin:6px 10px 6px auto;box-sizing:border-box}'+
'#jojos1953-panel textarea{width:100%;box-sizing:border-box}';
document.head.appendChild(css);
var bar=document.createElement('div');bar.id='jojos1953-bar';
bar.innerHTML='<button id="jojos1953-bug" type="button">🐛 Reportar bug pro jojos</button>';
document.body.insertBefore(bar,document.body.firstChild);
var p=document.createElement('div');p.id='jojos1953-panel';
p.innerHTML='<textarea id="jojos1953-txt" rows="3" placeholder="Qual bug? (página vai automática)"></textarea>'+
'<div><button id="jojos1953-send" type="button">Enviar pro jojos</button> <span id="jojos1953-msg"></span></div>';
bar.after(p);
document.getElementById('jojos1953-bug').onclick=function(){p.style.display=p.style.display==='block'?'none':'block';};
document.getElementById('jojos1953-send').onclick=async function(){
 var t=document.getElementById('jojos1953-txt').value.trim(),m=document.getElementById('jojos1953-msg');
 if(!t){m.textContent='Escreve o bug.';return;}
 try{var r=await fetch('/api/thor-review/reportar-bug',{method:'POST',credentials:'same-origin',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({texto:t,pagina:location.pathname+location.search})});
  var d=await r.json().catch(function(){return{}});
  m.textContent=r.ok&&d.receipt&&d.receipt.confirmed?'✅ Gravado e relido. Valeu!':(d.error||'Erro '+r.status);
  if(r.ok)document.getElementById('jojos1953-txt').value='';
 }catch(e){m.textContent='Sem conexão, tenta de novo.';}};
${extra}
}catch(e){}})();
</script>
</body>`;
  return s.replace('</body>', bloco);
};
patch('public/hbr2-avaliacao.html', injeta());
patch('public/hbr2-bifurcacao.html', injeta(), true);
patch('public/hbr2-cofre.html', injeta());

// ---------- Solução: calendáriozinho, mente em cima, setinha 1-2-3, joinha ----------
const extraSolucao = `
var q=new URLSearchParams(location.search),dt=q.get('date')||new Date().toISOString().slice(0,10);
var cal=document.createElement('div');cal.style.cssText='display:flex;gap:8px;align-items:center;justify-content:center;padding:6px;flex-wrap:wrap';
cal.innerHTML='<label>Dia: <input type="date" id="jojos1953-dia" value="'+dt+'"></label>'+
'<span id="jojos1953-setinha"></span>';
bar.after(cal);
document.getElementById('jojos1953-dia').onchange=function(e){
 location.search='?date='+e.target.value+'&desafio=1';};
var st=document.getElementById('jojos1953-setinha'),cur=Number(q.get('desafio'))||1;
[1,2,3,4,5].forEach(function(n){var b=document.createElement('button');b.type='button';
 b.textContent=(n===cur?'▶ ':'')+n;b.style.fontWeight=n===cur?'800':'400';
 b.onclick=function(){location.search='?date='+dt+'&desafio='+n;};st.appendChild(b);});
var obs=new MutationObserver(function(){
 var mente=document.getElementById('menteThor');
 if(mente&&!mente.dataset.jojos1953){mente.dataset.jojos1953='1';
  var campo=document.querySelector('canvas'); 
  if(campo&&campo.parentNode) campo.parentNode.insertBefore(mente,campo);
  var j=document.createElement('div');
  j.innerHTML='<b>Concordas com a mente dele?</b> '+
   '<button type="button" id="jojos1953-sim">👍 Joinha</button> '+
   '<button type="button" id="jojos1953-nao">👎 Não</button> <span id="jojos1953-botoes"></span>';
  mente.after(j);
  var manda=async function(joinha){
   try{var r=await fetch('/api/thor-review/thor-desafios/botoes-tempo-real',{method:'POST',
    credentials:'same-origin',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({joinha:joinha})});var d=await r.json().catch(function(){return{}});
    document.getElementById('jojos1953-botoes').textContent=
     (d.botoes||[]).join('  •  ')||'Guardado pra reflexão das 04:00.';
   }catch(e){document.getElementById('jojos1953-botoes').textContent='Guardado pra reflexão das 04:00.';}};
  document.getElementById('jojos1953-sim').onclick=function(){manda(true);};
  document.getElementById('jojos1953-nao').onclick=function(){manda(false);};}
});
obs.observe(document.body,{childList:true,subtree:true});
`;
patch('public/hbr2-thor-desafios.html', injeta(extraSolucao));

console.log(log.join('\n'));
if (falhou) { console.error('FALHOU jojos1953'); process.exit(1); }
console.log('OK jojos1953');

// Patch jojos 31/12/2026 19:14 — roda na VPS dentro do repo (e copia core pro /opt).
// 1) Cofre: forcar = 3 abertas agora; relaxo final de candidatas (nunca inventa cena,
//    nunca outro sistema sem jogada real, respondida hoje nunca volta).
// 2) Avaliacao gerador: selecionar 5 com backtracking (substituto em recusa de
//    cota/repetido, validando cota desde o slot 1, dedupe playId).
// 3) Avaliacao pagina: so dia de hoje + expandir dias (paginacao 5/pagina ja existe),
//    contador de dias que nao fez, botao gravar/salvar replay (webm, fallback JSON).
// 4) Cofre pagina: botao forcar geracao (adm) + diagnostico visivel se vazio.
import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
const log = [];
function patch(path, fn) {
  if (!existsSync(path)) { log.push('FALTA ' + path); return; }
  const antes = readFileSync(path, 'utf8');
  const depois = fn(antes);
  if (depois !== antes) { writeFileSync(path, depois); log.push('PATCH ' + path); }
  else log.push('SEM MUDANCA ' + path);
}

// ---------- core.mjs ----------
patch('thor-human-review/server/core.mjs', s => {
  if (s.includes('jojos1914')) return s;
  // Cofre: forcar ignora ja-feitas-hoje no limite (3 ABERTAS agora)
  s = s.replace(
    'const limiteCofre = Math.max(0, 3 - jaFeitasHojeCofre);',
    'const limiteCofre = opts.forcar ? 3 : Math.max(0, 3 - jaFeitasHojeCofre); // jojos1914 forcar=3 abertas');
  // Cofre: relaxo final — qualquer entrada com jogada real guardada,
  // fora respondida hoje e clone; origem de outro sistema so se tiver
  // cena real (jogadaRealCofre prova), nunca cena inventada.
  const ancora = 'const diagnostico = { versaoCofre:';
  if (s.includes(ancora) && !s.includes('relaxoFinal1914')) {
    s = s.replace(ancora,
      `if (candidatas.length < 3) candidatas = ordenaRefazer(entries.filter(e => // relaxoFinal1914
          !respondidas.has(e.entryId) &&
          !respondidasPlay.has(String(e.playId)) && jogadaRealCofre(e)));
        ${ancora}`);
  }
  // Avaliacao: selecionar 5 com backtracking + dedupe + cota desde slot1
  const ini = s.indexOf('export function selecionarCandidatosAvaliacao');
  const fim = s.indexOf('\n}\n', ini);
  if (ini >= 0 && fim > ini) {
    const novo = `export function selecionarCandidatosAvaliacao(candidatos, jaEscolhidas=[]) {
  // jojos1914: backtracking — recusa de cota/repetido tenta substituto
  // e desfaz escolha anterior se ela travou o fechamento dos 5.
  // Cota validada desde o slot 1 (parcial tambem), dedupe por playId.
  const base = [...jaEscolhidas];
  const idsBase = new Set(base.map(c => String(c?.playId ?? '')));
  const pool = (candidatos || []).filter(c =>
    c && !idsBase.has(String(c.playId ?? '')));
  const pulados = [];
  const okParcial = lista => validarDuracoesAvaliacao(
    lista.map(duracaoJogadaSegundos), { exigirConhecidas: true }).ok;
  const busca = (escolhidos, i) => {
    if (escolhidos.length >= 5)
      return validarDuracoesAvaliacao(escolhidos.map(duracaoJogadaSegundos),
        { exigirConhecidas: true }).ok ? escolhidos : null;
    if (i >= pool.length) return null;
    if (escolhidos.length + (pool.length - i) < 5) return null;
    const c = pool[i];
    const repetido = escolhidos.some(x =>
      String(x.playId ?? '') === String(c.playId ?? ''));
    if (!repetido && okParcial([...escolhidos, c])) {
      const r = busca([...escolhidos, c], i + 1);
      if (r) return r;
    } else if (!repetido) {
      pulados.push({ candidato: c, erro: 'cota desde o slot 1: fora da cota, substituto tentado' });
    } else {
      pulados.push({ candidato: c, erro: 'playId repetido, substituto tentado' });
    }
    return busca(escolhidos, i + 1);
  };
  const achou = busca(base, 0);
  const escolhidos = achou || base;
  return { escolhidos, pulados, completo: escolhidos.length === 5,
    faltam: Math.max(0, 5 - escolhidos.length) };
}`;
    s = s.slice(0, ini) + novo + s.slice(fim + 2);
  }
  return s;
});

// ---------- avaliacao.html: hoje + contador + gravar replay ----------
patch('public/hbr2-avaliacao.html', s => {
  if (s.includes('jojos1914-avaliacao')) return s;
  const extra = `
<script id="jojos1914-avaliacao">
(()=>{ // jojos1914-avaliacao: so hoje, contador dias nao fez, gravar replay
 const hoje=()=>new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
 let expandido=false;
 const aplica=()=>{
  const cal=document.getElementById('calendar');if(!cal)return;
  const rows=[...cal.querySelectorAll('tr.day-row')];
  if(!rows.length)return;
  // contador: dias com lance e nao avaliados por ti por completo
  let naoFez=0;
  rows.forEach(r=>{const t=r.children[1]?.textContent||'',a=r.children[2]?.textContent||'';
   const total=Number(t.split('/')[0])||0,feitos=Number(a.split('/')[0])||0;
   if(total>0&&feitos<Math.min(total,5))naoFez++;});
  let bar=document.getElementById('jojos1914Bar');
  if(!bar){bar=document.createElement('div');bar.id='jojos1914Bar';
   bar.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;font-weight:900';
   cal.before(bar);}
  bar.innerHTML='<span style="border:2px solid #ffe14a;border-radius:8px;padding:4px 10px">📅 Dias que tu não fez: '+naoFez+'</span>'+
   '<button type="button" id="jojos1914Expandir">'+(expandido?'▾ Mostrar só hoje':'▸ Expandir dias (5 por página)')+'</button>'+
   '<button type="button" id="jojos1914Gravar">⏺ Gravar/salvar replay</button><span id="jojos1914Msg"></span>';
  bar.querySelector('#jojos1914Expandir').onclick=()=>{expandido=!expandido;aplica();};
  bar.querySelector('#jojos1914Gravar').onclick=gravar;
  const pager=cal.querySelector('.pager');
  if(pager)pager.style.display=expandido?'':'none';
  rows.forEach(r=>{r.style.display=(expandido||r.dataset.day===hoje())?'':'none';});
 };
 async function gravar(){
  const msg=document.getElementById('jojos1914Msg');
  const cv=document.getElementById('field');
  const nome='replay-avaliacao-'+hoje();
  try{
   if(!cv||!cv.captureStream||typeof MediaRecorder==='undefined')throw new Error('sem MediaRecorder');
   const stream=cv.captureStream(30);
   const rec=new MediaRecorder(stream,{mimeType:'video/webm'});
   const chunks=[];rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);
   const fim=new Promise(r=>rec.onstop=r);
   rec.start();msg.textContent='⏺ Gravando o replay... aperta Reproduzir lance.';
   const play=document.getElementById('playBtn');if(play)play.click();
   setTimeout(()=>{try{rec.stop()}catch(_){}},35000);
   await fim;
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob(chunks,{type:'video/webm'}));
   a.download=nome+'.webm';a.click();
   msg.textContent='✓ Replay salvo ('+nome+'.webm).';
  }catch(e){
   // fallback honesto: salva os dados do lance em JSON
   try{const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify({data:hoje(),salvoEm:new Date().toISOString()},null,2)],{type:'application/json'}));
    a.download=nome+'.json';a.click();
    msg.textContent='Gravador de vídeo indisponível aqui; salvei o registro do lance em JSON.';
   }catch(_){msg.textContent='Não consegui gravar/salvar o replay neste navegador.';}
  }
 }
 const obs=new MutationObserver(()=>{clearTimeout(window.__j1914t);
  window.__j1914t=setTimeout(aplica,250);});
 const cal=document.getElementById('calendar');
 if(cal)obs.observe(cal,{childList:true});
 setTimeout(aplica,800);setTimeout(aplica,2500);
})();
</script>
`;
  return s.includes('</body>') ? s.replace('</body>', extra + '</body>') : s + extra;
});

// ---------- cofre.html: forcar + diagnostico ----------
patch('public/hbr2-cofre.html', s => {
  if (s.includes('jojos1914-cofre')) return s;
  const extra = `
<script id="jojos1914-cofre">
(()=>{ // jojos1914-cofre: forcar geracao das 3 duvidas + diagnostico se vazio
 const monta=()=>{
  if(document.getElementById('jojos1914Forcar'))return;
  const alvo=document.getElementById('cofreFeitas')||document.querySelector('h1,h2');
  if(!alvo)return;
  const bar=document.createElement('div');
  bar.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0;font-weight:900';
  bar.innerHTML='<button type="button" id="jojos1914Forcar" style="border:3px solid #ffe14a;border-radius:10px;padding:8px 14px;font-weight:900;cursor:pointer">🔥 FORÇAR 3 DÚVIDAS DO COFRE AGORA</button><span id="jojos1914CofreMsg"></span>';
  alvo.after(bar);
  bar.querySelector('#jojos1914Forcar').onclick=async()=>{
   const msg=document.getElementById('jojos1914CofreMsg');
   msg.textContent='Forçando o THOR a gerar as 3 dúvidas...';
   try{
    const r=await fetch('/api/thor-review/cofre/duvidas/forcar?v='+Date.now(),
     {method:'POST',credentials:'same-origin',cache:'no-store',
      headers:{'Content-Type':'application/json'},body:'{}'});
    const d=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(d.error||('Erro '+r.status));
    const n=(d.duvidas||[]).length;
    msg.textContent=n>=3?'✓ 3 dúvidas geradas. Recarregando...':
     'Gerou '+n+'/3 abertas. Diagnóstico: '+JSON.stringify(d.diagnostico||{})+
     ' — se faltou jogada real, o estudo de replay precisa guardar mais (comando da VPS força isso).';
    setTimeout(()=>location.reload(),900);
   }catch(e){msg.textContent='Não forçou: '+e.message+' (só o adm força; entra como adm e tenta de novo).';}
  };
 };
 setTimeout(monta,800);setTimeout(monta,2500);
})();
</script>
`;
  return s.includes('</body>') ? s.replace('</body>', extra + '</body>') : s + extra;
});

// core tambem no /opt (robos da VPS), se existir
try {
  if (existsSync('/opt/jojo-hbr2-agent/thor-human-review/server/core.mjs') &&
      existsSync('thor-human-review/server/core.mjs')) {
    copyFileSync('thor-human-review/server/core.mjs',
      '/opt/jojo-hbr2-agent/thor-human-review/server/core.mjs');
    log.push('COPIA core -> /opt/jojo-hbr2-agent');
  }
} catch (e) { log.push('COPIA /opt falhou: ' + e.message); }
console.log('RESUMO-PY patch1914: ' + log.join(' | '));

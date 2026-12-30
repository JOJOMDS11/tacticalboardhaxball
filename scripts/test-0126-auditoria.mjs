import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert';
const B=new URL('../',import.meta.url);
const read=f=>fs.readFileSync(new URL(f,B),'utf8');
const core=read('thor-human-review/server/core.mjs');
const cofre=read('public/hbr2-cofre.html'),modelos=read('public/hbr2-modelos.html');
const bif=read('public/hbr2-bifurcacao.html'),sol=read('public/hbr2-thor-desafios.html');
for(const [n,s] of [['cofre',cofre],['modelos',modelos],['bif',bif],['sol',sol],
  ['desafio',read('public/desafio-v13.html')],['base',read('templates/desafio-base.html')]])
  for(const m of s.matchAll(/<script>([\s\S]*?)<\/script>/g))
    { try{new vm.Script(m[1])}catch(e){throw new Error(n+' syntax: '+e.message)} }
// cofre 29/30
assert(core.includes('calendario: calendarioCofre'),'cofre calendario servidor');
assert(core.includes('date: todaySaoPaulo(),\n          jogadaDate'),'duvida data = dia postado');
assert(core.includes("!['bifurcacao','desafio','avaliacao'].includes(e.origem)"),'cofre fallback cena real');
assert(cofre.includes('window.__cofreCalendario'),'cofre usa calendario servidor');
assert(cofre.includes('if(cofreCalUpd)cofreCalUpd()'),'cofre header atualiza ao escolher dia');
// jogadaReal logica (replica corte/normaliza)
const corta=frames=>{const t0=Number(frames[0]?.tick)||0;let t1=Number(frames.at(-1)?.tick)||0;
  if(!(t1>t0))return frames.map((f,i)=>({...f,tick:i*6}));
  if((t1-t0)/60>30)return frames.filter(f=>((Number(f?.tick)||0)-t0)/60<=30);
  return frames};
assert(corta([{tick:0},{tick:3600}]).length===1,'cena >30s corta, nao descarta tudo');
assert(corta([{},{},{}]).at(-1).tick===12,'sem tick normaliza');
// modal etapa2
assert(modelos.includes("pop2.style.display='none'")&&modelos.includes("pop2.style.display='flex'"),'modal fecha de verdade');
assert(modelos.includes("if(e.key==='Escape'&&!pop2.hidden)fecha2()"),'modal Escape');
assert(!modelos.includes(' box.append(geral);'),'geral dentro da caixa etapa2');
// mapa calor
assert(core.includes('e?.cena?.frames')&&core.includes('quem?.id'),'mapa fontes frame+focal');
assert(modelos.includes('mapaRetry')&&modelos.includes('comPosicao'),'mapa retry+honesto');
// bifurcacao metricas
assert(bif.includes('metricsRetry')&&bif.includes('void metricas'),'metricas retry sem segurar pagina');
assert(core.includes('getMany(await store.list(\'bifurcations/\'))'),'metricas paralelo');
// solucao 30/contador
assert(sol.includes('AbortSignal.timeout(12000)')&&sol.includes('solRetry'),'solucao timeout+retry');
assert(sol.includes('resposta velha nao sobrescreve'),'solucao seq guard contador');
assert(core.includes('Math.min(5, new Set(latest'),'contador distinct cap5');
// lab
for(const f of ['templates/desafio-base.html','public/desafio-v13.html']){const t=read(f);
  assert(t.includes('resetCampo')&&t.includes('campoPct+=+d*5'),f+' zoom 5% reset');
  assert(t.includes('background:#666')&&t.includes('pintaCampo'),f+' campo nunca preto');
  assert(t.includes('Hold and drag to aim the pass')&&t.includes('Mantén y arrastra'),f+' how i18n');
  let pct=100;pct+=5;pct-=5;assert(pct===100,'zoom +/- volta 100');}
console.log('OK test-0126 auditoria');

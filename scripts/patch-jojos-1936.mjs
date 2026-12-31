// Patch jojos 31/12/2026 19:36 — Cofre dias anteriores (estudo dele).
// gerarDuvidasCofre(data): 3 por dia faltante (ultimos 7 dias), abertas
// PERSISTIDAS por data+avaliador, calendario mostra dia devendo (meta 3,
// mesmo sem feedback), Refazer chama endpoint real. Roda DEPOIS do 1931.
// Idempotente; ancora faltando = exit 1, comando para tudo.
import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
const log = []; let falhou = false;
function patch(path, fn) {
  if (!existsSync(path)) { log.push('FALTA ' + path); falhou = true; return; }
  const antes = readFileSync(path, 'utf8'); const depois = fn(antes);
  if (depois === null) { falhou = true; return; }
  if (depois !== antes) { writeFileSync(path, depois); log.push('PATCH ' + path); }
  else log.push('SEM MUDANCA ' + path);
}
function troca(s, de, para, nome) {
  if (!s.includes(de)) { log.push('ANCORA ' + nome + ' nao achada'); return null; }
  return s.replace(de, para);
}

patch('thor-human-review/server/core.mjs', s => {
  if (s.includes('jojos1936-cofre-dias')) return s;
  // 1) data alvo + cache por data
  s = troca(s,
    "        const cacheKey = me.reviewerId + ':' + todaySaoPaulo();",
    "        const dataAlvoCofre = /^\\d{4}-\\d{2}-\\d{2}$/.test(String(opts.data || '')) &&\n" +
    "          String(opts.data) <= todaySaoPaulo() ? String(opts.data) : todaySaoPaulo(); // jojos1936-cofre-dias\n" +
    "        const cacheKey = me.reviewerId + ':' + dataAlvoCofre;",
    'cacheKey'); if (s === null) return null;
  s = troca(s, "if (!entriesProntas && !opts.forcar && hit",
    "if (!entriesProntas && !opts.forcar && !opts.refazer && hit", 'cache bypass');
  if (s === null) return null;
  // 2) respondidas/feitas sao DA DATA alvo, nao de hoje
  s = troca(s, "        const hojeCofre = todaySaoPaulo();",
    "        const hojeCofre = dataAlvoCofre;", 'hojeCofre'); if (s === null) return null;
  // 3) snapshot persistido fixa as abertas da data; excluir de outros dias
  s = troca(s, "        const diagnostico = { versaoCofre:",
    "        const chaveAbertas1936 = 'thor-cofre-duvidas-abertas/' + meuId + '/' + dataAlvoCofre + '.json';\n" +
    "        const snap1936 = await store.get(chaveAbertas1936).catch(() => null);\n" +
    "        if (Array.isArray(opts.excluirEntryIds) && opts.excluirEntryIds.length) {\n" +
    "          const ex1936 = new Set(opts.excluirEntryIds.map(String));\n" +
    "          candidatas = candidatas.filter(e => !ex1936.has(String(e.entryId)) && !ex1936.has(String(e.playId))); }\n" +
    "        if (!opts.refazer && Array.isArray(snap1936?.duvidas) && snap1936.duvidas.length) {\n" +
    "          // aberta persistida nao troca sozinha; respondida na data sai,\n" +
    "          // e se todas foram respondidas NAO nasce outra no lugar.\n" +
    "          candidatas = snap1936.duvidas.map(d => entries.find(e =>\n" +
    "            String(e.entryId) === String(d.entryId))).filter(e => e &&\n" +
    "            jogadaRealCofre(e) && !respondidas.has(e.entryId) &&\n" +
    "            !respondidasPlay.has(String(e.playId))); }\n" +
    "        const diagnostico = { versaoCofre:", 'snapshot fixas');
  if (s === null) return null;
  // 4) feitas/limite da data (apos 1931 limite tem opts.forcar)
  s = troca(s,
    "        const jaFeitasHojeCofre = new Set(minhasFbs\n          .filter(f => f.date === todaySaoPaulo() &&",
    "        const jaFeitasHojeCofre = new Set(minhasFbs\n          .filter(f => f.date === dataAlvoCofre &&", 'jaFeitas data');
  if (s === null) return null;
  // refazer/forcar de dia passado: limite e o que falta pra meta 3 da data
  s = s.replace("const limiteCofre = opts.forcar ? 3 : Math.max(0, 3 - jaFeitasHojeCofre); // jojos1914",
    "const limiteCofre = Math.max(0, 3 - jaFeitasHojeCofre); // jojos1936 meta da data");
  s = s.replace("const limiteCofre = Math.max(0, 3 - jaFeitasHojeCofre);",
    "const limiteCofre = Math.max(0, 3 - jaFeitasHojeCofre); // jojos1936 meta da data");
  // 5) duvida nasce carimbada na data alvo + persiste abertas
  s = troca(s, "          playId: e.playId, date: todaySaoPaulo(),",
    "          playId: e.playId, date: dataAlvoCofre,", 'duvida date');
  if (s === null) return null;
  s = troca(s, "        const calendarioCofre = (() => {",
    "        // persiste abertas da data (com cena): dia perdido nao some mais\n" +
    "        await store.set(chaveAbertas1936, { date: dataAlvoCofre,\n" +
    "          reviewerId: meuId, duvidas, geradoEm: new Date().toISOString() })\n" +
    "          .catch(() => {});\n" +
    "        const snaps1936 = (await getMany(await store.list(\n" +
    "          'thor-cofre-duvidas-abertas/' + meuId + '/').catch(() => [])))\n" +
    "          .filter(x => x && x.date);\n" +
    "        const calendarioCofre = (() => {", 'persistir abertas');
  if (s === null) return null;
  // 6) calendario: ultimos 7 dias + datas com feedback/snapshot, meta 3,
  //    dia devendo aparece mesmo sem feedback (sem filter total>0)
  const calIni = s.indexOf("        const calendarioCofre = (() => {");
  const calFim = s.indexOf("        const resultadoCofre = {", calIni);
  if (calIni < 0 || calFim < calIni) { log.push('ANCORA calendario nao achada'); return null; }
  const novoCal = [
    "        const calendarioCofre = (() => { // jojos1936 dia devendo",
    "          const porDia = new Map(); const hoje = todaySaoPaulo();",
    "          const garante = d => { if (!porDia.has(d)) porDia.set(d,",
    "            { date: d, feitas: new Set(), abertasSnap: 0 }); return porDia.get(d); };",
    "          for (let i = 6; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5)",
    "            .toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); garante(d); }",
    "          for (const f of minhasFbs) { if (!f.date ||",
    "            !['bom','ruim','duvida'].includes(f.veredito)) continue;",
    "            garante(f.date).feitas.add(f.entryId); }",
    "          for (const sn of snaps1936) garante(sn.date).abertasSnap =",
    "            Array.isArray(sn.duvidas) ? sn.duvidas.length : 0;",
    "          return [...porDia.values()].sort((a,b) => a.date.localeCompare(b.date))",
    "            .map(g => { const respondidos = Math.min(3, g.feitas.size);",
    "              const abertas = g.date === dataAlvoCofre ? duvidas.length",
    "                : Math.max(0, Math.min(g.abertasSnap, 3 - respondidos));",
    "              return { date: g.date, respondidos, total: 3, meta: 3, abertas,",
    "                devendo: respondidos < 3,",
    "                estado: respondidos >= 3 ? 'feito' : 'aberto' }; });",
    "        })();",
    ""
  ].join('\n');
  s = s.slice(0, calIni) + novoCal + s.slice(calFim);
  // 7) resultado fala da data alvo
  s = s.replaceAll("minhasFbs.filter(f=>f.date===todaySaoPaulo()&&",
    "minhasFbs.filter(f=>f.date===dataAlvoCofre&&");
  s = troca(s, "        const resultadoCofre = { ok: true, duvidas, calendario: calendarioCofre,",
    "        const resultadoCofre = { ok: true, date: dataAlvoCofre, duvidas, calendario: calendarioCofre,",
    'resultado date'); if (s === null) return null;
  // 8) wrapper: backfill 6 dias anteriores + hoje, sem repetir jogada entre dias
  s = troca(s, "      if (route === '/pendencias' && request.method === 'GET') {",
    "      const gerarCofreComDiasAnteriores1936 = async (optsWrap = {}) => { // jojos1936\n" +
    "        const dias = []; for (let i = 6; i >= 0; i--) dias.push(\n" +
    "          new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA',\n" +
    "            { timeZone: 'America/Sao_Paulo' }));\n" +
    "        const usados = []; let ultimo = null; const todas = [];\n" +
    "        for (const d of dias) { const r = await gerarDuvidasCofre(null,\n" +
    "            { data: d, excluirEntryIds: usados,\n" +
    "              refazer: !!optsWrap.refazer && d === optsWrap.data });\n" +
    "          for (const dv of r.duvidas || []) { usados.push(dv.entryId, dv.playId); todas.push(dv); }\n" +
    "          ultimo = r; }\n" +
    "        return { ...ultimo, duvidas: todas,\n" +
    "          diasDevendo: (ultimo?.calendario || []).filter(g => g.devendo).length }; };\n" +
    "      if (route === '/pendencias' && request.method === 'GET') {", 'wrapper dias');
  if (s === null) return null;
  // 9) GET lista todos os dias; ?date= um dia; POST refazer endpoint real
  s = troca(s,
    "      if (route === '/cofre/duvidas' && request.method === 'GET') { // todos avaliadores, isolado por pessoa\n        return json(await gerarDuvidasCofre());\n      }",
    "      if (route === '/cofre/duvidas' && request.method === 'GET') { // todos avaliadores, isolado por pessoa\n" +
    "        const qd = url.searchParams.get('date');\n" +
    "        if (/^\\d{4}-\\d{2}-\\d{2}$/.test(String(qd || '')))\n" +
    "          return json(await gerarDuvidasCofre(null, { data: qd }));\n" +
    "        return json(await gerarCofreComDiasAnteriores1936());\n      }\n" +
    "      if (route === '/cofre/duvidas/refazer' && request.method === 'POST') { // jojos1936 refazer real\n" +
    "        const b = await request.json().catch(() => ({}));\n" +
    "        const d = /^\\d{4}-\\d{2}-\\d{2}$/.test(String(b.date || '')) &&\n" +
    "          String(b.date) <= todaySaoPaulo() ? String(b.date) : todaySaoPaulo();\n" +
    "        for (let i = 0; i < 7; i++) globalThis.__thorCofreCache?.delete(me.reviewerId + ':' + new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }));\n" +
    "        const r = await gerarCofreComDiasAnteriores1936({ refazer: true, data: d });\n" +
    "        return json({ ...r, refeito: d,\n" +
    "          duvidasDoDia: (r.duvidas || []).filter(x => x.date === d) });\n      }",
    'rotas cofre dias'); if (s === null) return null;
  // 10) feedback de dia anterior grava NA data da duvida, nao hoje
  s = troca(s, "          reviewerId: me.reviewerId, recordedAt: new Date().toISOString(),\n          date: todaySaoPaulo(), destino: 'reflexao-04h+inbox' };",
    "          reviewerId: me.reviewerId, recordedAt: new Date().toISOString(),\n" +
    "          date: /^\\d{4}-\\d{2}-\\d{2}$/.test(String(b.date || '')) &&\n" +
    "            String(b.date) <= todaySaoPaulo() ? String(b.date) : todaySaoPaulo(),\n" +
    "          destino: 'reflexao-04h+inbox' }; // jojos1936", 'feedback date');
  if (s === null) return null;
  s = s.replace("globalThis.__thorCofreCache?.delete(me.reviewerId + ':' + todaySaoPaulo());\n        const relido",
    "globalThis.__thorCofreCache?.delete(me.reviewerId + ':' + rec.date);\n        const relido");
  return s;
});

// ---------- cofre.html: Refazer chama endpoint; feedback leva a data ----------
patch('public/hbr2-cofre.html', s => {
  if (s.includes('jojos1936-cofre-dias')) return s;
  // padrao so hoje; dia anterior abre pelo calendario (duvidas vem de todos)
  s = troca(s,
    "const duvidasFiltradas=cofreCalSel?cofreDuvidasAll.filter(e=>e.date===cofreCalSel):cofreDuvidasAll;",
    "const duvidasFiltradas=cofreDuvidasAll.filter(e=>e.date===(cofreCalSel||new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'}))); // jojos1936 so hoje",
    'filtro so hoje'); if (s === null) return null;
  const extra = `
<script id="jojos1936-cofre-dias">
(()=>{ // jojos1936: refazer dia anterior = POST real; feedback com a data
 const fetch0=window.fetch.bind(window);
 window.fetch=(u,o={})=>{ const url=String(u);
  if(url.includes('/cofre/duvidas/feedback')&&o.body){ try{
    const b=JSON.parse(o.body);
    const card=document.querySelector('#cofreDuvidasList article');
    const m=(card?.textContent||'').match(/(\\d{4}-\\d{2}-\\d{2})/);
    if(!b.date&&m)b.date=m[1];
    o={...o,body:JSON.stringify(b)}; }catch(_){} }
  return fetch0(u,o); };
 document.addEventListener('click',async ev=>{
  const b=ev.target.closest&&ev.target.closest('.j31refazer');
  if(!b)return; ev.preventDefault(); ev.stopPropagation();
  const row=b.closest('[data-day],tr'); const dia=row?.dataset?.day;
  if(!dia)return; b.disabled=true; b.textContent='↻ Refazendo '+dia+'...';
  try{ const r=await fetch0('/api/thor-review/cofre/duvidas/refazer',
    {method:'POST',credentials:'same-origin',
     headers:{'Content-Type':'application/json'},body:JSON.stringify({date:dia})});
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(d.error||('HTTP '+r.status));
   b.textContent='✓ '+(d.duvidasDoDia||[]).length+' dúvida(s) de '+dia+' — abre no calendário';
   setTimeout(()=>location.reload(),900);
  }catch(e){ b.disabled=false; b.textContent='↻ Refazer este dia (falhou, tenta de novo)'; }
 },true);
})();
</script>
`;
  return s.includes('</body>') ? s.replace('</body>', extra + '</body>') : s + extra;
});

try {
  if (existsSync('/opt/jojo-hbr2-agent/thor-human-review/server/core.mjs') &&
      existsSync('thor-human-review/server/core.mjs')) {
    copyFileSync('thor-human-review/server/core.mjs',
      '/opt/jojo-hbr2-agent/thor-human-review/server/core.mjs');
    log.push('COPIA core -> /opt/jojo-hbr2-agent');
  }
} catch (e) { log.push('COPIA /opt falhou: ' + e.message); falhou = true; }
console.log('RESUMO-PY patch1936: ' + log.join(' | '));
if (falhou) { console.error('PATCH1936 FALHOU — nada segue'); process.exit(1); }

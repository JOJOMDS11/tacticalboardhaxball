import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHandler } from '../thor-human-review/server/core.mjs';
const mem = new Map();
const store = { async get(k){return mem.get(k)??null;},
  async setNew(k,v){if(mem.has(k))return false;mem.set(k,v);return true;},
  async set(k,v){mem.set(k,v);return true;},
  async list(p){return [...mem.keys()].filter(k=>k.startsWith(p)).sort();},
  async delete(k){mem.delete(k);return true;} };
const env = { THOR_REVIEW_PASSWORD_1:'senha-adm-teste-123', THOR_REVIEW_PASSWORD_2:'senha-kun-teste-123',
  THOR_REVIEW_SESSION_SECRET:'segredo-teste-'.repeat(4) };
const handler = createHandler({ store, env });
async function login(slot, password){ const r=await handler(new Request('http://x/api/thor-review/login',
  {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slot,password})}));
  assert.equal(r.status,200,'login '+slot); return (r.headers.get('set-cookie')||'').split(';')[0]; }
const adm = await login('1', env.THOR_REVIEW_PASSWORD_1);
const kun = await login('2', env.THOR_REVIEW_PASSWORD_2);
const html = '<html><body>' + 'lab v5 '.repeat(300) + '</body></html>';
const payload = { date:'2026-12-29', version:5, modelId:'candidata-v5', html, report:'# relatorio',
  summary:{}, items:[{date:'2026-12-27',version:4,modelId:'v4'}] };
let r = await handler(new Request('http://x/api/thor-review/lab/publish',
  {method:'POST',headers:{'Content-Type':'application/json',Cookie:kun},body:JSON.stringify(payload)}));
assert.equal(r.status,403,'kun nao publica lab');
r = await handler(new Request('http://x/api/thor-review/lab/publish',
  {method:'POST',headers:{'Content-Type':'application/json',Cookie:adm},body:JSON.stringify(payload)}));
let out = await r.json(); assert.equal(r.status,200,JSON.stringify(out));
assert.equal(out.url,'/hbr2-desafio/2026-12-29-v5.html'); assert.equal(out.duplicado,false);
r = await handler(new Request('http://x/api/thor-review/lab/publish',
  {method:'POST',headers:{'Content-Type':'application/json',Cookie:adm},body:JSON.stringify(payload)}));
out = await r.json(); assert.equal(out.duplicado,true,'republicar nao duplica');
r = await handler(new Request('http://x/api/thor-review/lab/versions',{headers:{Cookie:adm}}));
out = await r.json(); assert.equal(out.latest.version,5,'latest V5');
assert.deepEqual(out.items.map(i=>i.version),[4,5],'v4 antigo + v5, sem duplicar');
r = await handler(new Request('http://x/api/thor-review/lab/status',{headers:{Cookie:kun}}));
assert.equal(r.status,403,'kun nao ve lab');
assert.equal(mem.get('lab/latest.json').version,5);
// Modelos: calendario compacto hoje/D+V + sem ReferenceError
const modelos = fs.readFileSync(new URL('../public/hbr2-modelos.html', import.meta.url),'utf8');
for (const m of ['cal-compacto-20261229','state.historyDay=hojeIso','hasV=new Set(state.labDates',
  'D = diário, V = versão do laboratório','const humano = coletaData?.humano',
  "typeof renderCalendar!=='function'",'/api/thor-review/lab/versions'])
  assert(modelos.includes(m),'modelos sem marcador: '+m);
assert(!modelos.includes('28/12 com diário clica'),'legenda velha/confusa fora');
// Executa os scripts anexados do calendario no Modelos (sem calDateBtn):
// antes quebrava ReferenceError renderCalendar; agora guarda e sai limpo.
const scripts = [...modelos.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const calScripts = scripts.filter(s=>s.length<9000&&(s.includes('function thorCalPop')||s.includes('const upd=thorCalPop')));
assert(calScripts.length>=2,'scripts calendario achados');
const ctx = vm.createContext({ console, document:{ getElementById:()=>null,
  addEventListener:()=>{}, querySelectorAll:()=>[] }, window:{}, setTimeout, Date });
for (const s of calScripts) vm.runInContext(s, ctx); // sem ReferenceError
const cofre = fs.readFileSync(new URL('../public/hbr2-cofre.html', import.meta.url),'utf8');
assert(cofre.includes("typeof renderCalendar!=='function'"),'cofre guard renderCalendar');
const fn = fs.readFileSync(new URL('../netlify/functions/thor-lab.mjs', import.meta.url),'utf8');
assert(fn.includes("path: '/hbr2-desafio/*'") && fn.includes('lab/html/'),'funcao lab blobs adm');
console.log('RESUMO: lab v5 blobs sem token + dedup + kun 403 + calendario compacto hoje D/V + Modelos sem ReferenceError OK');

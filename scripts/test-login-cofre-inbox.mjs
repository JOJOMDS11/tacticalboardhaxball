import fs from 'node:fs'; import assert from 'node:assert';
import { createHandler } from '../thor-human-review/server/core.mjs';
const dados=new Map();
const store={get:async k=>dados.get(k)??null,list:async p=>[...dados.keys()].filter(k=>k.startsWith(p)).sort(),
 setNew:async(k,v)=>{if(dados.has(k))return false;dados.set(k,v);return true;},delete:async k=>{dados.delete(k);}};
const handler=createHandler({store,env:{THOR_REVIEW_PASSWORD_1:'fixture-owner-123456',THOR_REVIEW_PASSWORD_2:'fixture-guest-123456',THOR_REVIEW_SESSION_SECRET:'fixture-secret-0123456789abcdef0123456789'}});
const req=(path,method='GET',body,cookie)=>new Request('http://local/api/thor-review'+path,{method,headers:{'content-type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});
async function login(slot,pw){const r=await handler(req('/login','POST',{slot,password:pw}));assert.equal(r.status,200,'login '+slot);return r.headers.get('set-cookie').split(';')[0];}
const kun=await login(2,'fixture-guest-123456'), jojos=await login(1,'fixture-owner-123456');
let r=await handler(req('/pendencias','GET',null,kun)); assert.equal(r.status,200,'pendencias kun'); const pend=await r.json(); assert('cofreAbertas' in pend);
r=await handler(req('/cofre/duvidas','GET',null,kun)); assert.equal(r.status,200,'cofre kun nao pode 403');
r=await handler(req('/cofre/duvidas/feedback','POST',{entryId:'fx1',playId:'p1',veredito:'ruim',texto:'segredo do kun'},kun));
assert.equal(r.status,200,'feedback kun'); assert.equal((await r.json()).receipt.confirmed,true);
r=await handler(req('/cofre/duvidas','GET',null,jojos)); const dj=await r.json();
assert(!JSON.stringify(dj.feitasHoje).includes('segredo do kun'),'jojos viu feita do kun no cofre');
r=await handler(req('/cofre/duvidas','GET',null,kun)); const dk=await r.json();
assert(JSON.stringify(dk.feitasHoje).includes('segredo do kun'),'kun nao ve a propria feita');
for(const nome of ['hbr2-avaliacao.html','hbr2-bifurcacao.html','hbr2-cofre.html','hbr2-thor-desafios.html','hbr2-modelos.html']){
 const html=fs.readFileSync(new URL('../public/'+nome,import.meta.url),'utf8');
 assert(html.includes('thorInboxBtn'),nome+' sem inbox'); assert(html.includes('bottom:18px')||html.includes('bottom:12px'),nome+' inbox no cabecalho');
 assert(!html.includes('getJson(CHALLENGE_VERSIONS)'),nome+' versions quebra refresh');}
for(const nome of ['hbr2-cofre.html','hbr2-modelos.html']){
 const html=fs.readFileSync(new URL('../public/'+nome,import.meta.url),'utf8');
 assert(html.includes('Entrar no THOR')&&html.includes('loginSlot'),nome+' sem login unificado');}
const edge=fs.readFileSync(new URL('../netlify/edge-functions/hbr2-dashboard-auth.js',import.meta.url),'utf8');
assert(!edge.includes('path: ["/hbr2-modelos.html"'),'modelos ainda tem tela previa senha');
assert(edge.includes('versions.json'),'versions sem liberacao indice');
const absorb=fs.readFileSync(new URL('./absorb-thor-learning.mjs',import.meta.url),'utf8');
assert(absorb.includes('180000'),'timeout absorcao curto');
console.log('RESUMO: login kun/jojos, cofre isolado, pendencias, inbox 5 paginas mobile, sem tela previa modelos OK');

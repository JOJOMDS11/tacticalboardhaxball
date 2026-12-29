#!/usr/bin/env node
// Absorção 04:00 UMA SÓ (patch2000): trava anti-duplicado, retry
// espaçado em HTTP 500/timeout, leve (heap 96MB no service), backlog
// sem expirar no servidor. Modelo ativo intacto; candidato aguarda jojos.
import { open, unlink, stat } from 'node:fs/promises';
const API_URL=(process.env.THOR_REVIEW_API_URL||'').replace(/\/$/,'');
const OWNER_PASSWORD=process.env.THOR_REVIEW_PASSWORD_1||'';
const LOCK='/tmp/thor-absorcao-0400.lock';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
if(!API_URL||!OWNER_PASSWORD){console.error('Absorção não rodou: ambiente privado sem API/senha.');process.exit(1);}
let lock;
try{lock=await open(LOCK,'wx');}
catch{const st=await stat(LOCK).catch(()=>null);
 if(st&&Date.now()-st.mtimeMs<2*3600e3){console.log('Absorção já rodando (trava ativa): saindo sem duplicar e sem comer memória.');process.exit(0);}
 await unlink(LOCK).catch(()=>{});lock=await open(LOCK,'wx');}
try{
 const esperas=[0,30000,120000,300000];let ultimoErro='';
 for(let tentativa=0;tentativa<esperas.length;tentativa++){
  if(esperas[tentativa]){console.log('Retry absorção em '+(esperas[tentativa]/1000)+'s ('+ultimoErro+')');await sleep(esperas[tentativa]);}
  try{
   const login=await fetch(API_URL+'/api/thor-review/login',{method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({slot:'1',password:OWNER_PASSWORD}),
    signal:AbortSignal.timeout(15000)});
   if(!login.ok)throw new Error('login HTTP '+login.status);
   const cookie=(login.headers.get('set-cookie')||'').split(';')[0];
   const response=await fetch(API_URL+'/api/thor-review/absorption/run',
    {method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},
     body:'{}',signal:AbortSignal.timeout(60000)});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error('HTTP '+response.status+': '+(data.error||'sem detalhe'));
   console.log(data.created?'Absorção 04:00 feita, backlog absorvido sem duplicar.':
    'Absorção 04:00: nada novo, diário sem duplicar.');
   process.exitCode=0;break;
  }catch(e){ultimoErro=e.message||String(e);
   if(tentativa===esperas.length-1){
    console.error('Absorção falhou após retries: '+ultimoErro+'. Backlog fica guardado pra próxima, nada expira.');
    process.exitCode=1;}}
 }
}finally{await lock.close().catch(()=>{});await unlink(LOCK).catch(()=>{});}

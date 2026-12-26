import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const SIGNATURE=[137,80,78,71,13,10,26,10];
function pngDataUrl(extraBytes=0,width=1,height=1){
  const buffer=Buffer.alloc(24+extraBytes);
  buffer.set(SIGNATURE);buffer.writeUInt32BE(13,8);buffer.write('IHDR',12,'ascii');
  buffer.writeUInt32BE(width,16);buffer.writeUInt32BE(height,20);
  return 'data:image/png;base64,'+buffer.toString('base64');
}
async function startServer(overrides={},dataDir=null){
  const listener=createServer();await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve));
  const port=listener.address().port;await new Promise(resolve=>listener.close(resolve));
  const dir=dataDir||await mkdtemp(path.join(os.tmpdir(),'jojo-security-check-'));
  const child=spawn(process.execPath,[new URL('../server/rooms-server.js',import.meta.url).pathname],{
    env:{...process.env,ROOMS_HOST:'127.0.0.1',ROOMS_PORT:String(port),ROOMS_DATA_DIR:dir,
      ROOMS_ALLOWED_ORIGINS:'https://haxballboard.netlify.app,https://tacticalboardhaxball.netlify.app',
      MERCADOPAGO_ACCESS_TOKEN:'',...overrides},stdio:['ignore','pipe','pipe']
  });
  let logs='';child.stdout.on('data',chunk=>{logs=(logs+chunk.toString()).slice(-8000);});
  child.stderr.on('data',chunk=>{logs=(logs+chunk.toString()).slice(-8000);});
  const base='http://127.0.0.1:'+port;let ready=false;
  for(let attempt=0;attempt<80;attempt++){
    if(child.exitCode!==null)break;
    try{const response=await fetch(base+'/health');if(response.ok){ready=true;break;}}catch(_){}
    await new Promise(resolve=>setTimeout(resolve,75));
  }
  assert.ok(ready,'test server did not start: '+logs);
  return{base,child,dataDir:dir};
}
async function stopServer(child){
  if(child.exitCode!==null)return;
  const exited=once(child,'exit');child.kill('SIGTERM');
  let timer;await Promise.race([exited,new Promise(resolve=>{timer=setTimeout(resolve,3000);timer.unref();})]);
  if(timer)clearTimeout(timer);
  if(child.exitCode===null)child.kill('SIGKILL');
}
async function post(base,route,body,token=''){
  const response=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:typeof body==='string'?body:JSON.stringify(body||{})});
  return{response,data:await response.json().catch(()=>({}))};
}
async function postDeclaredOversize(base,route,declaredLength){
  const target=new URL(base+route);
  return new Promise((resolve,reject)=>{
    let responseReceived=false;
    const request=http.request({
      hostname:target.hostname,
      port:Number(target.port),
      path:target.pathname+target.search,
      method:'POST',
      headers:{'Content-Type':'application/json','Content-Length':String(declaredLength)}
    },response=>{
      responseReceived=true;
      response.resume();
      response.on('end',()=>resolve({status:response.statusCode,connection:response.headers.connection}));
      response.on('error',reject);
    });
    request.on('error',error=>{if(!responseReceived)reject(error);});
    request.setTimeout(5000,()=>request.destroy(new Error('Timeout waiting for the declared-size rejection.')));
    request.flushHeaders();
  });
}
async function waitForSaved(file,marker){
  for(let attempt=0;attempt<100;attempt++){
    try{const value=await readFile(file,'utf8');if(value.includes(marker))return value;}catch(_){}
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  throw new Error('Persistence snapshot did not appear.');
}

// Oversized body returns 413 and does not kill the service.
{
  const test=await startServer();
  try{
    const declared=await postDeclaredOversize(test.base,'/api/rooms',3*1024*1024+32);
    assert.equal(declared.status,413);
    assert.equal(declared.connection,'close');
    assert.equal((await fetch(test.base+'/health')).status,200);

    const chunks=Array.from({length:49},()=>new Uint8Array(64*1024));
    const chunkedBody=new ReadableStream({
      start(controller){for(const chunk of chunks)controller.enqueue(chunk);controller.close();}
    });
    const chunked=await fetch(test.base+'/api/rooms',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:chunkedBody,
      duplex:'half'
    });
    assert.equal(chunked.status,413,'chunked requests must also stop at the body size limit');
    assert.equal(chunked.headers.get('connection'),'close');
    assert.equal((await fetch(test.base+'/health')).status,200);
  }finally{await stopServer(test.child);await rm(test.dataDir,{recursive:true,force:true});}
}

// Persist state, drawings and chat, restart the process, then recover the owner session.
{
  const dir=await mkdtemp(path.join(os.tmpdir(),'jojo-persist-check-'));let first,second;
  try{
    first=await startServer({},dir);
    const created=await post(first.base,'/api/rooms',{name:'Dono persistente',initialState:{teamSize:'4x4',mapType:'futsal',players:[{uid:'persist-player',id:'Atacante',team:'red',x:0.4,y:0.5}]}});
    assert.equal(created.response.status,201);
    const {code,member}=created.data;const token=member.token,uid=member.uid;
    const drawing=await post(first.base,'/api/rooms/'+code+'/actions',{type:'drawing.publish',payload:{dataUrl:pngDataUrl(),surface:'tactical'}},token);
    assert.equal(drawing.response.status,200);
    const chat=await post(first.base,'/api/rooms/'+code+'/actions',{type:'chat.send',payload:{text:'Persistir depois do reinício'}},token);
    assert.equal(chat.response.status,200);
    const file=path.join(dir,'rooms.json');
    const contents=await waitForSaved(file,'Persistir depois do reinício');
    assert.ok(!contents.includes(token),'raw bearer token must not be stored');
    assert.equal((await stat(file)).mode&0o777,0o600,'persistence file must be owner-only');
    await assert.rejects(stat(file+'.tmp'));
    await stopServer(first.child);first=null;
    second=await startServer({},dir);
    const resumed=await post(second.base,'/api/rooms/'+code+'/join',{name:'Dono recuperado',resumeToken:token});
    assert.equal(resumed.response.status,200);
    assert.equal(resumed.data.member.uid,uid);
    assert.equal(resumed.data.snapshot.state.players['persist-player'].id,'Atacante');
    assert.ok(resumed.data.snapshot.chat.some(item=>item.text==='Persistir depois do reinício'));
    assert.equal(resumed.data.snapshot.drawings[uid].surfaces.tactical.dataUrl,pngDataUrl());
  }finally{
    if(first)await stopServer(first.child);if(second)await stopServer(second.child);
    await rm(dir,{recursive:true,force:true});
  }
}

// Global SSE cap rejects the excess stream and releases a slot after disconnect.
{
  const test=await startServer({ROOMS_MAX_SSE_CONNECTIONS:'2',ROOMS_MAX_ACTIVE_ROOMS:'5',ROOMS_MAX_ACTIVE_PARTICIPANTS:'20'});
  const readers=[];
  try{
    const sessions=[];
    for(let i=0;i<3;i++){
      const value=await post(test.base,'/api/rooms',{name:'SSE '+i});assert.equal(value.response.status,201);
      sessions.push({code:value.data.code,token:value.data.member.token});
    }
    const open=session=>fetch(test.base+'/api/rooms/'+session.code+'/events',{headers:{Authorization:'Bearer '+session.token,Accept:'text/event-stream'}});
    const a=await open(sessions[0]),b=await open(sessions[1]),blocked=await open(sessions[2]);
    assert.equal(a.status,200);assert.equal(b.status,200);assert.equal(blocked.status,503);
    const ar=a.body.getReader(),br=b.body.getReader();readers.push(ar,br);
    await ar.cancel();await new Promise(resolve=>setTimeout(resolve,100));
    const replacement=await open(sessions[2]);assert.equal(replacement.status,200);
    readers.push(replacement.body.getReader());
  }finally{
    for(const reader of readers){try{await reader.cancel();}catch(_){}}
    await stopServer(test.child);await rm(test.dataDir,{recursive:true,force:true});
  }
}

// Invalid PNG headers/dimensions and cumulative per-room drawings are rejected.
{
  const test=await startServer({ROOMS_MAX_ROOM_DRAWING_CHARS:'3000',ROOMS_MAX_TOTAL_DRAWING_CHARS:'5000'});
  try{
    const created=await post(test.base,'/api/rooms',{name:'PNG safety'});
    const route='/api/rooms/'+created.data.code+'/actions',token=created.data.member.token;
    const invalid=await post(test.base,route,{type:'drawing.publish',payload:{dataUrl:'data:image/png;base64,aGVsbG8=',surface:'tactical'}},token);
    assert.equal(invalid.response.status,413);
    const huge=await post(test.base,route,{type:'drawing.publish',payload:{dataUrl:pngDataUrl(0,50000,1),surface:'tactical'}},token);
    assert.equal(huge.response.status,413);
    const large=pngDataUrl(1100);
    const first=await post(test.base,route,{type:'drawing.publish',payload:{dataUrl:large,surface:'tactical'}},token);
    assert.equal(first.response.status,200);
    const over=await post(test.base,route,{type:'drawing.publish',payload:{dataUrl:large,surface:'replay'}},token);
    assert.equal(over.response.status,413);
  }finally{await stopServer(test.child);await rm(test.dataDir,{recursive:true,force:true});}
}

// Global drawing cap is shared across rooms.
{
  const test=await startServer({ROOMS_MAX_ROOM_DRAWING_CHARS:'5000',ROOMS_MAX_TOTAL_DRAWING_CHARS:'2600'});
  try{
    const a=await post(test.base,'/api/rooms',{name:'Budget A'}),b=await post(test.base,'/api/rooms',{name:'Budget B'});
    const dataUrl=pngDataUrl(1100);
    const ok=await post(test.base,'/api/rooms/'+a.data.code+'/actions',{type:'drawing.publish',payload:{dataUrl,surface:'tactical'}},a.data.member.token);
    assert.equal(ok.response.status,200);
    const denied=await post(test.base,'/api/rooms/'+b.data.code+'/actions',{type:'drawing.publish',payload:{dataUrl,surface:'tactical'}},b.data.member.token);
    assert.equal(denied.response.status,413);
  }finally{await stopServer(test.child);await rm(test.dataDir,{recursive:true,force:true});}
}

// Drawing uploads have a separate per-member burst limit below the general action limit.
{
  const test=await startServer();
  try{
    const created=await post(test.base,'/api/rooms',{name:'Drawing throttle'});
    const route='/api/rooms/'+created.data.code+'/actions',token=created.data.member.token;
    for(let i=0;i<8;i++){
      const value=await post(test.base,route,{type:'drawing.publish',payload:{dataUrl:pngDataUrl(),surface:'tactical'}},token);
      assert.equal(value.response.status,200,'the first eight drawing updates in ten seconds must pass');
    }
    const limited=await post(test.base,route,{type:'drawing.publish',payload:{dataUrl:pngDataUrl(),surface:'tactical'}},token);
    assert.equal(limited.response.status,429,'the ninth drawing update in ten seconds must be rate-limited');
  }finally{await stopServer(test.child);await rm(test.dataDir,{recursive:true,force:true});}
}

console.log('Security regression tests passed: oversized request, restart persistence, hashed token privacy, atomic 0600 snapshots, SSE cap/release, PNG dimensions, drawing budgets and drawing burst rate limit.');

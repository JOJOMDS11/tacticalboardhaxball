import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, createHash, randomUUID } from "node:crypto";

test("Bifurcacao API requires timestamp, nonce and body-bound HMAC", async () => {
  const source = await (await import("node:fs/promises")).readFile(new URL("../server/bif-server.js", import.meta.url), "utf8");
  assert.match(source, /MAX_CLOCK_SKEW = 60_000/);
  assert.match(source, /nonces\.has\(nonce\)/);
  assert.match(source, /timingSafeEqual/);
  assert.match(source, /createHash\("sha256"\)/);
  assert.match(source, /127\.0\.0\.1/);
});

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createHmac, createHash, randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import { createBifStore } from "../server/bif-store.js";

async function freePort(){
  const server=createServer();
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return port;
}
test("HTTP API verifies body/query HMAC, rejects replay and confirms one immutable vote",async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),"bif-api-"));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const store=createBifStore(dir);await store.init();
  const date="2026-12-28";
  await store.putDailySet(date,[
    {id:"p1",date,category:"passing",purpose:"evaluation"},
    {id:"p2",date,category:"passing",purpose:"train"},
    {id:"p3",date,category:"passing",purpose:"train"},
    {id:"o1",date,category:"off_ball",purpose:"train"},
    {id:"d1",date,category:"defense",purpose:"train"}
  ]);
  const port=await freePort(),secret="s".repeat(64),base="http://127.0.0.1:"+port;
  const child=spawn(process.execPath,[new URL("../server/bif-server.js",import.meta.url).pathname],{
    env:{...process.env,BIF_HOST:"127.0.0.1",BIF_PORT:String(port),BIF_DATA_DIR:dir,BIF_HMAC_SECRET:secret},
    stdio:"ignore"
  });
  t.after(()=>child.kill("SIGTERM"));
  let healthy=false;
  for(let i=0;i<80;i++){
    try{const response=await fetch(base+"/health");if(response.ok){healthy=true;break;}}catch{}
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  assert.equal(healthy,true,"private Bifurcacao API must start");
  const signedHeaders=(method,signPath,body="",nonce=randomUUID())=>{
    const timestamp=String(Date.now());
    const hash=createHash("sha256").update(body).digest("hex");
    const signature=createHmac("sha256",secret).update([method,signPath,timestamp,nonce,hash].join("\n")).digest("hex");
    return {"X-Bif-Timestamp":timestamp,"X-Bif-Nonce":nonce,"X-Bif-Signature":signature,"Content-Type":"application/json"};
  };
  const dayPath="/api/day?date="+date;
  const valid=await fetch(base+dayPath,{headers:signedHeaders("GET",dayPath)});
  assert.equal(valid.status,200);
  assert.equal((await valid.json()).scenarios.length,5);
  const wrongQuery=await fetch(base+"/api/day?date=2026-12-29",{headers:signedHeaders("GET",dayPath)});
  assert.equal(wrongQuery.status,401);
  const voteBody=JSON.stringify({scenarioId:"p1",evaluatorId:"owner",purpose:"evaluation",choice:"A",confirmed:true,featureDelta:{progress:0.8}});
  const nonce=randomUUID(),headers=signedHeaders("POST","/api/vote",voteBody,nonce);
  const first=await fetch(base+"/api/vote",{method:"POST",headers,body:voteBody});
  assert.equal(first.status,201);
  const replay=await fetch(base+"/api/vote",{method:"POST",headers,body:voteBody});
  assert.equal(replay.status,401);
  const duplicate=await fetch(base+"/api/vote",{method:"POST",headers:signedHeaders("POST","/api/vote",voteBody),body:voteBody});
  assert.equal(duplicate.status,409);
});

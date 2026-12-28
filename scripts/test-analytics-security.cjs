const assert=require('node:assert/strict');
const {handler}=require('../netlify/functions/gSheetsAnalytics.cjs');
(async()=>{
  const oldFetch=global.fetch,oldUrl=process.env.GOOGLE_SHEETS_WEB_APP_URL,oldSecret=process.env.GOOGLE_SHEETS_SHARED_SECRET;
  let forwarded=0;
  try{
    process.env.GOOGLE_SHEETS_WEB_APP_URL='https://script.google.com/macros/s/test-deployment-id/exec';
    process.env.GOOGLE_SHEETS_SHARED_SECRET='local-test-secret-only-not-a-real-credential-0123456789';
    global.fetch=async(url,options)=>{
      forwarded++;assert.match(String(url),/^https:\/\/script\.google\.com\/macros\/s\//);
      const body=new URLSearchParams(options.body);assert.equal(body.get('event'),'visit');
      assert.match(body.get('visitorHash'),/^[a-f0-9]{64}$/);
      return new Response(JSON.stringify({success:true,count:forwarded}),{status:200});
    };
    const event={httpMethod:'POST',headers:{origin:'https://haxballboard.netlify.app','x-nf-client-connection-ip':'198.51.100.44'},body:''};
    for(let i=0;i<30;i++)assert.equal((await handler(event)).statusCode,200);
    assert.equal((await handler(event)).statusCode,429);
    assert.equal(forwarded,30,'rate-limited requests must not reach Apps Script');
    const other=await handler({...event,headers:{...event.headers,'x-nf-client-connection-ip':'198.51.100.45'}});
    assert.equal(other.statusCode,200);
    const evil=await handler({...event,headers:{...event.headers,origin:'https://evil.example'}});
    assert.equal(evil.statusCode,403);
    const health=await handler({httpMethod:'GET',headers:{origin:'https://haxballboard.netlify.app'},queryStringParameters:{health:'1'}});
    assert.equal(health.statusCode,200);
    assert.doesNotMatch(health.body,/local-test-secret|test-deployment-id/);
    assert.equal((await handler({httpMethod:'OPTIONS',headers:{origin:'https://haxballboard.netlify.app'}})).statusCode,204);
    assert.equal((await handler({httpMethod:'DELETE',headers:{}})).statusCode,405);
    // Fallback gracioso: falha do Sheets nunca vira 502 pro navegador.
    let ipSuffix=50;
    const degradedEvent=()=>({httpMethod:'POST',headers:{origin:'https://haxballboard.netlify.app','x-nf-client-connection-ip':'198.51.100.'+(ipSuffix++)},body:''});
    for(const upstream of [
      async()=>new Response('boom',{status:500}),
      async()=>new Response('<html>login</html>',{status:200}),
      async()=>new Response('not json',{status:200}),
      async()=>new Response(JSON.stringify({success:false,error:'Não autorizado.'}),{status:200}),
      async()=>{throw new Error('network down');}
    ]){
      global.fetch=upstream;
      const res=await handler(degradedEvent());
      assert.equal(res.statusCode,200,'upstream failure must degrade, not 502');
      const parsed=JSON.parse(res.body);
      assert.equal(parsed.degraded,true);assert.equal(parsed.count,null);
      assert.doesNotMatch(res.body,/local-test-secret|test-deployment-id/);
    }
    // Sem env: POST degrada em 200, health continua 503 com diagnóstico.
    delete process.env.GOOGLE_SHEETS_WEB_APP_URL;delete process.env.GOOGLE_SHEETS_SHARED_SECRET;
    const noConfig=await handler(degradedEvent());
    assert.equal(noConfig.statusCode,200);assert.equal(JSON.parse(noConfig.body).degraded,true);
    assert.equal((await handler({httpMethod:'GET',headers:{origin:'https://haxballboard.netlify.app'},queryStringParameters:{health:'1'}})).statusCode,503);
    process.stdout.write('Google Sheets analytics security tests passed: per-IP throttling, origin enforcement, diagnostics privacy and method handling.\n');
  }finally{
    global.fetch=oldFetch;
    if(oldUrl===undefined)delete process.env.GOOGLE_SHEETS_WEB_APP_URL;else process.env.GOOGLE_SHEETS_WEB_APP_URL=oldUrl;
    if(oldSecret===undefined)delete process.env.GOOGLE_SHEETS_SHARED_SECRET;else process.env.GOOGLE_SHEETS_SHARED_SECRET=oldSecret;
  }
})().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});

import fs from 'node:fs'; import assert from 'node:assert';
const m=fs.readFileSync('public/hbr2-modelos.html','utf8');
const e=fs.readFileSync('netlify/edge-functions/hbr2-dashboard-auth.js','utf8');
assert(!m.includes('loginOverlay')&&!m.includes('Entrar no THOR'),'sem overlay senha modelos');
assert(m.includes('Acesso negado')&&m.includes("me.reviewerId==='avaliador-1'"),'nao-adm negado modelos');
assert(!e.includes('Central HBR2</h1>')&&!e.includes('type="password"')&&!e.includes('Senha de acesso'),'sem tela senha central');
assert(e.includes("me.role === 'owner'")&&e.includes('status: 403'),'edge owner passa resto 403');
assert(e.includes('"/modelos"'),'rota limpa modelos na borda');
// mock edge: guest 403, owner next
globalThis.fetch=async()=>({ok:true,json:async()=>({role:globalThis.__role})});
const fn=(await import('../netlify/edge-functions/hbr2-dashboard-auth.js')).default;
globalThis.__role='guest';
let r=await fn(new Request('https://x/modelos'),{next:async()=>'NEXT'});
assert(r.status===403,'guest 403');
globalThis.__role='owner';
r=await fn(new Request('https://x/modelos'),{next:async()=>'NEXT'});
assert(r==='NEXT','owner passa');
console.log('test-2358 OK');

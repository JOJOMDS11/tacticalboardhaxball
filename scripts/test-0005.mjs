import fs from 'node:fs'; import assert from 'node:assert';
const m=fs.readFileSync('public/hbr2-modelos.html','utf8');
const c=fs.readFileSync('thor-human-review/server/core.mjs','utf8');
const e=fs.readFileSync('netlify/edge-functions/hbr2-dashboard-auth.js','utf8');
// sessao adm
assert(c.includes("data.role = data.reviewerId === 'avaliador-1'"),'adm deriva do id');
assert(!c.includes('expiresAt - data.issuedAt !== TTL'),'sessao antiga nao invalida');
assert(e.includes("me.reviewerId === 'avaliador-1'")&&e.includes('tent < 3'),'edge retry+adm id');
assert(m.includes("me.reviewerId==='avaliador-1'"),'modelos adm id');
// 404 reflexao
assert(m.includes('(files && files.has(name))'),'opcional so se existe');
assert(m.includes('known && known.has("reflexao.json")'),'diario reflexao so se existe');
// replays
assert(m.includes('porPagina=3'),'paginacao 3');
assert(m.includes("numero+'. '"),'numerado 1/2/3');
// fluxo
assert(m.includes('mr-popout-etapa2')&&m.includes('__thorCriticaFeita'),'popout pos-critica');
assert(m.includes('caixa2.append(wrapTexto)'),'pergunte so etapa2');
// mapa
assert(m.includes('Direcionamento pra ti, sem entregar a resposta'),'direcionamento sem backseat');
assert(m.includes('mapaEnviarZona'),'botao enviar duvida zona');
assert(m.includes('feedback dele so depois'),'feedback so depois responder');
// cofre dia30
assert(c.includes('__thorCofreCache')&&c.includes('60000'),'cache cofre 60s');
// avaliadores legivel
assert(m.includes('#evaluatorsList .sheet{font-size:16px'),'avaliadores legivel');
// sintaxe scripts inline modelos
const scripts=[...m.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
let ok=0; for(const sc of scripts){ try{new Function(sc);ok++}catch(err){ if(!/import|export/.test(sc)) throw err } }
console.log('test-0005 OK scripts',ok+'/'+scripts.length);

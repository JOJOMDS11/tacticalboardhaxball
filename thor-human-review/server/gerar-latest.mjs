// gerar-latest.mjs: monta o latest (base exata + camada THOR) e publica no Netlify Blobs.
// Causa do bug: o site serve o latest do Blobs (lab/latest.json); push no GitHub
// nao muda o latest, e este gerador so gravava arquivo no repo. Agora publica
// pelo POST /api/thor-review/lab/publish e confere relendo versions.json.
// Uso: node thor-human-review/server/gerar-latest.mjs [--so-gerar arquivo.html [versao]]
import {readFileSync,writeFileSync,existsSync,realpathSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const raiz=join(dirname(fileURLToPath(import.meta.url)),'..','..');
const EDITS=[
 ["const sol=(typeof GEN!=='undefined'&&GEN?.sol?.length)?GEN.sol:solve(s);",
  "const sol=(typeof GEN!=='undefined'&&GEN?.sol?.length)?GEN.sol:((window.thorSolveDesafio?window.thorSolveDesafio(s):null)||solve(s));"],
 ["(li+1)+' '+NM[o.k.i]+' '+(o.k.t==='chute'?'CHUTA':'passa'));});",
  "(li+1)+' '+NM[o.k.i]+' '+(o.k.t==='chute'?'CHUTA':'passa'));\n     chainOf(o).slice(1).forEach(a=>{const de=(o.mv&&o.mv[a.i])||s.a[a.i];\n      seta(de,a,a.t==='chute'?'#ff5c7a':'#22d3ee',(li+1)+' '+NM[a.i]+' '+(a.t==='chute'?'CHUTA':'passa'));});});"],
 ["const g=scene();const sol=solve(g.s);if(!sol?.length)continue;",
  "const g=scene();const sol=(window.thorSolveDesafio?window.thorSolveDesafio(g.s):null)||solve(g.s);if(!sol?.length)continue;"],
 ["const nota=notaTema(tema,g.s);",
  "const nota=temas.reduce((a,t)=>a+notaTema(t,g.s),0);"],
 ["if(feitas<240&&gasto<30000&&!(melhor&&melhor.nota>260*temas.length)){",
  "if(feitas<40&&gasto<30000&&!(melhor&&melhor.nota>260*temas.length)&&!(melhor&&feitas>=6)){"],
];

EDITS.push(
 ["     passos:[{passo:1,frames:[],fim:null,\n      resumo:'Feedback do treino '+(treinoAtual||'livre')+': '+texto}]};",
  "     passos:[]};\n    const cenaF=(typeof s!=='undefined'&&s&&s.a&&s.d&&s.b)?s:GEN.s;\n    const ptF=q=>[q.x,q.y];\n    const frameF={a:cenaF.a.map(ptF),d:cenaF.d.map(ptF),b:ptF(cenaF.b),own:cenaF.own};\n    const tudoF='Feedback do treino '+(treinoAtual||'livre')+': '+texto;\n    for(let iF=0;iF<tudoF.length&&jogada.passos.length<12;iF+=240)\n     jogada.passos.push({passo:jogada.passos.length+1,frames:[frameF],fim:null,resumo:tudoF.slice(iF,iF+240)});"],
 ["    if(!r.ok)throw new Error('HTTP '+r.status);\n    say('Feedback do treino mandado pro THOR: entra na reflexão das 04:00 e volta no inbox.');",
  "    if(!r.ok)throw new Error('HTTP '+r.status);\n    const recF=await r.json().catch(()=>({}));\n    if(!recF.receipt?.confirmed)throw new Error('sem recibo do servidor');\n    say('Guardado em Modelos > Meus replays salvos. Ainda não foi pro THOR.');"],
 ["    dificuldadeAzul:'normal',passos:[{passo:1,frames:[],fim:null,\n     resumo:texto+' | '+memoria().resumo}]};",
  "    dificuldadeAzul:'normal',passos:[]};\n   const cenaP=(typeof s!=='undefined'&&s&&s.a&&s.d&&s.b)?s:GEN.s;\n   const ptP=q=>[q.x,q.y];\n   const frameP={a:cenaP.a.map(ptP),d:cenaP.d.map(ptP),b:ptP(cenaP.b),own:cenaP.own};\n   const tudoP=texto+' | '+memoria().resumo;\n   for(let iP=0;iP<tudoP.length&&jogada.passos.length<12;iP+=240)\n    jogada.passos.push({passo:jogada.passos.length+1,frames:[frameP],fim:null,resumo:tudoP.slice(iP,iP+240)});"],
 ["   if(!r.ok)throw new Error('HTTP '+r.status);\n   return 'Guardado: entra na reflexão das 04:00 e volta no inbox.';",
  "   if(!r.ok)throw new Error('HTTP '+r.status);\n   const recP=await r.json().catch(()=>({}));\n   if(!recP.receipt?.confirmed)throw new Error('sem recibo do servidor');\n   return 'Guardado em Modelos > Meus replays salvos. Ainda não foi pro THOR.';"]
);

// fix0200 (so latest): a base puxa a pagina pro topo a cada 120ms (nao rolava)
// e encolhia o campo quando o painel do THOR crescia. Base/v13 nao mudam.
EDITS.push(
 ["if(scrollX||scrollY)scrollTo(0,0);","if(scrollX)scrollTo(0,scrollY);"],
 ["(innerHeight-top-10)*ratio","(innerHeight-360)*ratio"]
);

export const hojeSP=()=>new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});

export function montarLatest(base,versao,data=hojeSP()){
  const camada=readFileSync(join(raiz,'templates/camada-thor.html'),'utf8');
  let html=base;
  for(const [de,para] of EDITS){
    if(!html.includes(de))throw new Error('trecho nao achado na base: '+de.slice(0,60));
    html=html.split(de).join(para);
  }
  if(html.includes('frames:[],fim:null'))throw new Error('ainda tem frames:[] na base (comentario daria HTTP 400)');
  const titulo=`THOR latest v${versao} · JOJO Haxball`;
  html=html.replace(/<title>[^<]*<\/title>/,`<title>${titulo}</title>`);
  if(!html.endsWith('\n'))html+='\n';
  html+=camada+`\n<!-- latest v${versao} ${data} -->\n<script>window.THOR_LATEST_VERSAO=${versao};document.title='${titulo}';</script>\n`;
  for(const m of ['pedeCriar1940','desenha o que tu faria','thorSolveDesafio','patch2209','claude-latest-fixo','dif-estrelas','avaliar-1a5-jojos'])
    if(!html.includes(m))throw new Error('marcador faltando: '+m);
  return html;
}

function ambiente(){
  const env={};
  for(const f of ['/etc/default/jojo-hbr2-model-cycle','/etc/default/jojo-thor-daily-challenge','/opt/jojo-hbr2-agent/thor-schedule.env']){
    try{for(const l of readFileSync(f,'utf8').split(/\r?\n/)){
      const m=l.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)$/);
      if(m){const v=m[2].trim().replace(/^(['"])(.*)\1$/,'$2').trim();if(v)(env[m[1]]||=[]).push(v);}
    }}catch{}
  }
  for(const [k,v] of Object.entries(process.env))if(v)(env[k]||=[]).unshift(v);
  return env;
}
export function baseSite(){
  const e=ambiente();
  return String((e.THOR_REVIEW_API_URL||e.THOR_API_BASE||e.HBR2_SITE_URL||['https://haxballboard.netlify.app'])[0])
    .replace(/\/+$/,'').replace(/(\/api\/thor-review)+$/i,'');
}

// fix0007: Netlify frio/VPS lenta estourava AbortSignal.timeout (20-60s) e o
// latest ficava na versao velha. Retry com timeout maior; se o publish der
// timeout, confere versions.json antes de repetir (pode ter publicado).
const espera=ms=>new Promise(r=>setTimeout(r,ms));
async function fetchRetry(url,opts={},ms=30000,tent=3){
  let erro;
  for(let i=1;i<=tent;i++){
    try{return await fetch(url,{...opts,signal:AbortSignal.timeout(ms)});}
    catch(e){erro=e;console.error(`aviso: fetch tentativa ${i}/${tent} falhou (${e.message}), tentando de novo`);if(i<tent)await espera(3000*i);}
  }
  throw erro;
}

async function lerVersoesUmaVez(base){
  const r=await fetchRetry(base+'/hbr2-desafio/versions.json',{cache:'no-store'},30000,3);
  if(!r.ok)throw new Error('versions.json HTTP '+r.status);
  const j=await r.json();
  if(j.fonte==='fallback-vazio')throw new Error('Blobs nao respondeu a lista de versoes; nao vou chutar o numero');
  return j;
}
export async function proximaVersao(base=baseSite()){
  const j=await lerVersoes(base);
  return Math.max(31,Number(j.latest?.version)||0,...(j.items||[]).map(i=>Number(i.version)||0))+1;
}
async function publicarUmaVez({html,versao,data=hojeSP(),modelId='gerar-latest',summary={},report='',items=[]},base=baseSite()){
  const e=ambiente();
  const senhas=[...new Set(['THOR_REVIEW_PASSWORD_1','THOR_OWNER_PASSWORD','THOR_ADMIN_PASSWORD','THOR_REVIEW_OWNER_PASSWORD'].flatMap(k=>e[k]||[]))];
  if(!senhas.length)throw new Error('senha de adm nao achada no ambiente da VPS');
  let login;
  for(const password of senhas){
    login=await fetchRetry(base+'/api/thor-review/login',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({slot:'1',password})},30000,3);
    if(login.ok||login.status!==401)break;
  }
  if(!login.ok)throw new Error('login adm HTTP '+login.status);
  const Cookie=(login.headers.get('set-cookie')||'').split(';')[0];
  let r,out;
  for(let tent=1;tent<=2;tent++){
    try{
      r=await fetch(base+'/api/thor-review/lab/publish',{method:'POST',headers:{'Content-Type':'application/json',Cookie},
        body:JSON.stringify({date:data,version:versao,modelId,html,summary,report,items}),signal:AbortSignal.timeout(120000)});
      out=await r.json().catch(()=>({}));break;
    }catch(e){
      console.error(`aviso: publish tentativa ${tent}/2 falhou (${e.message})`);
      const j0=await lerVersoes(base).catch(()=>null);
      if(Number(j0?.latest?.version)===versao){r={ok:true,status:200};out={ok:true};break;}
      if(tent===2)throw e;
      await espera(5000);
    }
  }
  if(!r.ok||!out.ok)throw new Error('publicar HTTP '+r.status+' '+(out.error||''));
  const j=await lerVersoes(base);
  const pag=await fetchRetry(base+'/hbr2-desafio/latest.html',{headers:{Cookie},cache:'no-store'},45000,3);
  const txt=await pag.text();
  if(Number(j.latest?.version)!==versao||!txt.includes(`THOR_LATEST_VERSAO=${versao};`))
    throw new Error(`publicou, mas o site ainda mostra v${j.latest?.version} (latest.html HTTP ${pag.status})`);
  return {published:true,via:'site-blobs',version:versao,bytes:Buffer.byteLength(html)};
}


// fix0011-503-retry: HTTP 503 "Servidor renovando o acesso" nao e erro
// fatal: e o token renovando no servidor (ex.: desafio diario postando
// as 00:00). Espera e tenta de novo com login novo; antes de repetir
// confere o versions.json pra nao duplicar a versao se ja publicou.
const espera503=ms=>new Promise(r=>setTimeout(r,ms));
const erro503=e=>/503|502|504|renovando|timeout|aborted|fetch failed/i.test(String(e?.message||e));

async function lerVersoes(base){
  let ultimo;
  for(let i=0;i<6;i++){
    try{return await lerVersoesUmaVez(base)}
    catch(e){
      ultimo=e;
      if(!erro503(e))throw e;
      console.log(`versions.json falhou (${e.message}); tentativa ${i+2}/6 em 15s`);
      await espera503(15000);
    }
  }
  throw ultimo;
}

export async function publicar(args,base=baseSite()){
  const esperas=(process.env.THOR_503_ESPERAS_MS||'10000,20000,30000,45000,60000,60000,60000,60000')
    .split(',').map(Number).filter(n=>n>=0);
  let ultimo;
  for(let i=0;i<=esperas.length;i++){
    try{return await publicarUmaVez(args,base)}
    catch(e){
      ultimo=e;
      if(!erro503(e)||i===esperas.length)throw e;
      try{
        const j=await lerVersoes(base);
        if(Number(j.latest?.version)===Number(args.versao)){
          console.log(`ja estava publicado v${args.versao}; nao repito`);
          return {published:true,via:'site-blobs',version:args.versao,bytes:Buffer.byteLength(args.html)};
        }
      }catch{}
      console.log(`publicar falhou (${e.message}); servidor renovando, tentativa ${i+2}/${esperas.length+1} em ${Math.round(esperas[i]/1000)}s`);
      await espera503(esperas[i]);
    }
  }
  throw ultimo;
}

async function main(){
  const baseHtml=readFileSync(join(raiz,'templates/desafio-base.html'),'utf8');
  const i=process.argv.indexOf('--so-gerar');
  if(i>0){writeFileSync(process.argv[i+1],montarLatest(baseHtml,Number(process.argv[i+2])||32));return;}
  const data=hojeSP();
  const versao=await proximaVersao();
  const html=montarLatest(baseHtml,versao,data);
  const r=await publicar({html,versao,data});
  // espelha no repo (o site le do Blobs; o repo e so historico)
  try{
    const dir=join(raiz,'public/hbr2-desafio');
    writeFileSync(join(dir,`${data}-v${versao}.html`),html);
    writeFileSync(join(dir,'latest.html'),html);
    const vp=join(dir,'versions.json');
    let reg={schemaVersion:1,items:[]};
    if(existsSync(vp)){try{reg=JSON.parse(readFileSync(vp,'utf8'))}catch{}}
    if(!Array.isArray(reg.items))reg.items=[];
    reg.items=reg.items.filter(x=>Number(x?.version)!==versao);
    const entry={version:versao,date:data,modelId:'gerar-latest',path:`public/hbr2-desafio/${data}-v${versao}.html`};
    reg.items.push(entry);reg.items.sort((a,b)=>a.version-b.version);
    reg.latest=entry;
    writeFileSync(vp,JSON.stringify(reg,null,1)+'\n');
  }catch(e){console.error('aviso: publicou no Blobs, espelho no repo falhou:',e.message)}
  console.log(`RESUMO-PY: PUBLICADO v${r.version} | ${new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'})} SP | ${r.bytes} bytes | conferido no site`);
}
if(process.argv[1]&&realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url)))
  main().catch(e=>{console.error('RESUMO-PY: FALHOU -',e.message);process.exit(1)});

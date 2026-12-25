// Robô: THEHAX Last replays -> baixa até 10 a cada 15 min -> guarda só Futsal x3 Bazinga 3x3
const {chromium}=require("playwright");
const fs=require("fs"),zlib=require("zlib"),crypto=require("crypto");
const {extrair}=require("./extrair");

const BASE=process.env.BASE||"https://replay.thehax.pl";
const META=10,MAX_POR_RODADA=100,INTERVALO=15*60*1000,MAX_PAGINAS=50; // para com 10 salvos ou 100 baixados
const UUID=/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const espera=ms=>new Promise(r=>setTimeout(r,ms));

fs.mkdirSync("dataset",{recursive:true});
const vistos=fs.existsSync("vistos.json")?JSON.parse(fs.readFileSync("vistos.json")):{};
const salvar=()=>{fs.writeFileSync("vistos.tmp",JSON.stringify(vistos,null,1));fs.renameSync("vistos.tmp","vistos.json")};
const pendente=id=>!vistos[id]||(vistos[id].status==="erro"&&vistos[id].tentativas<3);

async function listar(page){
 const ids=new Set(),log=[],lendo=[];
 const catar=t=>(t.match(UUID)||[]).forEach(i=>ids.add(i.toLowerCase()));
 const ouvir=res=>{
  if(!res.url().startsWith(BASE))return;
  const tipo=res.headers()["content-type"]||"";
  if(!/json|html/.test(tipo))return;
  lendo.push(res.text().then(t=>{log.push({url:res.url(),status:res.status(),inicio:t.slice(0,1500)});catar(t)}).catch(()=>{}));
 };
 page.on("response",ouvir);
 await page.goto(BASE+"/lastReplays",{waitUntil:"networkidle",timeout:60000});
 for(let n=0;n<MAX_PAGINAS;n++){
  await Promise.all(lendo);catar(await page.content());
  if([...ids].filter(pendente).length>=MAX_POR_RODADA)break;
  const antes=ids.size;
  await page.mouse.wheel(0,20000);
  const prox=page.locator('.page-item.next:not(.disabled) a, li.next:not(.disabled) a, a[rel=next], .paginate_button.next:not(.disabled), [aria-label*="next" i]:not([disabled])').first();
  if(await prox.isVisible().catch(()=>false))await prox.click().catch(()=>{});
  await espera(2500);await Promise.all(lendo);catar(await page.content());
  if(ids.size===antes)break;
 }
 page.off("response",ouvir);
 if(!ids.size){
  fs.writeFileSync("diagnostico.json",JSON.stringify(log,null,1));
  console.log("Não achei replays na lista. Me manda o diagnostico.json");
 }
 return [...ids].filter(pendente).slice(0,MAX_POR_RODADA);
}

async function processar(ctx,id){
 const res=await ctx.request.get(`${BASE}/${id}/download`,{timeout:60000});
 if(res.status()===429||res.status()===403)throw Object.assign(new Error("site recusou: "+res.status()),{parar:true});
 if(!res.ok())throw new Error("HTTP "+res.status());
 const bytes=new Uint8Array(await res.body());
 if(Buffer.from(bytes.slice(0,4)).toString()!=="HBR2")throw new Error("não é .hbr2");
 const sha=crypto.createHash("sha256").update(bytes).digest("hex");
 if(Object.values(vistos).some(v=>v.sha===sha))return{status:"repetido",sha};
 const x=await extrair(bytes);
 if(!x.frames.length)return{status:"descartado",sha,estadios:x.estadios};
 fs.writeFileSync(`dataset/${id}.json.gz`,zlib.gzipSync(JSON.stringify({id,sha,...x})));
 return{status:"salvo",sha,estadios:x.estadios,frames:x.frames.length};
}

async function rodada(){
 const nav=await chromium.launch();
 try{
  const ctx=await nav.newContext();
  const ids=await listar(await ctx.newPage());
  console.log(new Date().toLocaleString(),"-",ids.length,"para baixar");
  let salvos=0;
  for(const id of ids){
   if(salvos>=META)break;
   try{vistos[id]=await processar(ctx,id)}
   catch(e){
    if(e.parar){console.log(e.message,"- esperando a próxima rodada");break}
    vistos[id]={status:"erro",erro:e.message,tentativas:(vistos[id]?.tentativas||0)+1};
   }
   const v=vistos[id];if(v.status==="salvo")salvos++;
   salvar();console.log(`[${salvos}/${META}]`,id,v.status,v.frames||v.erro||v.estadios?.join(" / ")||"");
   await espera(3000);
  }
 }finally{await nav.close()}
 const t=Object.values(vistos);
 console.log("total vistos:",t.length,"| salvos:",t.filter(v=>v.status==="salvo").length);
}

(async()=>{for(;;){
 await rodada().catch(e=>console.log("falhou:",e.message));
 if(process.env.UMA_VEZ)process.exit(0);
 await espera(INTERVALO);
}})();

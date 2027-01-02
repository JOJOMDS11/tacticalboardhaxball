// gerar-latest.mjs — THOR gera o latest a partir da base do Claude.
// Causa do bug (01/01/2027): nao existia gerador na VPS (sem timer,
// sem publicar-lab), entao o latest ficava preso na V31.
// Uso: node thor-human-review/server/gerar-latest.mjs [versao]
// Sem versao: pega a maior vNN de public/hbr2-desafio e soma 1 (min 32).
import {readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const raiz=join(dirname(fileURLToPath(import.meta.url)),'..','..');
const base=readFileSync(join(raiz,'templates/desafio-base.html'),'utf8');
const atual=readFileSync(join(raiz,'public/hbr2-desafio/latest.html'),'utf8');
// camada THOR = tudo depois do fim da base no latest atual
const marca='<script>\n/* THOR cria/desenha de verdade';
const i=atual.indexOf(marca);
if(i<0){console.error('ERRO: camada THOR nao achada no latest atual');process.exit(1)}
const camada=atual.slice(i);
// edicoes inline da inteligencia (cria/desenha), com prova de cada uma
const edits=[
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
let html=base;
for(const [de,para] of edits){
  const n=html.split(de).length-1;
  if(n===0){console.error('ERRO: trecho nao achado na base:',de.slice(0,60));process.exit(1)}
  html=html.split(de).join(para);
  console.log('edit ok x'+n+':',de.slice(0,50));
}
if(!html.endsWith('\n'))html+='\n';
// versao
let v=parseInt(process.argv[2]||'0',10);
if(!v){
  const vs=readdirSync(join(raiz,'public/hbr2-desafio'))
    .map(f=>(f.match(/-v(\d+)\.html$/)||[])[1]).filter(Boolean).map(Number);
  v=Math.max(31,...vs)+1;
}
const hoje=new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
const nome=`${hoje}-v${v}.html`;
const selo=`\n<!-- THOR gerou latest v${v} em ${hoje} a partir de templates/desafio-base.html (Claude exato) + camada THOR -->\n<script>window.THOR_LATEST_VERSAO=${v};document.title='THOR latest v${v} · JOJO Haxball';</script>\n`;
const gerado=html+camada+selo;
// provas antes de gravar
for(const m of ['thorSolveDesafio','THOR, cria essa jogada','Voltar para Modelos','patch2209'])
  if(!gerado.includes(m)){console.error('ERRO: marcador faltando',m);process.exit(1)}
if(gerado.includes('thorToggle2010')&&!gerado.includes('patch2209css')){console.error('ERRO toggle');process.exit(1)}
writeFileSync(join(raiz,'public/hbr2-desafio',nome),gerado);
writeFileSync(join(raiz,'public/hbr2-desafio/latest.html'),gerado);
// versions.json: mescla com o existente, latest aponta pra v nova
const vp=join(raiz,'public/hbr2-desafio/versions.json');
let reg={versions:[]};
if(existsSync(vp)){try{reg=JSON.parse(readFileSync(vp,'utf8'))}catch(_){}}
if(!Array.isArray(reg.versions))reg.versions=[];
reg.versions=reg.versions.filter(x=>x&&x.version!==v);
reg.versions.push({version:v,file:nome,date:hoje,base:'templates/desafio-base.html'});
reg.versions.sort((a,b)=>a.version-b.version);
reg.latest={version:v,file:nome,url:'/hbr2-desafio/latest.html'};
writeFileSync(vp,JSON.stringify(reg,null,1)+'\n');
console.log(`GERADO v${v}: public/hbr2-desafio/${nome} + latest.html + versions.json (${gerado.length} bytes)`);

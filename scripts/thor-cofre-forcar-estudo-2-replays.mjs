// Forca estudo AGORA (jojos 29/12): ve 2 replays reais da memoria,
// pega 3 jogadas reais pro cofre (uma jogada cada, sem A/B, ate 30s),
// posta em /cofre/estudo e forca as 3 duvidas. Nunca bifurcacao/
// desafio/avaliacao, nunca cena reconstruida. Streaming: nao carrega
// os 211MB de uma vez; para quando ja tem 3 de 2 replays distintos.
import fs from 'node:fs';
import readline from 'node:readline';
import crypto from 'node:crypto';
const env={};
for(const l of fs.readFileSync('/opt/jojo-hbr2-agent/thor-schedule.env','utf8').split(/\n/)){
  const i=l.indexOf('='); if(i>0&&!l.trim().startsWith('#'))
    env[l.slice(0,i).trim()]=l.slice(i+1).trim().replace(/^["']|["']$/g,'');}
const base=(env.THOR_API_BASE||'https://haxballboard.netlify.app/api/thor-review').replace(/\/$/,'');
let cookie='';
async function req(p,body){const r=await fetch(base+p,{method:body?'POST':'GET',
  headers:{'Content-Type':'application/json',Cookie:cookie},
  body:body?JSON.stringify(body):undefined});
  const sc=r.headers.get('set-cookie'); if(sc)cookie=sc.split(';')[0];
  const t=await r.text(); let j={}; try{j=JSON.parse(t)}catch{}
  return {status:r.status,j};}
const login=await req('/login',{slot:'1',password:env.THOR_OWNER_PASSWORD||''});
if(login.status!==200){console.log('RESUMO: FALHOU login HTTP='+login.status);process.exit(1);}
const antes=await req('/cofre/duvidas/forcar',{});
console.log('duvidas antes:',antes.j.duvidas?.length??0);
const fin=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(+v);
const coord=o=>Array.isArray(o)&&fin(o[0])&&fin(o[1])?{x:+o[0],y:+o[1]}
  :o&&fin(o.x)&&fin(o.y)?{x:+o.x,y:+o.y}:null;
function parseRow(row){
  const samples=Array.isArray(row.stateSamples)?row.stateSamples:[];
  const hax=samples.some(s=>String(s?.carrierTeam)==='2'||
    (s.players||[]).some(p=>String(Array.isArray(p)?p[2]:p?.team)==='2'));
  const team=v=>{const t=String(v??'').toLowerCase();
    if(['red','vermelho'].includes(t))return'red';
    if(['blue','azul'].includes(t))return'blue';
    if(hax)return t==='1'?'red':t==='2'?'blue':null;
    return t==='0'?'red':t==='1'?'blue':null;};
  return samples.map(s=>{const ball=coord(s.ball);
    const tick=fin(s.tick)?+s.tick:fin(s.frame)?+s.frame:null;
    const slot={red:0,blue:0},seen=new Set(),players=[];
    for(const p of s.players||[]){const c=coord(p);
      const tm=team(Array.isArray(p)?p[2]:p?.team); if(!c||!tm)continue;
      let id=Array.isArray(p)?p[3]:(p.id??p.playerId??p.name);
      if(id==null||id==='')id='slot-'+tm+'-'+slot[tm]; slot[tm]++;
      const k=tm+':'+id; if(seen.has(k))continue; seen.add(k);
      players.push({id:String(id),team:tm,x:c.x,y:c.y});}
    return {tick,ball,players,carrierTeam:team(s.carrierTeam),
      carrier:s.carrier??s.carrierId??null};})
    .filter(s=>s.tick!==null&&s.ball&&s.players.length>=6);
}
function rolesOf(win){const acc=new Map();
  for(const s of win)for(const p of s.players){const k=p.team+':'+p.id;
    const a=acc.get(k)||{team:p.team,id:p.id,sum:0,n:0};
    a.sum+=p.x;a.n++;acc.set(k,a);}
  const roles=new Map();
  for(const tm of['red','blue']){const list=[...acc.values()].filter(a=>a.team===tm)
    .sort((a,b)=>(tm==='red'?a.sum/a.n-b.sum/a.n:b.sum/b.n-a.sum/a.n));
    ['GK','VL','PV'].forEach((r,i)=>{if(list[i])roles.set(tm+':'+list[i].id,r);});}
  return roles;}
function janela(row,parsed,decIdx){
  const dec=parsed[decIdx]; if(!dec)return null;
  const win=parsed.filter(s=>s.tick>=dec.tick-360&&s.tick<=dec.tick+600);
  if(win.length<20)return null;
  const dur=(win.at(-1).tick-win[0].tick)/60;
  if(dur<4||dur>30)return null;
  const roles=rolesOf(win);
  const porTime={red:new Set(),blue:new Set()};
  win.forEach(s=>s.players.forEach(p=>porTime[p.team].add(p.id)));
  if(porTime.red.size<3||porTime.blue.size<3)return null;
  let frames=win.map(s=>({tick:s.tick,ball:[r1(s.ball.x),r1(s.ball.y)],
    players:s.players.slice(0,6).map(p=>[p.id,p.team,
      roles.get(p.team+':'+p.id)||'VL',r1(p.x),r1(p.y)])}));
  while(frames.length>600)frames=frames.filter((_,i)=>i%2===0||i===frames.length-1);
  const focal=[...dec.players].sort((a,b)=>
    Math.hypot(a.x-dec.ball.x,a.y-dec.ball.y)-
    Math.hypot(b.x-dec.ball.x,b.y-dec.ball.y))[0];
  const cat=!dec.carrierTeam?'sem_bola'
    :focal.team===dec.carrierTeam?'com_bola':'defensiva';
  const gol=win.some(s=>Math.abs(s.ball.x)>=545&&Math.abs(s.ball.y)<=85);
  const carrierMove=win.filter(s=>s.carrierTeam).length;
  const tema=cat==='com_bola'&&carrierMove>win.length/3
    ?'se o drible/continuar com a bola era melhor que soltar antes'
    :cat==='defensiva'?'se pressionar abre o gol ou cobrir deixa o chute livre'
    :'se a posicao sem bola fechava a linha ou chegou atrasada';
  const playId='cofre-real-'+crypto.createHash('sha256')
    .update(String(row.sourceReplayId)+':'+row.matchIndex+':'+dec.tick)
    .digest('hex').slice(0,16);
  const feat=Array.from({length:29},(_,i)=>i===0?dec.ball.x/620
    :i===1?dec.ball.y/270:i===2?focal.x/620:i===3?focal.y/270:0);
  return {entryId:playId,playId,category:cat,
    numbers:{a:feat,b:feat.map((v,i)=>i<4?v*0.98:v),
      heuristicA:0.08,heuristicB:0,
      opcoes:[['dribble'],['pass']]},
    opiniao:{preferred:'A',probabilityA:0.54},
    cena:{jogada:frames,focalId:focal.id,
      resultado:gol?'foi gol nessa jogada':'nao foi gol nessa jogada'},
    resultado:gol?'foi gol nessa jogada':'nao foi gol nessa jogada',
    temaDuvida:tema,temaPensarDia:'pensar durante o dia nessa duvida do cofre: '+tema,
    origemReplay:String(row.sourceReplayId||'memoria')};
}
const r1=v=>Math.round(v*10)/10;
const file=process.env.THOR_MEMORY_FILE||
  '/var/lib/jojo-hbr2-agent/replay-features.jsonl';
const rl=readline.createInterface({input:fs.createReadStream(file),crlfDelay:Infinity});
const escolhidas=[],replaysVistos=new Set(); let registros=0;
for await(const line of rl){
  if(!line.trim())continue; registros++;
  let row; try{row=JSON.parse(line)}catch{continue}
  const rid=String(row.sourceReplayId||('registro-'+registros));
  if(replaysVistos.size>=2&&!replaysVistos.has(rid))continue;
  const parsed=parseRow(row); if(parsed.length<40)continue;
  // pontos de decisao: mudanca de posse/carrier ou bola acelerando
  const pontos=[];
  for(let i=2;i<parsed.length-2;i++){
    if(parsed[i].carrierTeam!==parsed[i-1].carrierTeam)pontos.push(i);
    else{const v1=Math.hypot(parsed[i].ball.x-parsed[i-1].ball.x,
        parsed[i].ball.y-parsed[i-1].ball.y);
      const v0=Math.hypot(parsed[i-1].ball.x-parsed[i-2].ball.x,
        parsed[i-1].ball.y-parsed[i-2].ball.y);
      if(v1>v0*2.2&&v1>4)pontos.push(i);}}
  for(const idx of pontos){
    if(escolhidas.length>=3)break;
    if(escolhidas.some(e=>e.origemReplay===rid)&&
       replaysVistos.size<2&&escolhidas.length>=2)continue;
    const e=janela(row,parsed,idx); if(!e)continue;
    if(escolhidas.some(x=>x.playId===e.playId))continue;
    if(escolhidas.some(x=>x.category===e.category)&&pontos.length>3)continue;
    escolhidas.push(e); replaysVistos.add(rid);
    console.log('JOGADA REAL',e.category,'replay',rid.slice(0,24),
      'frames',e.cena.jogada.length,'tema:',e.temaDuvida);
  }
  if(escolhidas.length>=3&&replaysVistos.size>=2)break;
  if(registros>=60)break;
}
rl.close();
if(escolhidas.length<3){
  console.log('RESUMO: FALHOU estudo forcado achou so '+escolhidas.length+
    ' jogada(s) real(is) em '+replaysVistos.size+' replay(s), registros lidos='+registros);
  process.exit(1);}
const post=await req('/cofre/estudo',{entries:escolhidas});
console.log('POST /cofre/estudo HTTP',post.status,JSON.stringify(post.j).slice(0,400));
if(post.j.versaoCofre!=='jogada-real-v2')
  console.log('AVISO: servidor sem versaoCofre jogada-real-v2 = core novo ainda nao publicou (falta commit GitHub + Published + Ctrl+F5); unzip na VPS nao atualiza a API do Netlify.');
// Leitura imediata do store pode vir atrasada: tenta de novo algumas
// vezes antes de declarar duvidas=0.
let depois=await req('/cofre/duvidas/forcar',{});
for(let i=0;i<5&&(depois.j.duvidas||[]).length<3;i++){
  await new Promise(r=>setTimeout(r,3000));
  depois=await req('/cofre/duvidas/forcar',{});
  console.log('retry duvidas',i+1,'=',(depois.j.duvidas||[]).length,
    'diagnostico',JSON.stringify(depois.j.diagnostico||null));}
const duv=depois.j.duvidas||[];
for(const e of duv)console.log('DUVIDA',e.category,'frames',
  e.cena?.jogada?.length||0,'duracao',e.duracaoSeg,'s |',e.duvidaMotivo);
console.log('RESUMO: estudo forcado viu '+replaysVistos.size+
  ' replays, pegou '+escolhidas.length+' jogadas reais, duvidas='+
  duv.length+' duvidasAgora='+(post.j.duvidasAgora??'sem dados')+
  ' comCenaReal='+(post.j.comCenaReal??'sem dados')+
  ' versaoCofre='+(depois.j.versaoCofre||post.j.versaoCofre||'AUSENTE-falta-Published')+
  ' HTTP='+depois.status+
  (duv.length>=3?' OK assistir em Modelos'
   :post.j.duvidasAgora>=3?' jogada gravada e duvida existe no servidor; leitura atrasada, abre Modelos Ctrl+F5'
   :' FALHOU completar 3 - cola o diagnostico acima'));

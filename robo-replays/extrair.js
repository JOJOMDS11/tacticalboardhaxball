// uso avulso: node extrair.js replay.hbr2
const {Replay}=require("node-haxball")();
const fs=require("fs");

const ehX3=n=>{const s=n.normalize("NFKC").toLowerCase();return s.includes("bazinga")&&/futsal\s*[x×✘]\s*3(?!\d)/.test(s)};

// devolve {estadios, partidas, frames} só com os momentos 3x3 no Bazinga x3
function extrair(bytes){return new Promise((ok,erro)=>{
 const partidas=[],frames=[],estadios=new Set();let m=null,r,timer;
 const f=v=>+v.toFixed(2);
 const fechar=()=>{if(m&&m.ticks)partidas.push(m);m=null};
 const abrir=()=>{fechar();const e=r.state.stadium.name;estadios.add(e);m={estadio:e,ticks:0,placar:[0,0]}};
 r=Replay.read(bytes,{
  onGameStart:abrir,
  onGameStop:fechar,
  onTeamGoal:()=>{const g=r.gameState;if(m&&g)m.placar=[g.redScore,g.blueScore]},
  onGameTick:()=>{
   const g=r.gameState;if(!g||g.pauseGameTickCounter>0)return;
   if(!m)abrir();
   if(!ehX3(m.estadio))return;
   const on=r.state.players.filter(p=>p.team.id&&p.disc);
   if(on.filter(p=>p.team.id===1).length!==3||on.length!==6)return;
   m.ticks++;
   const b=g.physicsState.discs[0];
   frames.push({partida:partidas.length,frame:r.getCurrentFrameNo(),bola:[f(b.pos.x),f(b.pos.y),f(b.speed.x),f(b.speed.y)],
    p:on.map(p=>({id:p.id,t:p.team.id,s:[f(p.disc.pos.x),f(p.disc.pos.y),f(p.disc.speed.x),f(p.disc.speed.y)],input:p.input}))});
  }
 },{requestAnimationFrame:cb=>setImmediate(()=>cb(performance.now())),cancelAnimationFrame:clearImmediate});
 r.onEnd=()=>{clearTimeout(timer);fechar();r.destroy();ok({estadios:[...estadios],partidas,frames})};
 timer=setTimeout(()=>{r.destroy();erro(new Error("tempo esgotado lendo replay"))},180000);
 r.setSpeed(2000);
})}
module.exports={extrair,ehX3};

if(require.main===module)extrair(new Uint8Array(fs.readFileSync(process.argv[2])))
 .then(x=>{console.log({estadios:x.estadios,partidas:x.partidas,frames3x3:x.frames.length});process.exit(0)});

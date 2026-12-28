// uso avulso: node extrair.js replay.hbr2
let Replay;try{({Replay}=require("node-haxball")())}catch{Replay=null}
const fs=require("fs");

// Aceita por dimensões + física + jogadores, NÃO pelo nome do mapa.
// BAZINGA.hbs: 620x270, fundo 550x240, bola r6.25/bCoef0.4, jogador r15.
const perto=(v,e,t=0.011)=>Number.isFinite(Number(v))&&Math.abs(Number(v)-e)<=t;
const ehX3=(stadium,ballDisc,playerDisc)=>{
 if(!stadium||typeof stadium!=="object")return false;
 if(!perto(stadium.width,620,0.01)||!perto(stadium.height,270,0.01))return false;
 const bg=stadium.bg||{};
 if(bg.width!=null&&!perto(bg.width,550,0.01))return false;
 if(bg.height!=null&&!perto(bg.height,240,0.01))return false;
 const bp=stadium.ballPhysics||{},pp=stadium.playerPhysics||{};
 const checks=[
  [bp.radius??ballDisc?.radius,6.25],[bp.bCoef??ballDisc?.bCoef,0.4],
  [bp.damping,0.99],[bp.invMass,1.5],
  [pp.radius??playerDisc?.radius,15],[pp.bCoef,0],
  [pp.acceleration,0.11],[pp.kickingAcceleration,0.083],[pp.kickStrength,5],
 ].filter(([v])=>v!=null);
 // Física provada: >=2 parâmetros presentes e todos batendo.
 return checks.length>=2&&checks.every(([v,e])=>perto(v,e,0.0011));
};

// devolve {estadios, partidas, frames} só com os momentos 3x3 no Bazinga x3
function extrair(bytes){if(!Replay)throw new Error("node-haxball ausente");return new Promise((ok,erro)=>{
 const partidas=[],frames=[],estadios=new Set();let m=null,r,timer;
 const f=v=>+v.toFixed(2);
 const fechar=()=>{if(m&&m.ticks)partidas.push(m);m=null};
 const abrir=()=>{fechar();const st=r.state.stadium;estadios.add(st.name);m={estadio:st.name,stadium:st,ticks:0,placar:[0,0]}};
 r=Replay.read(bytes,{
  onGameStart:abrir,
  onGameStop:fechar,
  onTeamGoal:()=>{const g=r.gameState;if(m&&g)m.placar=[g.redScore,g.blueScore]},
  onGameTick:()=>{
   const g=r.gameState;if(!g||g.pauseGameTickCounter>0)return;
   if(!m)abrir();
   const on=r.state.players.filter(p=>p.team.id&&p.disc);
   if(on.filter(p=>p.team.id===1).length!==3||on.filter(p=>p.team.id===2).length!==3)return;
   const b=g.physicsState.discs[0];
   if(!ehX3(m.stadium,b,on[0]?.disc))return;
   m.ticks++;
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

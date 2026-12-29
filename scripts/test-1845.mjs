import fs from 'node:fs';
import { normalizeBifurcationRoles } from '../thor-human-review/bifurcation/engine.mjs';
import { buildDailyCandidateHtml, HBR2_MODEL_SCHEMA } from '../worker/hbr2-model-cycle.mjs';
const assert=(c,m)=>{if(!c)throw new Error(m)};
const players=[
 {id:1,team:'red',role:'PV',x:-400,y:0},{id:2,team:'red',role:'PV',x:0,y:50},{id:3,team:'red',role:null,x:300,y:0},
 {id:4,team:'blue',role:null,x:400,y:0},{id:5,team:'blue',role:'PV',x:100,y:0},{id:6,team:'blue',role:'PV',x:-300,y:0}];
normalizeBifurcationRoles(players);
const roles=t=>players.filter(p=>p.team===t).map(p=>p.role).sort().join(',');
assert(roles('red')==='GK,PV,VL'&&roles('blue')==='GK,PV,VL','GK VL PV por time');
assert(players[0].role==='GK'&&players[2].role==='PV'&&players[3].role==='GK'&&players[5].role==='PV','posicao manda');
const ok=[{id:'a',team:'red',role:'PV',x:-400,y:0},{id:'b',team:'red',role:'GK',x:300,y:0},{id:'c',team:'red',role:'VL',x:0,y:0},
 {id:'d',team:'blue',role:'GK',x:400,y:0},{id:'e',team:'blue',role:'VL',x:0,y:0},{id:'f',team:'blue',role:'PV',x:-300,y:0}];
normalizeBifurcationRoles(ok);
assert(ok[0].role==='PV'&&ok[1].role==='GK','conjunto valido preservado');
const tpl=new URL('../templates/desafio-base.html',import.meta.url);
if(fs.existsSync(tpl)){
  const template=fs.readFileSync(tpl,'utf8');
  const candidate={schema:HBR2_MODEL_SCHEMA,status:'candidate',date:'2026-12-29',modelId:'teste-1845',generatorKnowledge:{motifs:{}}};
  const html=buildDailyCandidateHtml(template,candidate,99,'https://api.exemplo',{},{source:'teste'});
  assert(html.includes("get('api')||window.HBR2_DAILY_API_BASE__||"),'api fallback lab');
  assert(html.includes('LABORATÓRIO PRIVADO V99'),'banner lab');
}
console.log('test-1845 OK bifurcacao-gk-vl-pv focal lab-api-html-base');

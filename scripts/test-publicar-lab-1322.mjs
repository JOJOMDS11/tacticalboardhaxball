import fs from 'node:fs';
import { buildDailyCandidateHtml, HBR2_MODEL_SCHEMA } from '../worker/hbr2-model-cycle.mjs';
const candidate={schema:HBR2_MODEL_SCHEMA,status:'candidate',date:'2026-12-29',
 modelId:'teste-1322',comparedTo:null,approvalEligible:false,
 generatorKnowledge:{motifs:{}}};
for(const f of ['templates/desafio-base.html','public/desafio-v13.html']){
 const html=buildDailyCandidateHtml(fs.readFileSync(f,'utf8'),candidate,9,'https://exemplo.invalid',null,{source:f});
 for(const must of ['hbr2-playtest/scenario','HBR2_PLAYTEST','playtest sem ranking','hbr2NewPlaytestScenario'])
  if(!html.includes(must)) throw new Error(f+' sem '+must);
 if(html.includes("throw new Error('sem identidade')")) throw new Error(f+' login playtest nao removido');
 if(html.includes("challenge/infinite/scenario")) throw new Error(f+' endpoint infinito sobrou no lab');
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 scripts.forEach(s=>new Function(s));
 console.log('OK build lab',f,scripts.length,'scripts');
}
console.log('RESUMO: publicar-lab-1322 OK remover-login-playtest base-memoria-engatilhado');

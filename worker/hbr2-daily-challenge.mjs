#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  generateDailyScenarios,
  generateInfiniteScenarioForAccount,
  validateScenarioArtifact,
  HBR2_CHALLENGE_ENGINE_VERSION
} from './hbr2-challenge-engine.mjs';

const HERE=path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR=path.resolve(process.env.HBR2_AGENT_DATA_DIR||'/var/lib/jojo-hbr2-agent');
const ROOT=path.join(DATA_DIR,'challenges');
const DAILY_DIR=path.join(ROOT,'daily');
const DRAFT_DIR=path.join(ROOT,'drafts');
const INFINITE_DIR=path.join(ROOT,'infinite');
const CLOCK_FILE=path.join(DATA_DIR,'learning-clock.json');
const REGISTRY_FILE=path.join(ROOT,'scenario-registry.json');
const INFINITE_STATE=path.join(INFINITE_DIR,'maturity.json');
const ZONE='America/Sao_Paulo';
const LEARNING_HOURS=48;
const MATURITY_DAYS=30;
const MAX_MEMORY_MB=Number(process.env.HBR2_CHALLENGE_MAX_RSS_MB||180);
const MAX_GENERATION_MINUTES=Number(process.env.HBR2_CHALLENGE_MAX_MINUTES||15);

const log=(level,message,details)=>console.log('['+new Date().toISOString()+'] ['+level+'] '+message+(details?' '+JSON.stringify(details):''));
async function readJson(file,fallback){try{return JSON.parse(await fs.readFile(file,'utf8'))}catch(e){if(e.code==='ENOENT')return fallback;throw new Error('JSON inválido em '+file+': '+e.message)}}
async function writeAtomic(file,value){
  await fs.mkdir(path.dirname(file),{recursive:true,mode:0o750});
  const temp=file+'.'+process.pid+'.tmp';
  const handle=await fs.open(temp,'w',0o640);
  try{await handle.writeFile(JSON.stringify(value,null,2)+'\n');await handle.sync()}finally{await handle.close()}
  await fs.rename(temp,file);
}
function dateInSaoPaulo(ms=Date.now()){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(ms));
  const v=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return v.year+'-'+v.month+'-'+v.day;
}
function addDate(date,days){
  const [y,m,d]=date.split('-').map(Number);
  const value=new Date(Date.UTC(y,m-1,d+days));
  return value.toISOString().slice(0,10);
}
function parseDateArgs(args){
  const i=args.indexOf('--date');
  return i>=0?args[i+1]:null;
}
async function ensureLearningClock(){
  let clock=await readJson(CLOCK_FILE,null);
  if(!clock){
    const configured=process.env.HBR2_LEARNING_STARTED_AT;
    const start=configured?Date.parse(configured):Date.now();
    if(!Number.isFinite(start))throw new Error('HBR2_LEARNING_STARTED_AT não é uma data ISO válida.');
    clock={schemaVersion:1,timezone:ZONE,learningStartedAt:new Date(start).toISOString(),initialLearningUntil:new Date(start+LEARNING_HOURS*3600000).toISOString(),durationHours:LEARNING_HOURS,createdBy:'hbr2-daily-challenge'};
    await writeAtomic(CLOCK_FILE,clock);
    log('WARN','Relógio persistente das 48h inicializado; não será reiniciado em reinícios futuros',{learningStartedAt:clock.learningStartedAt,initialLearningUntil:clock.initialLearningUntil});
  }
  const until=Date.parse(clock.initialLearningUntil);
  if(!Number.isFinite(until))throw new Error('Relógio de aprendizagem corrompido.');
  let maturity=await readJson(INFINITE_STATE,null);
  if(!maturity) {
    maturity={schemaVersion:1,startedAt:clock.learningStartedAt,targetMaturityDays:MATURITY_DAYS,servedScenarios:0,validatedScenarios:0,publicReady:false,readinessNote:'A maturação é contada a partir do início persistente da missão; a liberação pública exige auditoria separada.'};
    await writeAtomic(INFINITE_STATE,maturity);
  }
  return {...clock,eligibleAt:clock.initialLearningUntil,learningComplete:Date.now()>=until};
}
function registryVector(s){
  return [...s.a,...s.d,s.b].flatMap(p=>[Number((p.x/620).toFixed(3)),Number((p.y/270).toFixed(3))]);
}
async function prepare(dateOverride){
  const started=Date.now();
  const clock=await ensureLearningClock();
  const targetDate=dateOverride||addDate(dateInSaoPaulo(),1);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(targetDate))throw new Error('Data de preparação inválida; use YYYY-MM-DD.');
  await fs.mkdir(DRAFT_DIR,{recursive:true,mode:0o750});
  await fs.mkdir(DAILY_DIR,{recursive:true,mode:0o750});
  const draftPath=path.join(DRAFT_DIR,targetDate+'.json');
  const existing=await readJson(draftPath,null);
  if(existing?.scenarioCount===5&&validateScenarioArtifact(existing)){
    log('INFO','Pacote de rascunho já existe e passou na validação; operação idempotente',{date:targetDate,scenarios:5});
    return existing;
  }
  const registry=await readJson(REGISTRY_FILE,{schemaVersion:1,scenarios:[]});
  const knowledge=await readJson(path.join(DATA_DIR,'tactical-knowledge.json'),{});
  const technicalModel=await readJson(path.join(DATA_DIR,'neural','technical-model.json'),null);
  const technicalLibrary=await readJson(path.join(DATA_DIR,'neural','technique-library.json'),{});
  const technicalReport=await readJson(path.join(DATA_DIR,'neural','technique-report.json'),null);
  const memoryMb=process.memoryUsage().rss/1048576;
  if(memoryMb>MAX_MEMORY_MB)throw new Error('RSS acima do limite seguro do gerador ('+memoryMb.toFixed(1)+' MiB).');
  const remainingMs=MAX_GENERATION_MINUTES*60*1000-(Date.now()-started);
  const budgetMs=Math.max(100,Math.min(450,Math.floor(remainingMs/10)));
  const generated=await generateDailyScenarios({
    date:targetDate,
    seed:'JOJO-HBR2-DAILY-'+targetDate+'-'+crypto.randomUUID(),
    used:registry.scenarios,
    knowledge,
    technicalModel,
    technicalLibrary,
    technicalReport,
    budgetMs,
    maxCandidates:6,
    totalBudgetMs:MAX_GENERATION_MINUTES*60*1000
  });
  const motifs=knowledge.motifs||knowledge.concepts||{};
  const bundle={
    ...generated,
    schemaVersion:2,
    date:targetDate,
    timezone:ZONE,
    preparedAt:new Date().toISOString(),
    publishAt:targetDate+'T00:00:00-03:00',
    initialLearning:{startedAt:clock.learningStartedAt,eligibleAt:clock.initialLearningUntil,completeAtPreparation:clock.learningComplete},
    generator:{name:'JOJO HBR2 dynamic challenge engine',version:HBR2_CHALLENGE_ENGINE_VERSION,goalSolver:'same inline Bazinga v10 physics; defenders and goalkeeper active',technicalModelVersion:technicalModel?.version||null,technicalReadiness:technicalReport?.readiness||'not_loaded',technicalTargetAccuracy:0.8,technicalAccuracy:technicalReport?.validation?.accuracy??null,technicalAchieved80:technicalReport?.achieved80===true},
    technicalLearningEvidence:{version:technicalModel?.version||null,status:technicalReport?.status||'not_loaded',readiness:technicalReport?.readiness||'not_loaded',targetAccuracy:0.8,validationAccuracy:technicalReport?.validation?.accuracy??null,validationBalancedAccuracy:technicalReport?.validation?.balancedAccuracy??null,achieved80:technicalReport?.achieved80===true,distinctMatches:technicalReport?.distinctMatches||0,focus:technicalReport?.note||'Sem relatório técnico; manter exploração sem favorecer uma técnica.'},
    learningEvidence:{
      sourceReplayCount:Number(knowledge.sourceReplayCount)||0,
      acceptedMatchCount:Number(knowledge.acceptedMatchCount)||0,
      motifCounts:motifs,
      note:'Métricas da aprendizagem são contexto tático; não substituem a prova física por cenário.'
    }
  };
  if(generated.ok&&validateScenarioArtifact(bundle)){
    await writeAtomic(draftPath,bundle);
    log('INFO','Rascunho diário gerado e validado',{date:targetDate,scenarios:5,originalSynthetic:5,adapted:0,elapsedMs:Date.now()-started,path:draftPath});
    return bundle;
  }
  const rejected={schemaVersion:1,date:targetDate,createdAt:new Date().toISOString(),status:'rejected',required:5,generated:generated.scenarios?.length||0,failures:generated.failures||[],reason:'Não completar cinco cenários com gol confirmado; nenhum pacote parcial será publicado.'};
  await writeAtomic(path.join(DRAFT_DIR,targetDate+'.rejected.json'),rejected);
  log('ERROR','Geração incompleta: nenhum desafio foi publicado',{date:targetDate,generated:rejected.generated,failures:rejected.failures});
  process.exitCode=2;
  return rejected;
}
async function publish(dateOverride){
  const date=dateOverride||dateInSaoPaulo();
  const clock=await ensureLearningClock();
  if(!clock.learningComplete){
    log('WARN','Publicação bloqueada pela fase inicial de aprendizagem de 48h',{date,eligibleAt:clock.initialLearningUntil});
    return {ok:false,status:'blocked_initial_learning',eligibleAt:clock.initialLearningUntil};
  }
  const draftPath=path.join(DRAFT_DIR,date+'.json');
  const bundle=await readJson(draftPath,null);
  if(!validateScenarioArtifact(bundle)){
    log('ERROR','Pacote diário ausente, incompleto ou sem prova de gol; não publicado',{date,draftPath});
    return {ok:false,status:'no_valid_draft'};
  }
  const target=path.join(DAILY_DIR,date+'.json');
  const existing=await readJson(target,null);
  if(existing&&validateScenarioArtifact(existing)){
    log('INFO','Dia já publicado; sem duplicar a publicação',{date,path:target});
    return {ok:true,status:'already_published',path:target};
  }
  const published={...bundle,publishedAt:new Date().toISOString(),publicationStatus:'validated_local_artifact'};
  await writeAtomic(target,published);
  const registry=await readJson(REGISTRY_FILE,{schemaVersion:1,scenarios:[]});
  for(const scenario of published.scenarios){
    if(!registry.scenarios.some(item=>item.fingerprint===scenario.fingerprint)){
      registry.scenarios.push({fingerprint:scenario.fingerprint,category:scenario.category,vector:registryVector(scenario.s)});
    }
  }
  registry.updatedAt=new Date().toISOString();
  await writeAtomic(REGISTRY_FILE,registry);
  await writeAtomic(path.join(DAILY_DIR,'latest.json'),published);
  log('INFO','Pacote diário publicado localmente com cinco cenários aprovados',{date,path:target,scenarios:5});
  return {ok:true,status:'published',path:target,scenarios:5};
}
async function infinite(accountHash){
  if(!/^[a-f0-9]{64}$/i.test(accountHash||''))throw new Error('Informe --account-hash com SHA-256 hexadecimal da conta; nunca use e-mail, nick ou ID Google bruto.');
  const accountDir=path.join(INFINITE_DIR,'accounts');
  const historyPath=path.join(accountDir,accountHash.toLowerCase()+'.json');
  const history=await readJson(historyPath,{schemaVersion:1,accountHash,scenarios:[]});
  const registry=await readJson(REGISTRY_FILE,{schemaVersion:1,scenarios:[]});
  const knowledge=await readJson(path.join(DATA_DIR,'tactical-knowledge.json'),{});
  const technicalModel=await readJson(path.join(DATA_DIR,'neural','technical-model.json'),null);
  const technicalLibrary=await readJson(path.join(DATA_DIR,'neural','technique-library.json'),{});
  const technicalReport=await readJson(path.join(DATA_DIR,'neural','technique-report.json'),null);
  const combinedHistory=[...registry.scenarios,...history.scenarios];
  const result=await generateInfiniteScenarioForAccount({history:combinedHistory,knowledge,technicalModel,technicalLibrary,technicalReport,seed:crypto.randomUUID(),budgetMs:900,maxCandidates:40});
  if(!result.ok){
    log('WARN','Cenário do Infinito rejeitado pelo simulador; não entregue',{reason:result.reason});
    return result;
  }
  const scenario=result.scenario;
  const entry=result.historyEntry;
  history.scenarios.push({...entry,fingerprint:scenario.fingerprint,scenarioId:scenario.id,servedAt:new Date().toISOString()});
  history.updatedAt=new Date().toISOString();
  await writeAtomic(historyPath,history);
  if(!registry.scenarios.some(item=>item.fingerprint===scenario.fingerprint)) {
    registry.scenarios.push({...entry,fingerprint:scenario.fingerprint});
    registry.updatedAt=new Date().toISOString();
    await writeAtomic(REGISTRY_FILE,registry);
  }
  const outbox=path.join(INFINITE_DIR,'outbox',scenario.id+'.json');
  await writeAtomic(outbox,{schemaVersion:1,createdAt:new Date().toISOString(),accountHash,scenario});
  let maturity=await readJson(INFINITE_STATE,null);
  if(!maturity){
    maturity={schemaVersion:1,startedAt:new Date().toISOString(),targetMaturityDays:MATURITY_DAYS,servedScenarios:0,validatedScenarios:0,publicReady:false};
  }
  maturity.servedScenarios++;
  maturity.validatedScenarios++;
  maturity.updatedAt=new Date().toISOString();
  maturity.publicReady=false;
  maturity.readinessNote='Não habilitar automaticamente: exige 30 dias e auditoria de variedade, anti-repetição, persistência e carga.';
  await writeAtomic(INFINITE_STATE,maturity);
  log('INFO','Cenário infinito criado, validado e registrado no histórico pseudonimizado da conta',{scenarioId:scenario.id,accountHistoryCount:history.scenarios.length,path:outbox});
  return {ok:true,scenarioPath:outbox,scenario};
}
async function status(){
  const clock=await ensureLearningClock();
  const today=dateInSaoPaulo();
  const daily=await readJson(path.join(DAILY_DIR,today+'.json'),null);
  const draft=await readJson(path.join(DRAFT_DIR,addDate(today,1)+'.json'),null);
  const maturity=await readJson(INFINITE_STATE,null);
  const ageDays=maturity?(Date.now()-Date.parse(maturity.startedAt))/86400000:0;
  log('INFO','Status HBR2 Desafios',{
    timezone:ZONE,learningStartedAt:clock.learningStartedAt,initialLearningUntil:clock.initialLearningUntil,learningComplete:clock.learningComplete,
    today,publishedToday:validateScenarioArtifact(daily),nextDayDraftReady:validateScenarioArtifact(draft),
    infiniteStarted:Boolean(maturity),infiniteAgeDays:Number(ageDays.toFixed(2)),infiniteTargetDays:MATURITY_DAYS,
    infinitePublicReady:false
  });
}
async function main(){
  const [command,...args]=process.argv.slice(2);
  if(command==='prepare')await prepare(parseDateArgs(args));
  else if(command==='publish')await publish(parseDateArgs(args));
  else if(command==='infinite'){
    const i=args.indexOf('--account-hash');
    await infinite(i>=0?args[i+1]:null);
  }
  else if(command==='status'||!command)await status();
  else if(command==='init-clock')await ensureLearningClock();
  else throw new Error('Uso: hbr2-daily-challenge.mjs prepare|publish|infinite --account-hash SHA256|status|init-clock [--date YYYY-MM-DD]');
}
main().catch(error=>{log('ERROR','Falha no ciclo de desafios HBR2',{error:error.message});process.exitCode=1});

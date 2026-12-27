import { BIF_PHYSICS_REFERENCE } from "./bif-stepper.mjs";
import { simulateBifCandidate } from "./bif-simulator.mjs";
import { publishDailyBifurcations, validateBifCandidate } from "./bif-generator.mjs";

/**
 * Daily orchestration boundary. stateProvider must supply states sampled from
 * the installed THOR policy/engine; synthetic or hand-authored states are refused.
 * No daily file is written unless the complete 3/1/1 quota validates.
 */
export async function generateDailyBifurcationSet({
  stateProvider,controller,store,date,random=Math.random,repetitions=100,maxFrames=480,
  engineVersion,attackTeam="red"
}={}){
  if(typeof stateProvider!=="function")throw new TypeError("installed_thor_state_provider_required");
  if(!store||typeof store.putDailySet!=="function")throw new TypeError("atomic_bif_store_required");
  if(engineVersion!==BIF_PHYSICS_REFERENCE) return {published:false,reason:"physics_version_not_verified_against_active_thor_engine",expected:BIF_PHYSICS_REFERENCE,received:engineVersion||null};
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(date||"")))throw new TypeError("valid_date_required");
  const supplied=await stateProvider({date,requiredQuota:{passing:3,off_ball:1,defense:1},maximumCandidates:20});
  if(!Array.isArray(supplied)||supplied.length<5)return {published:false,reason:"fewer_than_five_thor_state_candidates",received:Array.isArray(supplied)?supplied.length:0};
  const candidates=[],failures=[];
  for(const input of supplied.slice(0,20)){
    try{
      if(input?.provenance!=="thor_live_policy_state"||input?.autonomous!==true||input?.policySource!=="thor")
        throw new Error("state_not_produced_by_installed_thor_policy");
      if(input.engineVersion!==engineVersion)throw new Error("candidate_engine_version_mismatch");
      const candidate=await simulateBifCandidate({
        controller,initialState:input.initialState,roster:input.roster,teamObjectives:input.teamObjectives,
        category:input.category,playerId:input.playerId,alternatives:input.alternatives,
        uncertainty:input.uncertainty,featureDelta:input.featureDelta||{},thorPrediction:input.thorPrediction||null,seed:input.seed,
        repetitions,maxFrames,attackTeam,engineVersion,modelVersion:input.modelVersion
      });
      const validation=validateBifCandidate(candidate);
      if(!validation.ok)throw new Error(validation.errors.join(","));
      candidates.push(candidate);
    }catch(error){
      failures.push({candidateId:String(input?.id||input?.playerId||"unknown"),reason:String(error.message||error).slice(0,200)});
    }
  }
  const result=await publishDailyBifurcations(store,candidates,{date,random});
  if(!result.published)return {...result,validCandidates:candidates.length,failures};
  return {...result,validCandidates:candidates.length,failures};
}

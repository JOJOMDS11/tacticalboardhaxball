import { randomUUID } from "node:crypto";
import { BIF_PHYSICS_REFERENCE, runBifBranchAsync } from "./bif-stepper.mjs";

function clone(value){return JSON.parse(JSON.stringify(value));}
function stable(value){
  if(Array.isArray(value))return "["+value.map(stable).join(",")+"]";
  if(value&&typeof value==="object")return "{"+Object.keys(value).sort().map(key=>JSON.stringify(key)+":"+stable(value[key])).join(",")+"}";
  return JSON.stringify(value);
}
function outcome(result,attackTeam){
  const goal=result.events.find(event=>event.type==="goal");
  if(goal)return goal.scoringTeam===attackTeam?"goal_for":"goal_against";
  if(result.terminationReason==="opponent_possession")return "opponent_possession";
  return "timeout";
}
function reason(result){
  const goal=result.events.find(event=>event.type==="goal");
  if(goal)return "goal";
  if(result.terminationReason==="opponent_possession")return "opponent_possession";
  return "timeout";
}
function summarize(runs){
  const counts={goal_for:0,goal_against:0,opponent_possession:0,timeout:0};
  for(const run of runs)counts[run.outcome]=(counts[run.outcome]||0)+1;
  const mostFrequent=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0]?.[0]||"timeout";
  const representative=runs.find(run=>run.outcome===mostFrequent);
  return {outcomeCounts:counts,representativeOutcome:mostFrequent,representative};
}
function validateFork({controller,roster,playerId,alternatives}){
  if(!controller||typeof controller.decide!=="function")throw new Error("real_thor_controller_required");
  if(!Array.isArray(roster)||roster.length!==6)throw new Error("six_player_roster_required");
  const player=roster.find(item=>item.id===playerId);
  if(!player)throw new Error("fork_player_not_in_roster");
  if(!alternatives||!["A","B"].every(key=>alternatives[key]?.autonomous===true&&alternatives[key]?.policySource==="thor"&&alternatives[key]?.decision&&typeof alternatives[key].decision==="object"))
    throw new Error("two_thor_generated_autonomous_alternatives_required");
  if(stable(alternatives.A.decision)===stable(alternatives.B.decision))throw new Error("fork_alternatives_must_differ");
  if(alternatives.A.policyVersion&&alternatives.B.policyVersion&&alternatives.A.policyVersion!==alternatives.B.policyVersion)throw new Error("fork_alternatives_policy_version_mismatch");
  return player;
}

/**
 * Run paired A/B self-play with the same initial state and seed per pair.
 * The only first-frame difference is the selected player's THOR-generated alternative.
 * One representative (most frequent outcome) is retained per branch; all other runs
 * retain compact outcome/final-state evidence, not video frames.
 */
export async function simulateBifCandidate({
  controller,initialState,roster,teamObjectives,category,playerId,alternatives,
  uncertainty,featureDelta={},thorPrediction=null,seed=randomUUID(),repetitions=100,maxFrames=480,attackTeam="red",
  engineVersion,modelVersion
}){
  validateFork({controller,roster,playerId,alternatives});
  if(engineVersion!==BIF_PHYSICS_REFERENCE)throw new Error("bif_stepper_physics_version_not_verified_for_active_engine");
  if(!["passing","off_ball","defense"].includes(category))throw new TypeError("invalid_bifurcation_category");
  if(!Number.isInteger(repetitions)||repetitions<30||repetitions>100)throw new RangeError("repetitions_must_be_30_to_100");
  if(!Number.isInteger(maxFrames)||maxFrames<1||maxFrames>480)throw new RangeError("max_frames_must_be_1_to_480");
  if(!Number.isFinite(Number(uncertainty))||Number(uncertainty)<0)throw new TypeError("invalid_uncertainty");
  if(!["red","blue"].includes(attackTeam))throw new TypeError("invalid_attack_team");

  const forkPlayer=roster.find(player=>player.id===playerId);
  const forkTeam=forkPlayer.team;
  const forkIndex=roster.filter(item=>item.team===forkTeam).findIndex(item=>item.id===playerId);
  const possession=initialState.possession|| (Number.isInteger(initialState.own)?{team:"red",index:initialState.own}:null);
  if(category==="passing"&&(!possession||possession.team!==attackTeam||possession.team!==forkTeam||possession.index!==forkIndex))throw new Error("passing_fork_must_be_current_attacking_ball_carrier");
  if(category==="off_ball"&&(forkTeam!==attackTeam||(possession?.team===forkTeam&&possession.index===forkIndex)))throw new Error("off_ball_fork_must_be_attacking_non_carrier");
  if(category==="defense"&&forkTeam===attackTeam)throw new Error("defensive_fork_must_be_opponent_player");
  const branches={};
  let actualModelVersion=String(modelVersion||"");
  for(const label of ["A","B"]){
    const runs=[],representativeFramesByOutcome={};
    let firstBranchDecisions=null;
    for(let repetition=0;repetition<repetitions;repetition++){
      const runSeed=String(seed)+":"+repetition;
      const firstDecisions=await controller.decide({state:clone(initialState),roster,teamObjectives,context:{seed:runSeed,tick:0,phase:"bifurcation-fork"}});
      if(!Array.isArray(firstDecisions?.decisions)||firstDecisions.decisions.length!==6)throw new Error("thor_controller_did_not_return_six_decisions");
      const base=clone(firstDecisions.decisions);
      const modelVersions=new Set(base.map(item=>item.policyVersion));
      if(modelVersions.size!==1)throw new Error("mixed_thor_policy_versions_in_one_decision");
      const detectedVersion=[...modelVersions][0]||"unknown";
      if(alternatives.A.policyVersion&&String(alternatives.A.policyVersion)!==detectedVersion)throw new Error("fork_alternative_not_from_active_thor_policy_version");
      if(alternatives.B.policyVersion&&String(alternatives.B.policyVersion)!==detectedVersion)throw new Error("fork_alternative_not_from_active_thor_policy_version");
      if(!actualModelVersion)actualModelVersion=detectedVersion;
      else if(actualModelVersion!==detectedVersion)throw new Error("thor_policy_version_changed_during_bifurcation");
      const firstA=clone(base),firstB=clone(base);
      const indexA=firstA.findIndex(item=>item.playerId===playerId),indexB=firstB.findIndex(item=>item.playerId===playerId);
      if(indexA<0||indexB<0)throw new Error("fork_decision_missing_from_thor_roster");
      firstA[indexA].decision=clone(alternatives.A.decision);
      firstB[indexB].decision=clone(alternatives.B.decision);
      firstA[indexA].policyVersion=String(alternatives.A.policyVersion||firstA[indexA].policyVersion);
      firstB[indexB].policyVersion=String(alternatives.B.policyVersion||firstB[indexB].policyVersion);
      const first=label==="A"?firstA:firstB;
      if(repetition===0)firstBranchDecisions=clone(first);
      const result=await runBifBranchAsync(initialState,async({state,runtime,tick})=>{
        if(tick===0)return clone(first);
        const decision=await controller.decide({state,roster,teamObjectives,context:{seed:runSeed,tick,phase:"bifurcation-self-play",runtime}});
        return decision.decisions;
      },{maxFrames,attackTeam,stopOnOpponentPossession:true});
      const row={
        repetition,seed:runSeed,outcome:outcome(result,attackTeam),terminationReason:reason(result),
        frameCount:result.frames.length,finalPossession:result.runtime.possession?clone(result.runtime.possession):null,
        finalState:clone(result.state),events:clone(result.events)
      };
      runs.push(row);
      if(!representativeFramesByOutcome[row.outcome])representativeFramesByOutcome[row.outcome]=result.frames;
      await new Promise(resolve=>setImmediate(resolve));
    }
    const summary=summarize(runs);
    const representative=summary.representative;
    branches[label]={
      initialState:clone(initialState),seed:String(seed),engineVersion,modelVersion:actualModelVersion,
      decisions:firstBranchDecisions,commands:firstBranchDecisions.map(item=>({playerId:item.playerId,team:item.team,playerIndex:item.playerIndex,decision:clone(item.decision)})),
      repetitions,runs,outcomeCounts:summary.outcomeCounts,representativeOutcome:summary.representativeOutcome,
      representative:{frames:representativeFramesByOutcome[summary.representativeOutcome],events:representative.events,
        terminationReason:representative.terminationReason,frameCount:representative.frameCount},
      representativeTerminationReason:representative.terminationReason
    };
  }
  const firstA=branches.A.decisions,firstB=branches.B.decisions;
  const changed=firstA.filter((item,index)=>stable(item.decision)!==stable(firstB[index].decision));
  if(changed.length!==1||changed[0].playerId!==playerId)throw new Error("fork_must_change_exactly_one_players_decision");
  return {
    id:"bif-"+randomUUID(),category,autonomous:true,policySource:"thor",scriptedFallback:false,
    engineVersion,modelVersion:actualModelVersion,seed:String(seed),initialState:clone(initialState),
    fork:{playerId,team:forkTeam,playerIndex:forkIndex,decisionA:clone(alternatives.A.decision),decisionB:clone(alternatives.B.decision)},
    uncertainty:Number(uncertainty),featureDelta:clone(featureDelta),thorPrediction:thorPrediction&&typeof thorPrediction==="object"?clone(thorPrediction):null,repetitions,frames:maxFrames,
    terminationReason:branches.A.representativeTerminationReason,branches
  };
}

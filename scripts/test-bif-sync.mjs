import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createBifGitHubSync } from "../server/bif-sync.js";

const vote={voteId:"vote-123",scenarioId:"scenario-1",status:"confirmed",choice:"A"};
function sha(content){const b=Buffer.from(content);return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");}
function response(status,body){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}});}

test("uploads create-only and marks synced only after read-back verification",async()=>{
  let remoteContent="",marked=0,putCount=0;
  const store={listUnsyncedVotes:async()=>[vote],markVoteSynced:async()=>{marked++;return true;}};
  const fetchImpl=async(url,options={})=>{
    if(options.method==="PUT"){
      putCount++;
      const body=JSON.parse(options.body);
      remoteContent=Buffer.from(body.content,"base64").toString("utf8");
      return response(201,{content:{sha:sha(remoteContent)}});
    }
    return response(200,{sha:sha(remoteContent),content:Buffer.from(remoteContent).toString("base64")});
  };
  const sync=createBifGitHubSync({store,env:{BIF_ARCHIVE_GITHUB_REPOSITORY:"owner/private-archive",BIF_ARCHIVE_GITHUB_TOKEN:"x".repeat(40)},fetchImpl});
  const result=await sync.syncPending();
  assert.equal(result.uploaded,1);
  assert.equal(putCount,1);
  assert.equal(marked,1);
});

test("does not overwrite a conflicting private archive entry",async()=>{
  let marked=0,putCount=0;
  const store={listUnsyncedVotes:async()=>[vote],markVoteSynced:async()=>{marked++;}};
  const fetchImpl=async(url,options={})=>{
    if(options.method==="PUT"){putCount++;return response(422,{message:"already exists"});}
    const remote=JSON.stringify({voteId:"vote-123",choice:"B"})+"\n";
    return response(200,{sha:sha(remote),content:Buffer.from(remote).toString("base64")});
  };
  const sync=createBifGitHubSync({store,env:{BIF_ARCHIVE_GITHUB_REPOSITORY:"owner/private-archive",BIF_ARCHIVE_GITHUB_TOKEN:"x".repeat(40)},fetchImpl});
  const result=await sync.syncPending();
  assert.equal(result.failed,1);
  assert.equal(putCount,1);
  assert.equal(marked,0);
});

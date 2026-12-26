import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { publishNeuralArtifacts } from '../learning/hbr2-bazinga-x3/publish-to-github.mjs';

const files=['model.json','training-report.json','technical-model.json','technique-report.json','technique-library.json','challenge-scenarios.json','challenge-seeds.jsonl'];
const directory=await fs.mkdtemp(path.join(os.tmpdir(),'hbr2-publisher-'));
const oldFetch=globalThis.fetch;
const env={token:process.env.HBR2_GITHUB_TOKEN,repo:process.env.HBR2_GITHUB_REPO,branch:process.env.HBR2_GITHUB_BRANCH};
try{
  for(const file of files)await fs.writeFile(path.join(directory,file),'test:'+file);
  process.env.HBR2_GITHUB_TOKEN='unit-test-token';
  process.env.HBR2_GITHUB_REPO='JOJOMDS11/tacticalboardhaxball';
  process.env.HBR2_GITHUB_BRANCH='hbr2-learning';
  let blobNo=0,treePayload=null,commitPayload=null,refUpdates=0,conflict=false;
  globalThis.fetch=async(url,options={})=>{
    const method=options.method||'GET';
    const parsed=options.body?JSON.parse(options.body):null;
    if(url.includes('/git/ref/heads/'))return new Response(JSON.stringify({object:{sha:'parent-commit'}}),{status:200});
    if(url.endsWith('/git/commits/parent-commit'))return new Response(JSON.stringify({tree:{sha:'base-tree'}}),{status:200});
    if(url.endsWith('/git/blobs'))return new Response(JSON.stringify({sha:'blob-'+(++blobNo)}),{status:201});
    if(url.endsWith('/git/trees')){
      treePayload=parsed;
      return new Response(JSON.stringify({sha:'new-tree',truncated:false}),{status:201});
    }
    if(url.endsWith('/git/commits')){
      commitPayload=parsed;
      return new Response(JSON.stringify({sha:'new-commit'}),{status:201});
    }
    if(url.includes('/git/refs/heads/')){
      refUpdates++;
      if(conflict)return new Response(JSON.stringify({message:'Reference update failed'}),{status:422});
      return new Response(JSON.stringify({ref:'refs/heads/hbr2-learning'}),{status:200});
    }
    throw new Error('Unexpected mocked GitHub request: '+method+' '+url);
  };
  const published=await publishNeuralArtifacts(directory);
  assert.equal(published.status,'published');
  assert.equal(published.published,true);
  assert.equal(blobNo,7);
  assert.equal(treePayload.base_tree,'base-tree','publisher must pass the base tree SHA, not the parent commit SHA');
  assert.equal(treePayload.tree.length,7);
  assert.deepEqual(treePayload.tree.map(entry=>entry.path).sort(),files.map(file=>'learning/hbr2-bazinga-x3/'+file).sort());
  assert.equal(commitPayload.tree,'new-tree');
  assert.deepEqual(commitPayload.parents,['parent-commit']);
  assert.equal(refUpdates,1);

  conflict=true;refUpdates=0;
  const pending=await publishNeuralArtifacts(directory);
  assert.equal(pending.status,'pending_branch_advanced');
  assert.equal(pending.published,false);
  assert.equal(pending.localArtifactsRetained,true);
  assert.equal(refUpdates,1);
  console.log('HBR2 Neural atomic GitHub publisher checks passed.');
} finally {
  globalThis.fetch=oldFetch;
  if(env.token===undefined)delete process.env.HBR2_GITHUB_TOKEN;else process.env.HBR2_GITHUB_TOKEN=env.token;
  if(env.repo===undefined)delete process.env.HBR2_GITHUB_REPO;else process.env.HBR2_GITHUB_REPO=env.repo;
  if(env.branch===undefined)delete process.env.HBR2_GITHUB_BRANCH;else process.env.HBR2_GITHUB_BRANCH=env.branch;
  await fs.rm(directory,{recursive:true,force:true});
}

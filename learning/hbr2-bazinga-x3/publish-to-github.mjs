#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';

const API='https://api.github.com';
const DEFAULT_REPO='JOJOMDS11/tacticalboardhaxball';
const DEFAULT_BRANCH='hbr2-learning';
const PUBLISH_FILES=Object.freeze([
  'model.json',
  'training-report.json',
  'technical-model.json',
  'technique-report.json',
  'technique-library.json',
  'challenge-scenarios.json',
  'challenge-seeds.jsonl'
]);

async function githubRequest(url,token,options={}){
  const response=await fetch(url,{
    method:options.method||'GET',
    headers:{
      'Accept':'application/vnd.github+json',
      'Authorization':'Bearer '+token,
      'X-GitHub-Api-Version':'2022-11-28',
      'Content-Type':'application/json',
      'User-Agent':'JOJO-HBR2-Neural-Publisher'
    },
    body:options.body===undefined?undefined:JSON.stringify(options.body)
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok){
    const detail=String(data.message||response.statusText||'GitHub API error').slice(0,400);
    const error=new Error('GitHub API '+response.status+': '+detail);
    error.status=response.status;
    throw error;
  }
  return data;
}

export async function publishNeuralArtifacts(directory){
  const token=process.env.HBR2_GITHUB_TOKEN||process.env.GH_TOKEN||process.env.GITHUB_TOKEN||'';
  if(!token)return{status:'pending_credentials',published:false};
  const repo=process.env.HBR2_GITHUB_REPO||DEFAULT_REPO;
  const branch=process.env.HBR2_GITHUB_BRANCH||DEFAULT_BRANCH;
  const base='repos/'+repo+'/git/';
  const ref=await githubRequest(API+'/'+base+'ref/heads/'+encodeURIComponent(branch),token);
  const parentSha=ref.object?.sha;
  if(!parentSha)throw new Error('Não foi possível identificar o commit atual da branch Neural.');
  const parentCommit=await githubRequest(API+'/'+base+'commits/'+parentSha,token);
  const baseTreeSha=parentCommit.tree?.sha;
  if(!baseTreeSha)throw new Error('Não foi possível identificar a árvore base do commit Neural.');

  const tree=[];
  for(const name of PUBLISH_FILES){
    const file=path.join(directory,name);
    const bytes=await fs.readFile(file);
    const blob=await githubRequest(API+'/'+base+'blobs',token,{
      method:'POST',
      body:{content:bytes.toString('base64'),encoding:'base64'}
    });
    tree.push({path:'learning/hbr2-bazinga-x3/'+name,mode:'100644',type:'blob',sha:blob.sha});
  }
  const createdTree=await githubRequest(API+'/'+base+'trees',token,{
    method:'POST',
    body:{base_tree:baseTreeSha,tree}
  });
  if(createdTree.truncated)throw new Error('GitHub recusou árvore truncada; nada foi publicado.');
  const commit=await githubRequest(API+'/'+base+'commits',token,{
    method:'POST',
    body:{
      message:'HBR2: publish tactical and technical neural learning',
      tree:createdTree.sha,
      parents:[parentSha]
    }
  });
  try{
    await githubRequest(API+'/repos/'+repo+'/git/refs/heads/'+encodeURIComponent(branch),token,{
      method:'PATCH',body:{sha:commit.sha,force:false}
    });
  }catch(error){
    if(error.status===409||error.status===422){
      return{status:'pending_branch_advanced',published:false,localArtifactsRetained:true,reason:'A branch avançou durante a publicação; rode novamente para publicar sobre o commit atual.'};
    }
    throw error;
  }
  return{status:'published',published:true,repository:repo,branch,commit:commit.sha,files:PUBLISH_FILES};
}

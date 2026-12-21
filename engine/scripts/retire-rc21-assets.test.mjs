import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, writeFile, mkdtemp, chmod, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { targets, removedNames, keptNames, gateIds, buildPlan, validatePlan, validateSnapshot, validateRelease, execute, qualification } from './retire-rc21-assets.mjs';
import { headsRepositories, sha } from './retire-reviewed-distributions.mjs';
import { packages, validateExecution } from './retire-release-images.mjs';

const hash=n=>`sha256:${n.toString(16).padStart(64,'0')}`;
function fixture(){
  let id=1;
  const state={heads:Object.fromEntries(headsRepositories.map(r=>[r,'a'.repeat(40)])),refs:[],releases:[],packages:[]},graphs={};
  for(const t of targets){
    const versions=[];
    for(const v of [11,13,14,15,19,20,21,24,25,26]){
      const tag=`${t.repository.endsWith('/Zellij')?'v':'zellij-v'}0.2.0-rc.${v}`;
      const names=v===21?[...removedNames,...keptNames]:['retained-asset'];
      versions.push({id:v===21?t.id:id++,tag_name:tag,name:tag,body:`Original ${tag}`,draft:false,prerelease:true,immutable:false,assets:names.map(name=>({id:id++,name,size:100,digest:hash(id)}))});
      state.refs.push({repository:t.repository,ref:`refs/tags/${tag}`,object:{sha:'b'.repeat(40),type:'tag'}});
    }
    versions.push({id:id++,tag_name:'unrelated-product',name:'Unrelated product',body:'Preserve me',draft:false,prerelease:false,immutable:false,assets:[{id:id++,name:'other.zip',size:12,digest:hash(id)}]});
    state.releases.push({repository:t.repository,versions});
  }
  for(const name of packages){
    const rows=[],g=graphs[name]={};
    const add=(tags=[],children=[])=>{const r={id:id++,digest:hash(id),tags};rows.push(r);g[r.digest]={children};return r;};
    for(const tag of ['0.2.0-rc.19','0.2.0-rc.24','0.2.0-rc.25','0.2.0-rc.26','main'])add([tag]);
    if(name==='zellij-base'){
      const roots=['','-all','-diagrams','-maths'].map(s=>add([`0.2.0-rc.21${s}`]));
      for(let n=0;n<10;n++)g[roots[n%4].digest].children.push(add().digest);
      const shared=add();g[roots[0].digest].children.push(shared.digest);g[rows[0].digest].children.push(shared.digest);
    }
    add(); // Untagged, unreferenced history must survive.
    state.packages.push({name,versions:rows});
  }
  const plan=buildPlan(state,graphs,gateIds.map(([repository,run])=>({repository,run,head:'c'.repeat(40)})));
  return {state,graphs,plan};
}
function fakeApi(f,hook=()=>{}){
  const mutations=[];
  const call=(url,method='GET',missing=false,pages=false,body)=>{
    hook(url,method,body);
    if(method!=='GET')mutations.push({url,method,body});
    for(const [repo,sha] of Object.entries(f.state.heads))if(url===`repos/${repo}/commits/main`)return {sha};
    for(const repo of f.state.releases){
      for(const r of repo.versions){
        if(url===`repos/${repo.repository}/releases/${r.id}`){
          assert.notEqual(method,'DELETE','Never delete a release');
          if(method==='PATCH')Object.assign(r,body);
          return structuredClone(r);
        }
      }
      const prefix=`repos/${repo.repository}/releases/assets/`;
      if(url.startsWith(prefix)){
        const id=Number(url.slice(prefix.length));const r=repo.versions.find(r=>r.assets.some(a=>a.id===id));
        const a=r?.assets.find(a=>a.id===id);
        if(method==='DELETE'){assert(a);r.assets=r.assets.filter(a=>a.id!==id);return null;}
        assert(a||missing);return a?structuredClone(a):null;
      }
    }
    for(const p of f.state.packages){
      const prefix=`users/mylife-inc/packages/container/${encodeURIComponent(p.name)}/versions/`;
      if(url.startsWith(prefix)){
        const id=Number(url.slice(prefix.length));const r=p.versions.find(v=>v.id===id);
        if(method==='DELETE'){assert(r);p.versions=p.versions.filter(v=>v.id!==id);return null;}
        assert(r||missing);return r?{id:r.id,name:r.digest,metadata:{container:{tags:r.tags}}}:null;
      }
    }
    throw new Error(`Unexpected endpoint ${method} ${url}`);
  };
  return {call,mutations};
}

test('scope keeps every PDF, template, checksum and tag; targets exactly 62 assets and 14 images',()=>{
  const f=fixture();validatePlan(f.plan);validateSnapshot(f.plan,f.state,f.graphs);
  assert.equal(f.plan.targets.reduce((n,t)=>n+t.removed.length,0),62);
  assert(f.plan.targets.every(t=>t.kept.length===15));assert.equal(f.plan.images[0].targets.length,14);
  assert(f.plan.images.every(p=>p.unreferencedRetained===1));
});
test('exact version, release IDs, known filenames, immutable status and gate IDs are mandatory',()=>{
  for(const mutate of [p=>p.kind='rc16-rc18-execution',p=>p.targets[0].id++,p=>p.targets[0].tag='v0.2.0-rc.210',p=>p.targets[0].removed[0].name='zel-pdf-v0.2.0-rc.21.tar.gz',p=>p.targets[0].kept.pop(),p=>p.targets[0].before.immutable=true,p=>p.gates.pop(),p=>p.targets[0].afterBody+='extra']){
    const f=fixture();mutate(f.plan);assert.throws(()=>validatePlan(f.plan));
  }
});
test('missing or ambiguous asset identities cannot be reviewed',()=>{
  for(const mutate of [r=>r.assets.pop(),r=>r.assets.push(r.assets[0]),r=>r.assets[0].digest='missing',r=>r.assets[0].name='unknown']){
    const f=fixture();mutate(f.state.releases[0].versions.find(r=>r.id===targets[0].id));assert.throws(()=>buildPlan(f.state,f.graphs,f.plan.gates));
  }
});
test('unknown image tags, shared children and candidate-count drift fail closed',()=>{
  for(const mutate of [f=>f.state.packages[0].versions.find(r=>r.tags.includes('0.2.0-rc.21')).tags.push('unknown-keep'),f=>f.graphs[f.plan.images[0].name][f.state.packages[0].versions[0].digest].children.push(f.plan.images[0].targets[0].digest),f=>f.plan.images[0].targets.pop()]){
    const f=fixture();mutate(f);assert.throws(()=>{validatePlan(f.plan);validateSnapshot(f.plan,f.state,f.graphs);});
  }
});
for(const [name,mutate] of [
  ['head',f=>f.state.heads['mylife-inc/Zellij']='d'.repeat(40)],
  ['tag',f=>f.state.refs[0].object.sha='d'.repeat(40)],
  ['unrelated release',f=>f.state.releases[0].versions.at(-1).body+='changed'],
  ['new release',f=>f.state.releases[0].versions.push({...f.state.releases[0].versions[0],id:9999})],
  ['kept PDF',f=>f.state.releases[0].versions.find(r=>r.id===targets[0].id).assets.find(a=>a.name.startsWith('zel-pdf-')).digest=hash(9999)],
  ['archive text',f=>f.state.releases[0].versions.find(r=>r.id===targets[0].id).body+='changed'],
  ['unreferenced image',f=>f.state.packages[0].versions.at(-1).id++],
  ['missing target',f=>f.state.releases[0].versions.find(r=>r.id===targets[0].id).assets.shift()],
  ['removed image',f=>f.state.packages[0].versions=f.state.packages[0].versions.filter(r=>r.id!==f.plan.images[0].targets[0].id)],
])test(`preflight rejects changed ${name}`,()=>{const f=fixture();mutate(f);assert.throws(()=>validateSnapshot(f.plan,f.state,f.graphs));});

test('execution archives two pages, deletes only selected assets/images, and is idempotent',async()=>{
  const f=fixture(),api=fakeApi(f),journal={events:[]};let saves=0;
  await execute(f.plan,journal,async()=>{saves++;},api.call);validateSnapshot(f.plan,f.state,f.graphs,true);
  assert.equal(api.mutations.filter(m=>m.method==='PATCH').length,2);assert.equal(api.mutations.filter(m=>m.method==='DELETE').length,76);
  assert.equal(journal.events.filter(e=>e.action==='deleted-asset').length,62);assert.equal(journal.events.filter(e=>e.action==='deleted-image').length,14);assert.equal(saves,156);
  const before=api.mutations.length;await execute(f.plan,journal,async()=>{},api.call);assert.equal(api.mutations.length,before);
});
test('post-check rejects surviving selected assets/images or missing archival notice',()=>{
  const f=fixture();assert.throws(()=>validateSnapshot(f.plan,f.state,f.graphs,true));
});
test('unwritable journal prevents the first mutation',async()=>{
  const f=fixture(),api=fakeApi(f);await assert.rejects(execute(f.plan,{events:[]},async()=>{throw Error('disk');},api.call),/disk/);assert.equal(api.mutations.length,0);
});
test('changed immediate asset identity stops before deletion',async()=>{
  const f=fixture();let changed=false;
  const api=fakeApi(f,(url,method)=>{if(!changed&&method==='GET'&&url.includes('/releases/assets/')){changed=true;f.state.releases[0].versions.find(r=>r.id===targets[0].id).assets.find(a=>url.endsWith('/'+a.id)).digest=hash(9999);}});
  await assert.rejects(execute(f.plan,{events:[]},async()=>{},api.call),/Asset changed/);assert.equal(api.mutations.filter(m=>m.method==='DELETE').length,0);
});
test('API failure and lost deletion response resume only against unchanged scope',async()=>{
  for(const lost of [false,true]){
    const f=fixture(),api=fakeApi(f),j={events:[]};let fail=true;
    const call=(...args)=>{if(fail&&args[1]==='DELETE'){fail=false;if(lost)api.call(...args);throw Error('network');}return api.call(...args);};
    await assert.rejects(execute(f.plan,j,async()=>{},call),/network/);validateSnapshot(f.plan,f.state,f.graphs,false,true);
    await execute(f.plan,j,async()=>{},api.call);validateSnapshot(f.plan,f.state,f.graphs,true);
    assert.equal(api.mutations.filter(m=>m.method==='DELETE').length,76);
  }
});
test('a changed image identity halts before that image deletion',async()=>{
  const f=fixture();let changed=false;
  const api=fakeApi(f,(url,method)=>{if(!changed&&method==='GET'&&url.startsWith('users/')){changed=true;f.state.packages[0].versions.find(v=>url.endsWith('/'+v.id)).tags.push('preserve-me');}});
  await assert.rejects(execute(f.plan,{events:[]},async()=>{},api.call),/Image changed/);assert(!api.mutations.some(m=>m.method==='DELETE'&&m.url.startsWith('users/')));
});
test('qualification requires exact source, workflow and successful plan/guard steps',()=>{
  const run={head_sha:'a',status:'completed',conclusion:'success',event:'workflow_dispatch',path:'.github/workflows/retirement-inventory.yml'};
  const jobs=[{name:'inventory',conclusion:'success',steps:['Test rc.21 scope and resumption guards','Check committed rc.21 plan without deleting'].map(name=>({name,conclusion:'success'}))}];
  qualification(run,'a',jobs);
  for(const key of ['head_sha','status','conclusion','event','path'])assert.throws(()=>qualification({...run,[key]:'wrong'},'a',jobs));
  jobs[0].steps[1].conclusion='skipped';assert.throws(()=>qualification(run,'a',jobs));
});
test('local executor requires the intended owner and package deletion scopes',()=>{
  validateExecution('apply-local',{}, {login:'mylife-inc',scopes:['read:packages','delete:packages']});
  assert.throws(()=>validateExecution('apply-local',{}, {login:'other',scopes:['read:packages','delete:packages']}));
  assert.throws(()=>validateExecution('apply-local',{}, {login:'mylife-inc',scopes:['read:packages']}));
  assert.throws(()=>validateExecution('apply-local',{GITHUB_ACTIONS:'true'}, {login:'mylife-inc',scopes:['read:packages','delete:packages']}));
});

const planFile=fileURLToPath(new URL('../../docs/specs/evidence/zellij-rc21-execution-plan-2026-11-29.json',import.meta.url));
const executable=fileURLToPath(new URL('./retire-rc21-assets.mjs',import.meta.url));
test('entrypoint rejects a wrong plan hash without invoking GitHub',async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),'zel-rc21-hash-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const result=spawnSync(process.execPath,[executable,'apply',planFile,path.join(dir,'journal.json')],{env:{...process.env,RETIRE_PLAN_SHA256:'wrong',PATH:dir},encoding:'utf8'});
  assert.notEqual(result.status,0);assert.match(result.stderr,/Wrong plan hash/);
});
test('preflight journals a failed replacement gate without mutating GitHub',async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),'zel-rc21-preflight-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const calls=path.join(dir,'calls'),gh=path.join(dir,'gh'),output=path.join(dir,'journal.json');
  await writeFile(gh,`#!${process.execPath}\nrequire('node:fs').appendFileSync(${JSON.stringify(calls)},process.argv.slice(2).join(' ')+'\\n');process.stderr.write('HTTP 403');process.exit(1);\n`);await chmod(gh,0o755);
  const result=spawnSync(process.execPath,[executable,'preflight',planFile,output],{env:{...process.env,RETIRE_PLAN_SHA256:sha(await readFile(planFile)),PATH:dir+path.delimiter+process.env.PATH},encoding:'utf8'});
  assert.notEqual(result.status,0);assert.match(result.stderr,/HTTP 403/);assert(!/DELETE|PATCH/.test(await readFile(calls,'utf8')));
  const report=JSON.parse(await readFile(output));assert.equal(report.complete,false);assert.equal(report.events.length,0);
});
test('apply entrypoint rejects wrong owner/scopes, unqualified source and active workflows',async t=>{
  for(const scenario of ['owner','scopes','qualification','source-ci','active']){
    const dir=await mkdtemp(path.join(tmpdir(),'zel-rc21-owner-'));t.after(()=>rm(dir,{recursive:true,force:true}));
    const calls=path.join(dir,'calls'),output=path.join(dir,'journal.json');
    const scripts={
      git:`if(process.argv[2]==='rev-parse')console.log('c'.repeat(40));else if(process.argv[2]==='show')process.stdout.write(require('node:fs').readFileSync(${JSON.stringify(planFile)}));else if(process.argv[2]!=='status')process.exit(2);`,
      gh:`const fs=require('node:fs'),args=process.argv.slice(2);fs.appendFileSync(${JSON.stringify(calls)},args.join(' ')+'\\n');if(args.includes('--include'))console.log('HTTP/2.0 200 OK\\nx-oauth-scopes: ${scenario==='scopes'?'repo':'repo, read:packages, delete:packages'}\\n\\n'+JSON.stringify({login:${JSON.stringify(scenario==='owner'?'other-owner':'mylife-inc')}}));else if(args.some(a=>a.includes('/jobs?')))console.log(JSON.stringify({jobs:[{name:'inventory',conclusion:'success',steps:['Test rc.21 scope and resumption guards','Check committed rc.21 plan without deleting'].map(name=>({name,conclusion:'success'}))}]}));else if(args.some(a=>a.includes('status=')))console.log(JSON.stringify({total_count:1}));else console.log(JSON.stringify({status:'completed',conclusion:${JSON.stringify(['qualification','source-ci'].includes(scenario)?'failure':'success')},head_sha:'c'.repeat(40),path:args.includes('repos/mylife-inc/Zellij/actions/runs/456')?'.github/workflows/ci.yml':'.github/workflows/retirement-inventory.yml',event:'workflow_dispatch'}));`,
    };
    // Source-CI rejection needs successful preliminary guard qualification.
    if(scenario==='source-ci')scripts.gh=scripts.gh.replace('conclusion:"failure"','conclusion:args.includes(\'repos/mylife-inc/Zellij/actions/runs/456\')?"failure":"success"');
    for(const [name,body]of Object.entries(scripts)){const file=path.join(dir,name);await writeFile(file,`#!${process.execPath}\n${body}\n`);await chmod(file,0o755);}
    const result=spawnSync(process.execPath,[executable,'apply',planFile,output],{env:{...process.env,GITHUB_ACTIONS:'false',RETIRE_PLAN_SHA256:sha(await readFile(planFile)),RETIRE_QUALIFICATION_RUN:'123',RETIRE_SOURCE_CI_RUN:'456',PATH:dir},encoding:'utf8'});
    assert.notEqual(result.status,0);assert.match(result.stderr,scenario==='owner'?/mylife-inc login/:scenario==='scopes'?/delete:packages/:scenario==='active'?/Active workflow/:/failure/);
    assert(!/DELETE|PATCH/.test(await readFile(calls,'utf8')));
  }
});

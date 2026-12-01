import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { guardedApi,ownedDraft,cleanup } from './probe-release-publication.mjs';
import { localInventory,publishRelease } from './publish-release.mjs';

async function fixture(t) {
  const directory=await mkdtemp(path.join(tmpdir(),'zel-publication-guard-')); t.after(()=>rm(directory,{recursive:true,force:true}));
  const bytes=Buffer.from('synthetic archive'), digest=createHash('sha256').update(bytes).digest('hex');
  await writeFile(path.join(directory,'fixture.zip'),bytes); await writeFile(path.join(directory,'SHA256SUMS'),`${digest}  fixture.zip\n`);
  const scope=`zel-publisher-probe-${randomUUID()}`,repository='mylife-inc/Zellij',version='v0.0.0-acceptance';
  const j={repository,scope,tag:`${scope}-${version}`,marker:`Disposable Zellij publisher probe ${scope}`,target:'a'.repeat(40),directory,releaseId:null,createAttempts:0,uploads:[],expected:(await localInventory(directory)).map(({name,size,digest})=>({name,size,digest}))};
  const base=`/repos/${repository}/releases`,f={j,base,calls:[],release:null,assets:[],snapshots:[]};
  f.persist=async()=>{f.snapshots.push(structuredClone(j));};
  f.api=async(route,options={})=>{
    const u=new URL(route,'https://api.github.com'),method=options.method??'GET'; f.calls.push({method,path:u.pathname});
    if(method==='GET'&&u.pathname===base) return f.release?[structuredClone(f.release)]:[];
    if(method==='GET'&&u.pathname===`${base}/123/assets`) return structuredClone(f.assets);
    if(method==='GET'&&u.pathname===`${base}/123`) {
      if(!f.release) throw Object.assign(new Error('not found'),{status:404}); return structuredClone(f.release);
    }
    if(method==='POST'&&u.pathname===base) {
      f.release={id:123,...options.body,upload_url:`https://uploads.github.com${base}/123/assets{?name,label}`}; return structuredClone(f.release);
    }
    if(method==='POST'&&u.origin==='https://uploads.github.com') {
      const a=j.expected.find(x=>x.name===u.searchParams.get('name')); assert(a);
      const result={...a,id:1000+f.assets.length,state:'uploaded'}; f.assets.push(result); return structuredClone(result);
    }
    throw new Error('Unexpected fake API request');
  };
  f.run=(phase,save)=>publishRelease({repository,version,scope,target:j.target,directory,notes:j.marker,api:guardedApi(f.api,j,f.persist,phase),save,sleep:async()=>{}});
  f.remove=async route=>{assert.equal(route,`${base}/123`);f.calls.push({method:'DELETE',path:route}); f.release=null;f.assets=[];};
  return f;
}

test('real publisher recovery preserves committed IDs and stops before publication',async t=>{
  const f=await fixture(t); let seeded;
  await assert.rejects(f.run('seed',async r=>{if(r.uploaded.length===1){seeded=r;throw new Error('stop seed');}}),/stop seed/);
  assert(f.j.responseDiscarded);assert.equal(f.j.uploads.length,1);
  let resumed;
  await assert.rejects(f.run('resume',async r=>{if(r.state==='assets-verified'){resumed=r;throw new Error('stop resume');}}),/stop resume/);
  assert.deepEqual(resumed.preserved,seeded.uploaded);assert.equal(f.j.uploads.length,2);
  const writes=f.calls.filter(x=>x.method==='POST').length;
  await assert.rejects(f.run('noop',async r=>{if(r.state==='assets-verified') throw new Error('stop noop');}),/stop noop/);
  assert.equal(f.calls.filter(x=>x.method==='POST').length,writes);
  assert(f.release.draft); assert(!f.calls.some(x=>x.method==='PATCH'));
  await cleanup(f.api,f.remove,f.j,f.persist);assert.equal(f.j.cleanup,'verified-absent-protected-state-unchanged');
  await cleanup(f.api,f.remove,f.j,f.persist);assert.equal(f.calls.filter(x=>x.method==='DELETE').length,1);
});

test('guard refuses publication even if the deliberate stop is accidentally removed',async t=>{
  const f=await fixture(t);
  await assert.rejects(f.run('seed',async()=>{}),/Probe prohibits PATCH/);
  assert(f.release.draft);assert(!f.calls.some(x=>x.method==='PATCH'));
  await cleanup(f.api,f.remove,f.j,f.persist);
});

for(const mutation of ['published','marker','target','tag','id','stable','name']) {
  test(`cleanup refuses ${mutation} ownership mismatch without deleting`,async t=>{
    const f=await fixture(t);await assert.rejects(f.run('seed',async()=>{}),/prohibits PATCH/);
    if(mutation==='published') f.release.draft=false;
    if(mutation==='marker') f.release.body='unrelated';
    if(mutation==='target') f.release.target_commitish='b'.repeat(40);
    if(mutation==='tag') f.release.tag_name='v0.2.0-rc.28';
    if(mutation==='id') f.release.id=456;
    if(mutation==='stable') f.release.prerelease=false;
    if(mutation==='name') f.release.name='unrelated';
    await assert.rejects(cleanup(f.api,f.remove,f.j,f.persist));assert(!f.calls.some(x=>x.method==='DELETE'));
  });
}

test('cleanup refuses unexpected contents and reconciles only its marked uncertain draft',async t=>{
  const f=await fixture(t); await assert.rejects(f.run('seed',async()=>{}),/prohibits PATCH/);
  f.j.releaseId=null;
  f.assets[0].digest='sha256:'+ '0'.repeat(64);
  await assert.rejects(cleanup(f.api,f.remove,f.j,f.persist),/unknown draft contents/);
  assert.equal(f.j.releaseId,123);assert(!f.calls.some(x=>x.method==='DELETE'));
  f.assets[0].digest=f.j.expected.find(x=>x.name===f.assets[0].name).digest;
  await cleanup(f.api,f.remove,f.j,f.persist);assert.equal(f.calls.filter(x=>x.method==='DELETE').length,1);
});

test('a journal outside the diagnostic namespace cannot authorize any operation',async t=>{
  const f=await fixture(t);
  for(const override of [{repository:'unrelated/project'},{scope:'zellij'},{tag:'v0.2.0-rc.28'},{releaseId:'../assets/1'},{marker:'unrelated'},{target:'main'}]) {
    const j={...f.j,...override};
    assert.throws(()=>guardedApi(f.api,j,f.persist,'seed'));
    await assert.rejects(cleanup(f.api,f.remove,j,f.persist));
  }
  assert.equal(f.calls.length,0);
});

test('create flags and foreign upload routes fail before an API write',async t=>{
  const f=await fixture(t),api=guardedApi(f.api,f.j,f.persist,'seed');
  await assert.rejects(api(f.base,{method:'POST',body:{draft:false}}));
  await assert.rejects(api('https://evil.invalid/upload',{method:'POST',file:'test'}));
  await assert.rejects(api(`${f.base}/123`,{method:'DELETE'}));
  assert.equal(f.calls.length,0);
});

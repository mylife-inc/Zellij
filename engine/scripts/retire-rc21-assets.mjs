// Frozen rc.21 asset/image retirement. Release pages, tags and PDF URLs survive.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { api as readApi, snapshot, sha, headsRepositories, gates } from './retire-reviewed-distributions.mjs';
import { refs, manifests } from './review-release-retention.mjs';
import { closure, packages, parseOwnerIdentity, validateExecution } from './retire-release-images.mjs';

export const targets = [
  { repository: 'mylife-inc/Zellij', id: 458721769, tag: 'v0.2.0-rc.21' },
  { repository: 'mylife-inc/releases', id: 458721993, tag: 'zellij-v0.2.0-rc.21' },
];
const native = ['aarch64-apple-darwin.tar.gz', 'x86_64-apple-darwin.tar.gz', 'aarch64-unknown-linux-gnu.tar.gz', 'x86_64-unknown-linux-gnu.tar.gz', 'aarch64-pc-windows-msvc.zip', 'x86_64-pc-windows-msvc.zip'];
const renderer = ['darwin-arm64', 'darwin-x64', 'linux-arm64', 'linux-x64', 'win-arm64', 'win-x64'];
export const removedNames = [
  ...[...native.map(n => `zel-v0.2.0-rc.21-${n}`), ...renderer.map(n => `zel-renderer-v0.2.0-rc.21-${n}.tar.gz`), 'zel-sources-v0.2.0-rc.21.tar.gz'].flatMap(n => [n, `${n}.sha256`]),
  'install.sh', 'install.ps1', 'zel.rb', 'zel.json', 'zel-winget-v0.2.0-rc.21.zip',
].sort();
export const keptNames = [
  'SHA256SUMS', 'templates-catalog.json',
  ...['zel-pdf-v0.2.0-rc.21.tar.gz', 'zel-pdf-sources-v0.2.0-rc.21.tar.gz'].flatMap(n => [n, `${n}.sha256`]),
  ...['api-platform-0.1.2', 'book-classic-0.3.0', 'book-study-0.2.0', 'book-technical-0.2.0', 'creative-studio-0.1.3', 'product-docs-0.1.0', 'product-launch-0.1.3', 'product-studio-0.1.2', 'software-platform-0.1.3'].map(n => `template-${n}.tar.gz`),
].sort();
export const gateIds = [
  ['mylife-inc/Zellij', 46212296471], ['mylife-inc/Zellij', 46218983489],
  ['mylife-inc/Zellij', 46220955686], ['mylife-inc/Zellij', 46233578948],
  ['mylife-inc/Zellij', 46235770876], ['mylife-inc/Zellij', 46235772797], ['mylife-inc/Zellij', 46235926974],
  ['mylife-inc/homebrew-tap', 46220130556], ['mylife-inc/scoop-bucket', 46220138719],
];
const same = (a, b, message) => assert.deepEqual(a, b, message);
const sort = rows => [...rows].sort((a, b) => a.id - b.id);
const asset = a => ({ id: a.id, name: a.name, size: a.size, digest: a.digest });
const image = r => ({ id: r.id, digest: r.digest ?? r.name, tags: [...(r.tags ?? r.metadata.container.tags)].sort() });
const imageHash = rows => sha(JSON.stringify(sort(rows).map(image)));
export const release = r => ({ id: r.id, tag_name: r.tag_name, name: r.name, body: r.body, draft: r.draft, prerelease: r.prerelease, immutable: r.immutable, assets: sort(r.assets.map(asset)) });
const targetFor = (repo, r) => targets.find(t => t.repository === repo && t.id === r.id && t.tag === r.tag_name);
const retiredTag = t => /^0\.2\.0-rc\.21(?:-(?:maths|diagrams|all))?$/.test(t);
const endpoint = name => { assert(packages.includes(name)); return `users/mylife-inc/packages/container/${encodeURIComponent(name)}/versions`; };
const releaseEndpoint = t => `repos/${t.repository}/releases/${t.id}`;
const assetEndpoint = (t, a) => `repos/${t.repository}/releases/assets/${a.id}`;
export const archiveName = 'rc.21 archival PDF and templates — CLI retired';
export function archiveBody(repository) {
  const current = repository.endsWith('/Zellij') ? 'v0.2.0-rc.26' : 'zellij-v0.2.0-rc.26';
  return `The rc.21 CLI distribution was retired on 29 November 2026. Install the [verified rc.26 candidate](https://github.com/${repository}/releases/tag/${current}) instead.\n\nThis archive preserves the original PDF compiler runtime, complete matching sources, notices, checksum sidecars and immutable template archives at their original URLs. Release tags and source history remain unchanged.\n\nThe old CLI binaries, installers, renderer packages, editable website bundle, package-manager recipes and rc.21 container images have been retired. This page is not a working rc.21 CLI installation source.\n\nThe original SHA256SUMS is retained unchanged as historical evidence; it also lists files that have been retired. Use the retained PDF packages' individual checksum sidecars when verifying those archives. The template catalog and its nine archives are unchanged.\n\n[Retirement scope and verification](https://github.com/mylife-inc/Zellij/blob/main/specs/zellij-rc21-retirement-2026-11-29.md).\n`;
}

export function buildPlan(state, graphs, gateRows) {
  const releases = state.releases.flatMap(repo => repo.versions.map(r => ({ repository: repo.repository, ...release(r) })));
  const plan = { schema: 1, kind: 'rc21-assets-and-images', executable: true, createdAt: new Date().toISOString(), replacement: 'v0.2.0-rc.26', repositoryHeads: state.heads, refs: state.refs, gates: gateRows, releases,
    targets: targets.map(t => {
      const r = releases.find(r => targetFor(r.repository, r)?.id === t.id); assert(r, 'Missing exact rc.21 release');
      return { ...t, before: r, removed: r.assets.filter(a => removedNames.includes(a.name)), kept: r.assets.filter(a => keptNames.includes(a.name)), afterName: archiveName, afterBody: archiveBody(t.repository) };
    }),
    images: state.packages.map(p => {
      const expectedRefs = refs(p.versions), graph = graphs[p.name];
      const retiredTags = Object.keys(expectedRefs).filter(t => p.name === 'zellij-base' && retiredTag(t)).sort();
      const keepTags = Object.keys(expectedRefs).filter(t => !retiredTags.includes(t)).sort();
      const protectedDigests = [...closure(graph, keepTags.map(t => expectedRefs[t]))].sort();
      const old = closure(graph, retiredTags.map(t => expectedRefs[t]));
      const selected = p.versions.filter(v => old.has(v.digest) && !protectedDigests.includes(v.digest)).map(image);
      // Remove every old public root before its untagged child manifests.
      selected.sort((a,b) => Number(b.tags.length > 0) - Number(a.tags.length > 0) || b.id-a.id);
      const remaining = p.versions.filter(v => !selected.some(t => t.id === v.id));
      return { name: p.name, expectedRefs, graph, retiredTags, keepTags, protectedDigests, targets: selected, remainingCount: remaining.length, remainingFingerprint: imageHash(remaining), unreferencedRetained: p.versions.filter(v => !old.has(v.digest) && !protectedDigests.includes(v.digest)).length };
    }) };
  validatePlan(plan); return structuredClone(plan);
}

export function validatePlan(p) {
  assert.equal(p.schema, 1); assert.equal(p.kind, 'rc21-assets-and-images'); assert.equal(p.executable, true); assert.equal(p.replacement, 'v0.2.0-rc.26');
  same(Object.keys(p.repositoryHeads).sort(), [...headsRepositories].sort());
  for (const h of Object.values(p.repositoryHeads)) assert(/^[a-f0-9]{40}$/.test(h));
  same(p.gates.map(g => [g.repository,g.run]), gateIds, 'Wrong qualification gates');
  for (const g of p.gates) assert(/^[a-f0-9]{40}$/.test(g.head));
  same(p.targets.map(({repository,id,tag}) => ({repository,id,tag})), targets);
  assert.equal(new Set(p.releases.map(r => `${r.repository}/${r.id}`)).size, p.releases.length);
  for (const repo of targets.map(t => t.repository)) for (const v of [11,13,14,15,19,20,21,24,25,26]) assert(p.releases.some(r => r.repository === repo && r.tag_name === `${repo.endsWith('/Zellij') ? 'v' : 'zellij-v'}0.2.0-rc.${v}`), 'Protected release omitted');
  for (const t of p.targets) {
    same(t.before, p.releases.find(r => r.repository === t.repository && r.id === t.id));
    assert.equal(t.before.tag_name, t.tag); assert.equal(t.before.immutable, false); assert.equal(t.before.draft, false); assert.equal(t.before.prerelease, true);
    same(t.removed.map(a => a.name).sort(), removedNames); same(t.kept.map(a => a.name).sort(), keptNames);
    same(sort([...t.removed,...t.kept]), t.before.assets, 'Asset partition changed');
    for (const a of t.before.assets) { assert(Number.isSafeInteger(a.id) && a.id>0 && a.size>0); assert(/^sha256:[a-f0-9]{64}$/.test(a.digest)); }
    assert.equal(new Set(t.before.assets.map(a=>a.id)).size, t.before.assets.length);
    assert.equal(t.afterName, archiveName); assert.equal(t.afterBody, archiveBody(t.repository));
  }
  same(p.images.map(i => i.name).sort(), [...packages].sort());
  for (const i of p.images) {
    same(i.retiredTags, Object.keys(i.expectedRefs).filter(t => i.name === 'zellij-base' && retiredTag(t)).sort());
    same(i.keepTags, Object.keys(i.expectedRefs).filter(t => !i.retiredTags.includes(t)).sort());
    if (i.name === 'zellij-base') same(i.retiredTags, ['', '-all', '-diagrams', '-maths'].map(s => `0.2.0-rc.21${s}`));
    for (const v of i.name === 'zellij-base' ? ['0.2.0-rc.19','0.2.0-rc.24','0.2.0-rc.25','0.2.0-rc.26','main'] : ['0.2.0-rc.19','0.2.0-rc.24','0.2.0-rc.26']) assert(i.keepTags.includes(v), 'Current or deferred image omitted');
    same([...closure(i.graph,i.keepTags.map(t=>i.expectedRefs[t]))].sort(), i.protectedDigests);
    const candidates=[...closure(i.graph,i.retiredTags.map(t=>i.expectedRefs[t]))].filter(d=>!i.protectedDigests.includes(d)).sort();
    same(i.targets.map(t=>t.digest).sort(), candidates, 'Unreviewed target graph');
    refs(i.targets); assert.equal(i.targets.length, i.name === 'zellij-base' ? 14 : 0);
    for (const t of i.targets) assert(t.tags.every(tag=>i.retiredTags.includes(tag)), 'Unknown image tag cannot be deleted');
  }
}

export function validateRelease(t, current, post = false, partial = false) {
  const r=release(current), expected=release(t.before);
  assert.equal(r.id,t.id); assert.equal(r.tag_name,t.tag); assert.equal(r.immutable,false);
  assert.equal(r.draft,expected.draft); assert.equal(r.prerelease,expected.prerelease);
  const archived=r.name===t.afterName && r.body===t.afterBody;
  assert(archived || (!post && r.name===expected.name && r.body===expected.body), 'Release text changed');
  const remaining=r.assets.filter(a=>!t.removed.some(x=>x.id===a.id)); same(remaining,sort(t.kept),'Protected PDF/template/checksum changed');
  for (const a of t.removed) {
    const live=r.assets.find(x=>x.id===a.id);
    if(live){assert(!post,'Retired asset remains');same(live,a,'Asset identity changed');}
    else assert(post || partial,'Target disappeared without a journal');
  }
}
export function validateSnapshot(p, state, graphs, post=false, partial=false) {
  same(state.heads,p.repositoryHeads,'Repository head changed'); same(state.refs,p.refs,'A protected tag changed');
  const all=state.releases.flatMap(repo=>repo.versions.map(r=>({repository:repo.repository,...release(r)})));
  same(all.map(r=>`${r.repository}/${r.id}`).sort(),p.releases.map(r=>`${r.repository}/${r.id}`).sort(),'Release inventory changed');
  for(const r of all){const t=p.targets.find(t=>targetFor(r.repository,r)?.id===t.id); if(t) validateRelease(t,r,post,partial); else same(r,p.releases.find(x=>x.repository===r.repository&&x.id===r.id),'Unrelated/retained release changed');}
  same(state.packages.map(i=>i.name).sort(),[...packages].sort());
  for(const i of p.images){
    const rows=state.packages.find(x=>x.name===i.name).versions, live=refs(rows);
    for(const [tag,digest] of Object.entries(live)) assert.equal(digest,i.expectedRefs[tag],'New or moved image tag');
    for(const tag of i.keepTags) assert.equal(live[tag],i.expectedRefs[tag],'Retained image missing');
    const remaining=rows.filter(v=>!i.targets.some(t=>t.id===v.id)); assert.equal(remaining.length,i.remainingCount); assert.equal(imageHash(remaining),i.remainingFingerprint,'Excluded image changed');
    for(const t of i.targets){const r=rows.find(v=>v.id===t.id); if(r){assert(!post,'Retired image remains');same(image(r),t,'Image identity changed');}else assert(post||partial,'Image disappeared without a journal');}
    for(const [digest,node] of Object.entries(graphs[i.name])) same(node,i.graph[digest],'Manifest graph changed');
    same([...closure(graphs[i.name],i.keepTags.map(t=>i.expectedRefs[t]))].sort(),i.protectedDigests);
  }
}
export async function graphsFor(state) { return Object.fromEntries(await Promise.all(state.packages.map(async p=>[p.name,await manifests(p.name,Object.values(refs(p.versions)))]))); }

export function api(endpoint, method='GET', missing=false, pages=false, body) {
  if(method!=='PATCH') return readApi(endpoint,method,missing,pages);
  assert(targets.some(t=>endpoint===releaseEndpoint(t))); assert(body && Object.keys(body).sort().join(',')==='body,name');
  try{return JSON.parse(execFileSync('gh',['api','--hostname','github.com','--method','PATCH',endpoint,'--input','-'],{input:JSON.stringify(body),encoding:'utf8',env:{...process.env,GH_DEBUG:''},stdio:['pipe','pipe','pipe']}));}
  catch{throw new Error(`PATCH ${endpoint} failed`);}
}
function heads(p,call){for(const [repo,h] of Object.entries(p.repositoryHeads)) assert.equal(call(`repos/${repo}/commits/main`).sha,h,'Repository head moved');}
export async function execute(p,journal,save,call=api){
  const event=async row=>{journal.events.push({time:new Date().toISOString(),...row});await save(journal);};
  for(const t of p.targets){
    heads(p,call); let r=call(releaseEndpoint(t)); validateRelease(t,r,false,true);
    if(r.name!==t.afterName||r.body!==t.afterBody){await event({action:'archiving-release',repository:t.repository,id:t.id});call(releaseEndpoint(t),'PATCH',false,false,{name:t.afterName,body:t.afterBody});r=call(releaseEndpoint(t));assert.equal(r.name,t.afterName);assert.equal(r.body,t.afterBody);await event({action:'archived-release',repository:t.repository,id:t.id});}
    for(const a of t.removed){
      heads(p,call);validateRelease(t,call(releaseEndpoint(t)),false,true);
      const current=call(assetEndpoint(t,a),'GET',true);if(!current)continue;same(asset(current),a,'Asset changed immediately before deletion');
      await event({action:'deleting-asset',repository:t.repository,...a});call(assetEndpoint(t,a),'DELETE');assert.equal(call(assetEndpoint(t,a),'GET',true),null,'Asset deletion not confirmed');await event({action:'deleted-asset',repository:t.repository,...a});
    }
    validateRelease(t,call(releaseEndpoint(t)),true);
  }
  for(const i of p.images){heads(p,call);for(const t of i.targets){const e=`${endpoint(i.name)}/${t.id}`,current=call(e,'GET',true);if(!current)continue;same(image(current),t,'Image changed immediately before deletion');await event({action:'deleting-image',package:i.name,...t});call(e,'DELETE');assert.equal(call(e,'GET',true),null,'Image deletion not confirmed');await event({action:'deleted-image',package:i.name,...t});}}
}
export function qualification(run,head,jobs){
  assert.equal(run.head_sha,head);assert.equal(run.status,'completed');assert.equal(run.conclusion,'success');assert.equal(run.event,'workflow_dispatch');assert.equal(run.path,'.github/workflows/retirement-inventory.yml');
  const j=jobs.find(j=>j.name==='inventory');assert.equal(j?.conclusion,'success');
  for(const name of ['Test rc.21 scope and resumption guards','Check committed rc.21 plan without deleting']) assert.equal(j.steps.find(s=>s.name===name)?.conclusion,'success',`Missing guard step: ${name}`);
}
async function main(){
  const [mode,input,output]=process.argv.slice(2);assert(['prepare','preflight','apply','verify'].includes(mode)&&input&&output&&process.argv.length===5,'Usage: retire-rc21-assets.mjs prepare|preflight|apply|verify plan.json receipt.json');
  if(mode==='prepare'){
    const state=snapshot();const gs=await graphsFor(state);const rows=gateIds.map(([repository,run])=>({repository,run,head:api(`repos/${repository}/actions/runs/${run}`).head_sha}));
    const p=buildPlan(state,gs,rows);gates(p);await writeFile(input,JSON.stringify(p,null,2)+'\n');await writeFile(output,JSON.stringify({readOnly:true,sourceHeads:state.heads,planSha256:sha(await readFile(input))},null,2)+'\n');return;
  }
  const bytes=await readFile(input),p=JSON.parse(bytes);assert.equal(process.env.RETIRE_PLAN_SHA256,sha(bytes),'Wrong plan hash');validatePlan(p);
  const cwd=fileURLToPath(new URL('../../',import.meta.url));const git=args=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();const head=git(['rev-parse','HEAD']);
  const receipt={planSha256:sha(bytes),sourceCommit:head,mode,startedAt:new Date().toISOString(),complete:false,events:[]};
  if(mode==='apply'){
    assert.equal(git(['status','--porcelain']),'','Apply requires clean committed source');
    const relative=path.relative(cwd,path.resolve(input));assert(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative));assert.equal(await readFile(input,'utf8'),execFileSync('git',['show',`HEAD:${relative}`],{cwd,encoding:'utf8'}),'Plan must be committed');
    const raw=execFileSync('gh',['api','--hostname','github.com','--include','user'],{encoding:'utf8',env:{...process.env,GH_DEBUG:''},stdio:['ignore','pipe','pipe']});const owner=parseOwnerIdentity(raw);validateExecution('apply-local',process.env,owner);receipt.owner=owner.login;
    assert(/^\d+$/.test(process.env.RETIRE_QUALIFICATION_RUN??''));const run=process.env.RETIRE_QUALIFICATION_RUN;qualification(api(`repos/mylife-inc/Zellij/actions/runs/${run}`),head,api(`repos/mylife-inc/Zellij/actions/runs/${run}/jobs?per_page=100`).jobs);receipt.qualificationRun=Number(run);
    assert(/^\d+$/.test(process.env.RETIRE_SOURCE_CI_RUN??''));const ci=api(`repos/mylife-inc/Zellij/actions/runs/${process.env.RETIRE_SOURCE_CI_RUN}`);assert.equal(ci.head_sha,head);assert.equal(ci.path,'.github/workflows/ci.yml');assert.equal(ci.status,'completed');assert.equal(ci.conclusion,'success');receipt.sourceCiRun=Number(process.env.RETIRE_SOURCE_CI_RUN);
    for(const repo of headsRepositories)for(const status of ['queued','in_progress'])assert.equal(api(`repos/${repo}/actions/runs?status=${status}&per_page=100`).total_count,0,`Active workflow: ${repo}`);
    try{const old=JSON.parse(await readFile(output));assert.equal(old.planSha256,receipt.planSha256);assert.equal(old.sourceCommit,head);assert.equal(old.mode,'apply');assert(Array.isArray(old.events));receipt.events=old.events;}catch(e){if(e.code!=='ENOENT')throw e;}
  }
  const save=r=>writeFile(output,JSON.stringify(r,null,2)+'\n');await save(receipt);
  try{
    gates(p);let state=snapshot();validateSnapshot(p,state,await graphsFor(state),mode==='verify',receipt.events.length>0);receipt.preflightPassed=true;await save(receipt);
    if(mode==='apply'){await execute(p,receipt,save);state=snapshot();validateSnapshot(p,state,await graphsFor(state),true);}
    receipt.complete=true;receipt.finishedAt=new Date().toISOString();receipt.assetsPerArchivedRelease=p.targets.map(t=>({repository:t.repository,kept:t.kept.length,removed:t.removed.length}));await save(receipt);console.log(JSON.stringify({mode,complete:true,events:receipt.events.length}));
  }catch(e){receipt.error=e.message;await save(receipt);throw e;}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();

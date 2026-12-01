// Isolated diagnostic: real uploads, no publication. Not part of release tooling.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { githubClient, localInventory, publishRelease } from './publish-release.mjs';

const repositories = ['mylife-inc/Zellij', 'mylife-inc/releases'];
const version = 'v0.0.0-acceptance';
const hash = value => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');
const json = async file => JSON.parse(await readFile(file, 'utf8'));
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const base = j => `/repos/${j.repository}/releases`;
const stopped = code => Object.assign(new Error(code), { code });

function validateJournal(j) {
  assert(repositories.includes(j.repository), 'Unexpected repository');
  assert(/^zel-publisher-probe-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(j.scope), 'Unexpected scope');
  assert.equal(j.tag, `${j.scope}-${version}`);
  assert.equal(j.marker, `Disposable Zellij publisher probe ${j.scope}`);
  assert(/^[a-f0-9]{40}$/.test(j.target), 'Expected exact target');
  assert(j.releaseId === null || (Number.isSafeInteger(j.releaseId) && j.releaseId > 0), 'Invalid owned ID');
}
export function ownedDraft(release, j) {
  validateJournal(j);
  assert(Number.isSafeInteger(j.releaseId) && j.releaseId > 0);
  assert.equal(release.id, j.releaseId, 'Draft ID changed');
  assert.equal(release.tag_name, j.tag, 'Draft tag changed');
  assert.equal(release.body, j.marker, 'Draft ownership marker changed');
  assert.equal(release.target_commitish, j.target, 'Draft target changed');
  assert.equal(release.name, `Zellij ${version}`, 'Draft name changed');
  assert.equal(release.draft, true, 'Refuse a published release');
  assert.equal(release.prerelease, true, 'Refuse a stable release');
}

export function guardedApi(api, j, persist, phase) {
  validateJournal(j);
  return async (route, options = {}) => {
    const url = new URL(route, 'https://api.github.com');
    const method = options.method ?? 'GET';
    assert(!url.username && !url.password && !url.hash, 'Unexpected URL components');
    if (method === 'GET') {
      assert.equal(url.origin, 'https://api.github.com');
      assert([base(j), `${base(j)}/${j.releaseId}`, `${base(j)}/${j.releaseId}/assets`].includes(url.pathname), 'Read outside probe routes');
      return api(route, options);
    }
    if (method === 'POST' && url.origin === 'https://api.github.com' && url.pathname === base(j)) {
      assert.equal(phase, 'seed'); assert.equal(j.releaseId, null); assert.equal(j.createAttempts, 0);
      assert.deepEqual(options.body, { tag_name: j.tag, target_commitish: j.target,
        name: `Zellij ${version}`, body: j.marker, draft: true, prerelease: true,
        make_latest: 'false', generate_release_notes: false });
      j.createAttempts++; await persist();
      const release = await api(route, options);
      j.releaseId = release.id; ownedDraft(release, j); await persist();
      return release;
    }
    if (method === 'POST' && url.origin === 'https://uploads.github.com' && url.pathname === `${base(j)}/${j.releaseId}/assets`) {
      assert(['seed', 'resume'].includes(phase), 'Uploads outside recovery phases');
      ownedDraft(await api(`${base(j)}/${j.releaseId}`), j);
      const asset = j.expected.find(a => a.name === url.searchParams.get('name'));
      assert(asset && options.file === path.join(j.directory, asset.name) && options.size === asset.size, 'Unexpected upload');
      assert.equal([...url.searchParams].length, 1);
      const result = await api(route, options);
      assert.equal(result.name, asset.name); assert.equal(result.digest, asset.digest); assert.equal(result.size, asset.size);
      j.uploads.push({ phase, name: result.name, id: result.id, digest: result.digest, size: result.size });
      await persist();
      if (phase === 'seed' && !j.responseDiscarded) {
        j.responseDiscarded = true; await persist();
        throw Object.assign(new Error('Injected lost acknowledgement after real committed upload'), { retryable: true });
      }
      return result;
    }
    throw new Error(`Probe prohibits ${method}; publication and unrelated writes are blocked`);
  };
}

async function pages(api, route) {
  const result = [];
  for (let page = 1; page <= 100; page++) {
    const batch = await api(`${route}?per_page=100&page=${page}`); assert(Array.isArray(batch));
    result.push(...batch); if (batch.length < 100) return result;
  }
  throw new Error('Snapshot pagination limit exceeded');
}
async function snapshot(api, j) {
  const releases = (await pages(api, base(j))).filter(r => r.id !== j.releaseId);
  const protectedState = [];
  for (const r of releases.sort((a,b) => a.id-b.id)) {
    const assets = (await pages(api, `${base(j)}/${r.id}/assets`)).map(({ id, name, size, digest, state }) => ({ id, name, size, digest, state })).sort((a,b) => a.id-b.id);
    protectedState.push({ id: r.id, metadata: hash([r.tag_name,r.target_commitish,r.name,r.body,r.draft,r.prerelease,r.published_at,r.immutable]), assetCount: assets.length, assets: hash(assets) });
  }
  const refs = await api(`/repos/${j.repository}/git/matching-refs/tags/`);
  assert(Array.isArray(refs)); assert(!refs.some(r => r.ref === `refs/tags/${j.tag}`), 'Probe tag must not exist');
  const tags = refs.map(r => [r.ref,r.object.sha]).sort((a,b) => a[0].localeCompare(b[0]));
  return { releases: protectedState, tagCount: tags.length, tags: hash(tags) };
}

export async function cleanup(api, remove, j, persist) {
  validateJournal(j);
  if (j.releaseId === null && j.createAttempts) {
    // Reconcile an uncertain create only by the unique marker, exact tag and target.
    const matches = (await pages(api, base(j))).filter(r => r.tag_name === j.tag);
    assert(matches.length <= 1, 'Ambiguous draft ownership');
    if (matches.length) { const candidate = { ...j, releaseId: matches[0].id }; ownedDraft(matches[0], candidate); j.releaseId = candidate.releaseId; await persist(); }
  }
  if (j.releaseId !== null) {
    let release;
    try { release = await api(`${base(j)}/${j.releaseId}`); }
    catch (error) { if (error.status !== 404) throw error; }
    if (release) {
      ownedDraft(release, j);
      const assets = await pages(api, `${base(j)}/${j.releaseId}/assets`);
      for (const a of assets) {
        const expected = j.expected.find(x => x.name === a.name);
        assert(expected && a.state === 'uploaded' && a.digest === expected.digest && a.size === expected.size, 'Refuse cleanup of unknown draft contents');
      }
      await remove(`${base(j)}/${j.releaseId}`);
      await assert.rejects(api(`${base(j)}/${j.releaseId}`), error => error.status === 404);
    }
  }
  if (j.before) assert.deepEqual(await snapshot(api, j), j.before, 'Protected releases or tags changed');
  j.cleanup = 'verified-absent-protected-state-unchanged'; await persist();
}

async function removeDraft(route) {
  const response = await fetch(new URL(route, 'https://api.github.com'), {
    method: 'DELETE', redirect: 'error', signal: AbortSignal.timeout(60_000),
    headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
  });
  await response.body?.cancel();
  assert([204,404].includes(response.status), `Draft cleanup HTTP ${response.status}`);
}
async function phase(root, name) {
  const file = path.join(root, 'journal.json'), j = await json(file);
  const persist = () => save(file,j), api = guardedApi(githubClient(process.env.GH_TOKEN),j,persist,name);
  let latest;
  const options = { repository:j.repository, version, scope:j.scope, target:j.target,
    directory:j.directory, notes:j.marker, api, save:async receipt => {
      latest=receipt; await save(path.join(root,`${name}-receipt.json`),receipt);
      if (name==='seed' && receipt.uploaded.length===1) throw stopped('STOP_AFTER_ONE');
      if (['resume','noop'].includes(name) && receipt.state==='assets-verified') throw stopped('STOP_BEFORE_PUBLICATION');
    } };
  if (name==='seed') {
    await assert.rejects(publishRelease(options), error => error.code==='STOP_AFTER_ONE');
    assert.equal(j.uploads.length,1); assert(j.responseDiscarded); assert.equal(latest.uploaded.length,1);
  } else if (name==='resume') {
    await assert.rejects(publishRelease(options), error => error.code==='STOP_BEFORE_PUBLICATION');
    const seed=await json(path.join(root,'seed-receipt.json'));
    assert.deepEqual(latest.preserved,seed.uploaded);
    assert.equal(latest.uploaded.length,j.expected.length-1);
  } else if (name==='noop') {
    const before=j.uploads.length;
    await assert.rejects(publishRelease(options), error => error.code==='STOP_BEFORE_PUBLICATION');
    assert.equal(j.uploads.length,before); assert.equal(latest.uploaded.length,0); assert.equal(latest.preserved.length,j.expected.length);
  } else if (name==='check') {
    const receipt=await publishRelease({...options,check:true}); assert.equal(receipt.state,'checked'); assert.equal(receipt.uploaded.length,0);
  } else if (name==='conflict') {
    const file=path.join(j.directory,'notes.txt'), original=await readFile(file);
    try {
      await writeFile(file,Buffer.alloc(original.length,120));
      await assert.rejects(publishRelease(options), /Remote digest conflict: notes.txt/);
      assert.equal(latest,undefined);
    } finally { await writeFile(file,original); }
  } else throw new Error('Unknown phase');
  j.phases.push(name); await persist(); console.log(`${name}: passed`);
}

async function run(root, repository) {
  assert(repositories.includes(repository)); await mkdir(root,{recursive:false});
  const scope=`zel-publisher-probe-${randomUUID()}`, directory=path.join(root,'assets'); await mkdir(directory);
  // A valid empty ZIP, not a CLI distribution.
  const archive=Buffer.from('504b050600000000000000000000000000000000000000','hex');
  await writeFile(path.join(directory,'fixture.zip'),archive);
  const sums=`${hash(archive)}  fixture.zip\n`;
  await writeFile(path.join(directory,'SHA256SUMS'),sums); await writeFile(path.join(directory,'fixture.zip.sha256'),sums);
  await writeFile(path.join(directory,'notes.txt'),'Repository-owned publication recovery fixture.\n');
  const api=githubClient(process.env.GH_TOKEN);
  const target=(await api(`/repos/${repository}/branches/main`)).commit.sha;
  const j={schema:1,repository,scope,tag:`${scope}-${version}`,target,marker:`Disposable Zellij publisher probe ${scope}`,directory,releaseId:null,createAttempts:0,responseDiscarded:false,uploads:[],phases:[],expected:(await localInventory(directory)).map(({name,size,digest})=>({name,size,digest}))};
  const file=path.join(root,'journal.json'),persist=()=>save(file,j);
  j.before=await snapshot(api,j); await persist();
  try {
    for(const name of ['seed','resume','noop','check','conflict']) {
      execFileSync(process.execPath,[fileURLToPath(import.meta.url),'phase',root,name],{stdio:'inherit',timeout:180_000});
    }
    Object.assign(j,await json(file));
    ownedDraft(await api(`${base(j)}/${j.releaseId}`),j);
    const assets=await pages(api,`${base(j)}/${j.releaseId}/assets`);
    assert.equal(assets.length,j.expected.length); assert.equal(j.uploads.length,j.expected.length);
    assert.equal(new Set(j.uploads.map(a=>a.id)).size,j.expected.length);
    j.result='draft-recovery-passed'; await persist();
  } finally {
    Object.assign(j,await json(file)); await cleanup(api,removeDraft,j,persist);
  }
  console.log(`${repository}: all five phases passed; draft removed; protected releases and tags unchanged`);
}

if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const [command,root,arg]=process.argv.slice(2); assert(root && path.isAbsolute(root));
    if(command==='run') await run(root,arg);
    else if(command==='phase') await phase(root,arg);
    else if(command==='cleanup') {
      const file=path.join(root,'journal.json'); let j;
      try {j=await json(file);} catch(error) {if(error.code!=='ENOENT') throw error;}
      if(j) {assert(repositories.includes(j.repository)); await cleanup(githubClient(process.env.GH_TOKEN),removeDraft,j,()=>save(file,j));}
    } else throw new Error('Expected run, phase or cleanup');
  } catch(error) {console.error(error.message);process.exitCode=1;}
}

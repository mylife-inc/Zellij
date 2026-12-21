// Release publication is append-only: reconcile uncertain writes; never replace assets.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { releasePolicy } from './release-policy.mjs';

const safeName = name => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) && !/[\r\n]/.test(name) && !name.endsWith('.');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function fingerprint(file) {
  const stat = await lstat(file);
  assert(stat.isFile() && !stat.isSymbolicLink(), 'Release assets must be regular files');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return { size: stat.size, digest: `sha256:${hash.digest('hex')}` };
}

export async function localInventory(directory) {
  const files = await readdir(directory);
  assert(files.length > 0, 'No release assets');
  const assets = [];
  for (const name of files.sort()) {
    assert(safeName(name), 'Unsafe release asset filename');
    const file = path.join(directory, name);
    assets.push({ name, file, ...await fingerprint(file) });
  }
  const byName = new Map(assets.map(asset => [asset.name, asset]));
  const verifySums = async (name, expected) => {
    assert(byName.has(name), `Missing ${name}`);
    const lines = (await readFile(byName.get(name).file, 'utf8')).trim().split(/\r?\n/);
    const seen = new Set();
    for (const line of lines) {
      const match = /^([a-f0-9]{64}) [ *](?:\.\/)?([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(line);
      assert(match && expected.has(match[2]) && !seen.has(match[2]), `Invalid ${name} entry`);
      assert.equal(byName.get(match[2])?.digest, `sha256:${match[1]}`, `Checksum mismatch: ${match[2]}`);
      seen.add(match[2]);
    }
    assert.deepEqual(seen, expected, `Incomplete ${name}`);
  };
  const archives = new Set(files.filter(name => /\.(?:tar\.gz|zip)$/.test(name)));
  assert(archives.size > 0, 'No release archives');
  await verifySums('SHA256SUMS', archives);
  for (const name of files.filter(name => name.endsWith('.sha256'))) {
    await verifySums(name, new Set([name.slice(0, -7)]));
  }
  return assets;
}

export function githubClient(token, { fetchImpl = fetch, sleep = pause } = {}) {
  assert(token && !/[\r\n]/.test(token), 'GH_TOKEN is required');
  async function request(url, { method = 'GET', body, file, size } = {}) {
    const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28' };
    if (file) {
      headers['Content-Type'] = 'application/octet-stream';
      headers['Content-Length'] = String(size);
    } else if (body !== undefined) headers['Content-Type'] = 'application/json';
    const stream = file ? createReadStream(file) : undefined;
    try {
      let response;
      try {
        response = await fetchImpl(url, { method, headers, redirect: 'error',
          signal: AbortSignal.timeout(file ? 600_000 : 60_000),
          ...(stream ? { body: stream, duplex: 'half' } : body === undefined ? {} : { body: JSON.stringify(body) }) });
      } catch {
        throw Object.assign(new Error(`GitHub ${method} transport interrupted`), { retryable: true });
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw Object.assign(new Error(`GitHub ${method} HTTP ${response.status}`), {
          status: response.status, retryable: [408, 429, 500, 502, 503, 504].includes(response.status),
        });
      }
      try { return await response.json(); }
      catch { throw Object.assign(new Error(`GitHub ${method} response interrupted`), { retryable: true }); }
    } finally { stream?.destroy(); }
  }
  return async (route, options = {}) => {
    const url = new URL(route, 'https://api.github.com');
    assert(url.origin === 'https://api.github.com' ||
      (url.origin === 'https://uploads.github.com' && options.file), 'Untrusted GitHub endpoint');
    assert(!url.username && !url.password && !url.hash, 'Invalid GitHub endpoint');
    for (let attempt = 1; ; attempt++) {
      try { return await request(url, options); }
      catch (error) {
        if ((options.method && options.method !== 'GET') || !error.retryable || attempt >= 3) throw error;
        await sleep(1000 * attempt);
      }
    }
  };
}

export async function publishRelease({ repository, version, scope = '', target = 'main', directory,
  notes = '', generateNotes = false, check = false, api, save = async () => {}, sleep = pause }) {
  assert(/^[A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(repository) && !/[\r\n]/.test(repository), 'Invalid repository');
  assert(scope === '' || (/^[A-Za-z0-9-]+$/.test(scope) && !/[\r\n]/.test(scope)), 'Invalid scope');
  assert(target === 'main' || (target.length === 40 && /^[a-f0-9]{40}$/.test(target)), 'Target must be main or an exact commit');
  const policy = releasePolicy(version), tag = scope ? `${scope}-${version}` : version;
  const base = `/repos/${repository}/releases`;
  const assets = await localInventory(directory);
  const expected = new Map(assets.map(asset => [asset.name, asset]));
  const receipt = { repository, tag, state: 'preflight', release_id: null, preserved: [], uploaded: [], assets: [] };
  const record = async state => { receipt.state = state; await save(structuredClone(receipt)); };
  const pages = async route => {
    const all = [];
    for (let page = 1; ; page++) {
      const batch = await api(`${route}?per_page=100&page=${page}`);
      assert(Array.isArray(batch), 'Invalid GitHub list response');
      all.push(...batch);
      if (batch.length < 100) return all;
      assert(page < 1000, 'GitHub pagination limit exceeded');
    }
  };
  const findRelease = async () => {
    // A draft with an uncreated tag can return 404 from releases/tags/<tag>.
    const matches = (await pages(base)).filter(release => release.tag_name === tag);
    assert(matches.length <= 1, 'Multiple releases have the requested tag');
    return matches[0];
  };
  const validateRelease = release => {
    assert(Number.isSafeInteger(release.id) && release.id > 0, 'Invalid release ID');
    if (receipt.release_id !== null) assert.equal(release.id, receipt.release_id, 'Release ID changed');
    assert.equal(release.tag_name, tag, 'Release tag changed');
    assert.equal(release.prerelease, policy.prerelease, 'Existing release has a different channel');
    assert.equal(typeof release.draft, 'boolean', 'Invalid release state');
    const upload = new URL(release.upload_url.replace(/\{[^}]*\}$/, ''));
    assert.equal(upload.origin, 'https://uploads.github.com', 'Untrusted upload URL');
    assert.equal(upload.pathname, `${base}/${release.id}/assets`, 'Upload URL identifies another release');
    assert(!upload.username && !upload.password && !upload.search && !upload.hash, 'Invalid upload URL');
    return upload;
  };
  let release = await findRelease();
  if (!release) {
    assert(!check, 'Release does not exist');
    await record('creating-draft');
    try {
      release = await api(base, { method: 'POST', body: { tag_name: tag, target_commitish: target,
        name: scope ? `Zellij ${version}` : version, body: notes, draft: true,
        prerelease: policy.prerelease, make_latest: 'false', generate_release_notes: generateNotes } });
    } catch (error) {
      if (!error.retryable && error.status !== 422) throw error;
      release = await findRelease();
      if (!release) throw new Error('Draft creation was not confirmed; rerun to reconcile before creating again');
    }
  }
  const uploadURL = validateRelease(release);
  receipt.release_id = release.id;
  const preserved = new Map();
  const inspect = async () => {
    const remote = await pages(`${base}/${release.id}/assets`);
    const found = new Map(), ids = new Set();
    for (const asset of remote) {
      assert(expected.has(asset.name), `Unexpected remote asset: ${asset.name}`);
      assert(!found.has(asset.name) && !ids.has(asset.id), 'Duplicate remote asset');
      assert(Number.isSafeInteger(asset.id) && asset.id > 0, 'Invalid asset ID');
      assert.equal(asset.state, 'uploaded', `Incomplete remote asset: ${asset.name}; inspect it before retrying (nothing is deleted)`);
      assert.equal(asset.size, expected.get(asset.name).size, `Remote size conflict: ${asset.name}`);
      assert.equal(asset.digest, expected.get(asset.name).digest, `Remote digest conflict: ${asset.name}`);
      if (preserved.has(asset.name)) assert.equal(asset.id, preserved.get(asset.name), `Remote asset replaced: ${asset.name}`);
      found.set(asset.name, asset); ids.add(asset.id);
    }
    for (const name of preserved.keys()) assert(found.has(name), `Remote asset disappeared: ${name}`);
    return found;
  };
  let remote = await inspect(); // Inspect the entire inventory before uploading anything.
  for (const [name, asset] of remote) preserved.set(name, asset.id);
  receipt.preserved = [...remote.values()].map(({ name, id, size, digest }) => ({ name, id, size, digest }));
  await record('inventory-verified');
  const missing = assets.filter(asset => !remote.has(asset.name));
  assert(!check || missing.length === 0, `Release is missing ${missing.length} assets`);
  assert(!release.immutable || missing.length === 0, 'Immutable release cannot accept missing assets');
  // One in-flight file keeps uncertain-write reconciliation unambiguous and bounds load.
  for (const asset of missing) {
    let completed = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      remote = await inspect();
      if (remote.has(asset.name)) { completed = true; break; }
      assert.deepEqual(await fingerprint(asset.file), { size: asset.size, digest: asset.digest }, `Local asset changed: ${asset.name}`);
      const url = new URL(uploadURL); url.searchParams.set('name', asset.name);
      try {
        await api(url.href, { method: 'POST', file: asset.file, size: asset.size });
      } catch (error) {
        if (!error.retryable && error.status !== 422) throw error;
        await sleep(1000 * attempt);
      }
      remote = await inspect();
      if (remote.has(asset.name)) { completed = true; break; }
      if (attempt < 3) await sleep(1000 * attempt);
    }
    assert(completed, `Upload not confirmed: ${asset.name}; rerun to resume missing assets`);
    const uploaded = remote.get(asset.name);
    preserved.set(asset.name, uploaded.id);
    receipt.uploaded.push({ name: asset.name, id: uploaded.id, size: uploaded.size, digest: uploaded.digest });
    await record('uploading');
  }
  remote = await inspect();
  assert.equal(remote.size, assets.length, 'Release inventory is incomplete');
  receipt.assets = [...remote.values()].map(({ name, id, size, digest }) => ({ name, id, size, digest }));
  await record('assets-verified');
  release = await api(`${base}/${release.id}`);
  validateRelease(release);
  if (!check && release.draft) {
    for (let attempt = 1; release.draft && attempt <= 3; attempt++) {
      try {
        await api(`${base}/${release.id}`, { method: 'PATCH', body: { draft: false, make_latest: policy.stable ? 'true' : 'false' } });
      } catch (error) {
        if (!error.retryable) throw error;
        await sleep(1000 * attempt);
      }
      release = await api(`${base}/${release.id}`);
      validateRelease(release);
    }
    assert(!release.draft, 'Publication not confirmed; rerun to reconcile the draft');
  }
  assert(check || !release.draft, 'Release is still a draft');
  await inspect();
  await record(check ? 'checked' : 'published');
  return receipt;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: {
      scope: { type: 'string', default: '' }, target: { type: 'string', default: 'main' },
      'generate-notes': { type: 'boolean' }, check: { type: 'boolean' }, receipt: { type: 'string' },
    } });
    assert.equal(positionals.length, 4, 'Usage: publish-release.mjs <repository> <version> <assets> <notes> [--scope=zellij] [--target=commit] [--generate-notes] [--check] [--receipt=file]');
    const [repository, version, directory, notesFile] = positionals;
    const result = await publishRelease({ repository, version, directory, notes: await readFile(notesFile, 'utf8'),
      scope: values.scope, target: values.target, generateNotes: values['generate-notes'], check: values.check,
      api: githubClient(process.env.GH_TOKEN), save: values.receipt ? receipt => writeFile(values.receipt, JSON.stringify(receipt, null, 2) + '\n') : undefined });
    console.log(`${result.state}: ${repository} ${result.tag}; ${result.preserved.length} preserved, ${result.uploaded.length} added`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

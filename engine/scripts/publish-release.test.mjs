import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink, utimes, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { githubClient, localInventory, publishRelease } from './publish-release.mjs';
import { packageWinget } from './package-winget.mjs';

const sha = data => createHash('sha256').update(data).digest('hex');
async function fixture(t, count = 3) {
  const directory = await mkdtemp(path.join(tmpdir(), 'zel-publish-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(path.join(directory, 'binary.zip'), 'synthetic archive');
  await writeFile(path.join(directory, 'SHA256SUMS'), `${sha('synthetic archive')}  ./binary.zip\n`);
  for (let i = 2; i < count; i++) await writeFile(path.join(directory, `file-${i}.txt`), `synthetic ${i}`);
  const inventory = await localInventory(directory);
  const f = { directory, inventory, calls: [], receipts: [], remote: [], nextId: 1000,
    release: { id: 123, tag_name: 'v0.2.0-rc.29', prerelease: true, draft: true,
      name: 'Keep this title', body: 'Keep later guide links', upload_url: 'https://uploads.github.com/repos/example/project/releases/123/assets{?name,label}' },
  };
  f.asset = name => {
    const local = inventory.find(a => a.name === name);
    return { id: f.nextId++, name, state: 'uploaded', size: local.size, digest: local.digest };
  };
  f.seed = () => { f.remote = inventory.map(a => f.asset(a.name)); };
  f.fetch = async (input, options) => {
    const url = new URL(input), method = options.method;
    f.calls.push({ url: url.href, method, body: typeof options.body === 'string' ? JSON.parse(options.body) : undefined });
    assert.equal(options.headers.Authorization, 'Bearer synthetic-token');
    assert.equal(options.redirect, 'error');
    const response = value => new Response(JSON.stringify(value), { status: 200 });
    if (method === 'GET' && url.pathname.endsWith('/assets')) {
      const page = Number(url.searchParams.get('page'));
      return response(f.remote.slice((page - 1) * 100, page * 100));
    }
    if (method === 'GET' && url.pathname.endsWith('/releases')) {
      const page = Number(url.searchParams.get('page'));
      const entries = [...(f.otherReleases ?? []), ...(f.release ? [f.release] : [])];
      return response(entries.slice((page - 1) * 100, page * 100));
    }
    if (method === 'GET' && url.pathname.endsWith('/123')) return response(f.release);
    if (method === 'POST' && url.hostname === 'uploads.github.com') {
      const chunks = [];
      for await (const chunk of options.body) chunks.push(chunk);
      const bytes = Buffer.concat(chunks), name = url.searchParams.get('name');
      assert.equal(bytes.length, Number(options.headers['Content-Length']));
      if (f.uploadStatus) return new Response('', { status: f.uploadStatus });
      if (f.failBeforeUpload) { f.failBeforeUpload--; throw new TypeError('secret transport internals'); }
      assert(!f.remote.some(a => a.name === name), 'Never upload an existing name');
      const asset = f.asset(name);
      assert.equal(asset.digest, `sha256:${sha(bytes)}`);
      f.remote.push(asset);
      if (f.loseUploadResponse) { f.loseUploadResponse--; throw new TypeError('response lost after server committed'); }
      if (f.incompleteUpload) { asset.state = 'starter'; asset.size = 0; asset.digest = null; return new Response('', { status: 502 }); }
      if (f.truncatedResponse) { f.truncatedResponse--; return new Response('{'); }
      return response(asset);
    }
    if (method === 'POST' && url.pathname.endsWith('/releases')) {
      f.release = { ...f.newRelease, ...JSON.parse(options.body) };
      if (f.loseCreateResponse) throw new TypeError('create acknowledged late');
      return response(f.release);
    }
    if (method === 'PATCH') {
      Object.assign(f.release, JSON.parse(options.body));
      if (f.losePublishResponse) throw new TypeError('publish acknowledged late');
      return response(f.release);
    }
    assert.fail(`Unexpected ${method} ${url.pathname}`);
  };
  f.run = (options = {}) => publishRelease({ repository: 'example/project', version: 'v0.2.0-rc.29',
    target: 'a'.repeat(40), directory, notes: 'New notes', sleep: async () => {},
    save: async r => { f.receipts.push(r); }, api: githubClient('synthetic-token', { fetchImpl: f.fetch, sleep: async () => {} }), ...options });
  return f;
}
const writes = f => f.calls.filter(c => c.method !== 'GET');
const uploads = f => writes(f).filter(c => new URL(c.url).hostname === 'uploads.github.com');

test('resumes a published partial release, preserving IDs and later notes; a second run performs no writes', async t => {
  const f = await fixture(t); f.release.draft = false;
  f.remote = [f.asset('binary.zip')];
  const before = structuredClone(f.remote), metadata = structuredClone(f.release);
  const first = await f.run();
  assert.equal(first.state, 'published'); assert.equal(first.preserved.length, 1); assert.equal(first.uploaded.length, 2);
  assert.deepEqual(f.remote[0], before[0]); assert.deepEqual(f.release, metadata);
  assert.equal(uploads(f).length, 2);
  f.calls = [];
  const second = await f.run();
  assert.equal(second.preserved.length, 3); assert.equal(second.uploaded.length, 0); assert.deepEqual(writes(f), []);
});

test('creates a draft, verifies every uploaded asset, then publishes without rewriting its body', async t => {
  const f = await fixture(t); f.newRelease = f.release; f.release = undefined;
  const result = await f.run({ generateNotes: true });
  const changes = writes(f);
  assert.equal(changes[0].body.draft, true); assert.equal(changes[0].body.generate_release_notes, true);
  assert.equal(changes[0].body.target_commitish, 'a'.repeat(40));
  assert.deepEqual(changes.at(-1).body, { draft: false, make_latest: 'false' });
  assert.equal(result.state, 'published'); assert.equal(result.assets.length, 3);
  assert.deepEqual(f.receipts.map(r => r.state), ['creating-draft', 'inventory-verified', 'uploading', 'uploading', 'uploading', 'assets-verified', 'published']);
});

for (const failure of ['loseUploadResponse', 'truncatedResponse', 'failBeforeUpload']) {
  test(`reconciles ${failure} without replacing a completed upload`, async t => {
    const f = await fixture(t); f[failure] = 1;
    const result = await f.run();
    assert.equal(result.state, 'published');
    assert.equal(uploads(f).length, failure === 'failBeforeUpload' ? 4 : 3);
    assert.equal(new Set(result.assets.map(a => a.id)).size, 3);
  });
}

test('lost create and publication responses are reconciled without duplicate releases or repeated promotion', async t => {
  const f = await fixture(t); f.newRelease = f.release; f.release = undefined;
  f.loseCreateResponse = true; f.losePublishResponse = true;
  await f.run();
  assert.equal(writes(f).filter(c => new URL(c.url).pathname.endsWith('/releases')).length, 1);
  assert.equal(writes(f).filter(c => c.method === 'PATCH').length, 1);
});

test('a fresh process resumes after a prior process stopped partway through publication', async t => {
  const f = await fixture(t);
  await assert.rejects(f.run({ save: async receipt => {
    if (receipt.uploaded.length === 1) throw new Error('simulated process interruption');
  } }), /process interruption/);
  const preserved = structuredClone(f.remote);
  assert.equal(preserved.length, 1); assert.equal(f.release.draft, true);
  f.calls = [];
  const resumed = await f.run();
  assert.deepEqual(resumed.preserved, preserved.map(({ name, id, size, digest }) => ({ name, id, size, digest })));
  assert.equal(uploads(f).length, 2); assert.equal(resumed.state, 'published');
});

test('an unconfirmed draft creation is not blindly retried', async t => {
  const f = await fixture(t); f.release = undefined; let creations = 0;
  const api = githubClient('synthetic-token', { sleep: async () => {}, fetchImpl: async (url, options) => {
    if (options.method === 'POST') { creations++; throw new TypeError('connection lost'); }
    return f.fetch(url, options);
  } });
  await assert.rejects(f.run({ api }), /Draft creation was not confirmed/);
  assert.equal(creations, 1); assert.equal(f.remote.length, 0);
});

test('immutable incomplete releases fail; complete immutable releases need no writes', async t => {
  const f = await fixture(t); f.release.immutable = true; f.release.draft = false;
  await assert.rejects(f.run(), /Immutable/); assert.deepEqual(writes(f), []);
  f.seed(); assert.equal((await f.run()).state, 'published'); assert.deepEqual(writes(f), []);
});

test('changed release identity or channel prevents promotion', async t => {
  for (const key of ['id', 'tag_name', 'prerelease']) {
    const f = await fixture(t); f.seed();
    await assert.rejects(f.run({ save: async receipt => {
      if (receipt.state === 'assets-verified') f.release[key] = key === 'id' ? 124 : key === 'tag_name' ? 'other' : false;
    } }));
    assert.deepEqual(writes(f), []);
  }
});

for (const conflict of ['size', 'digest', 'missing-digest', 'duplicate', 'unexpected', 'starter']) {
  test(`whole-inventory preflight rejects ${conflict} before any missing upload`, async t => {
    const f = await fixture(t);
    const asset = f.asset('file-2.txt'); f.remote = [asset];
    if (conflict === 'size') asset.size++;
    if (conflict === 'digest') asset.digest = `sha256:${'0'.repeat(64)}`;
    if (conflict === 'missing-digest') delete asset.digest;
    if (conflict === 'duplicate') f.remote.push({ ...asset, id: 2000 });
    if (conflict === 'unexpected') asset.name = 'unknown.txt';
    if (conflict === 'starter') asset.state = 'starter';
    await assert.rejects(f.run()); assert.deepEqual(writes(f), []);
  });
}

test('an incomplete upload is retained and prevents publishing the draft', async t => {
  const f = await fixture(t); f.incompleteUpload = true;
  await assert.rejects(f.run(), /Incomplete remote asset/);
  assert.equal(f.remote.length, 1); assert.equal(f.remote[0].state, 'starter');
  assert.equal(f.release.draft, true); assert.equal(writes(f).length, 1);
});

for (const status of [401, 403, 422, 503]) {
  test(`HTTP ${status} cannot cause replacement or premature publication`, async t => {
    const f = await fixture(t); f.uploadStatus = status;
    await assert.rejects(f.run(), status === 401 || status === 403 ? /HTTP/ : /Upload not confirmed/);
    assert.equal(uploads(f).length, status === 401 || status === 403 ? 1 : 3);
    assert.equal(f.release.draft, true); assert.equal(f.remote.length, 0);
  });
}

test('draft discovery and asset verification paginate beyond the first 100 entries', async t => {
  const f = await fixture(t, 105); f.seed();
  f.otherReleases = Array.from({ length: 100 }, (_, i) => ({ id: i + 200, tag_name: `other-${i}` }));
  const result = await f.run({ check: true });
  assert.equal(result.preserved.length, 105); assert.deepEqual(writes(f), []);
  assert(f.calls.some(c => c.url.includes('/releases?per_page=100&page=2')));
  assert(f.calls.some(c => c.url.includes('/assets?per_page=100&page=2')));
});

test('check mode never creates, fills or publishes a release', async t => {
  const f = await fixture(t);
  await assert.rejects(f.run({ check: true }), /missing/); assert.deepEqual(writes(f), []);
  f.seed(); assert.equal((await f.run({ check: true })).state, 'checked'); assert.equal(f.release.draft, true);
  f.release = undefined;
  await assert.rejects(f.run({ check: true }), /does not exist/); assert.deepEqual(writes(f), []);
});

test('stable scoped drafts use the mirror tag and become latest only after verification', async t => {
  const f = await fixture(t); f.newRelease = f.release; f.release = undefined;
  await f.run({ version: 'v1.0.0', scope: 'zellij' });
  assert.equal(writes(f)[0].body.tag_name, 'zellij-v1.0.0');
  assert.equal(writes(f)[0].body.name, 'Zellij v1.0.0');
  assert.equal(writes(f)[0].body.make_latest, 'false');
  assert.deepEqual(writes(f).at(-1).body, { draft: false, make_latest: 'true' });
});

test('wrong channels, duplicate releases and untrusted upload URLs fail before writes', async t => {
  for (const change of [r => { r.prerelease = false; }, r => { r.upload_url = 'https://evil.invalid/upload'; },
    r => { r.upload_url = 'https://uploads.github.com/repos/another/project/releases/123/assets'; },
    r => { r.upload_url = 'https://uploads.github.com/repos/example/project/releases/456/assets'; }]) {
    const f = await fixture(t); change(f.release); await assert.rejects(f.run()); assert.deepEqual(writes(f), []);
  }
  const f = await fixture(t); f.otherReleases = [f.release];
  await assert.rejects(f.run(), /Multiple releases/); assert.deepEqual(writes(f), []);
});

test('a changed local file or replaced preserved asset stops publication', async t => {
  const f = await fixture(t); f.remote = [f.asset('binary.zip')];
  await assert.rejects(f.run({ save: async r => {
    if (r.state === 'inventory-verified') await writeFile(path.join(f.directory, 'file-2.txt'), 'changed');
  } }), /Local asset changed/);
  assert.equal(f.release.draft, true);
  const g = await fixture(t); g.seed();
  await assert.rejects(g.run({ save: async r => {
    if (r.state === 'inventory-verified') g.remote[0].id++;
  } }), /replaced|Duplicate/);
  assert.deepEqual(writes(g), []);
});

test('local checksums, symlinks, directories and unsafe names fail before contacting GitHub', async t => {
  for (const change of [f => writeFile(path.join(f.directory, 'binary.zip'), 'corrupt'),
    f => writeFile(path.join(f.directory, 'binary.zip.sha256'), `${'a'.repeat(64)}  binary.zip\n`),
    f => mkdir(path.join(f.directory, 'nested')), f => writeFile(path.join(f.directory, 'unsafe name'), 'bad'),
    f => symlink(path.join(f.directory, 'binary.zip'), path.join(f.directory, 'link.zip'))]) {
    const f = await fixture(t); await change(f); await assert.rejects(f.run()); assert.deepEqual(f.calls, []);
  }
});

test('GitHub client retries reads, redacts transport details and refuses foreign endpoints', async () => {
  let calls = 0;
  const api = githubClient('synthetic-token', { sleep: async () => {}, fetchImpl: async () => {
    calls++; if (calls < 3) throw new Error('sensitive details');
    return new Response('{}');
  } });
  await api('/repos/example/project/releases'); assert.equal(calls, 3);
  await assert.rejects(api('https://evil.invalid/', { method: 'POST' }), /Untrusted/); assert.equal(calls, 3);
  const failing = githubClient('synthetic-token', { fetchImpl: async () => { throw new Error('secret'); } });
  await assert.rejects(failing('/somewhere', { method: 'POST' }), error => error.message === 'GitHub POST transport interrupted');
});

test('a real socket closed after committing an upload resumes without uploading its bytes again', async t => {
  const f = await fixture(t); let dropped = false;
  const server = createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const upload = req.url.includes('/assets?name=');
    if (upload) {
      const name = new URL(req.url, 'http://localhost').searchParams.get('name');
      assert(!f.remote.some(a => a.name === name));
      const asset = f.asset(name); assert.equal(asset.digest, `sha256:${sha(body)}`); f.remote.push(asset);
      if (!dropped) { dropped = true; req.socket.destroy(); return; }
      res.end(JSON.stringify(asset)); return;
    }
    const response = await f.fetch(`https://api.github.com${req.url}`, {
      method: req.method, redirect: 'error', headers: { Authorization: 'Bearer synthetic-token' },
      ...(body.length ? { body: body.toString() } : {}),
    });
    res.end(await response.text());
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const api = githubClient('synthetic-token', { sleep: async () => {}, fetchImpl: (url, options) => {
    const local = new URL(url); local.protocol = 'http:'; local.host = `127.0.0.1:${server.address().port}`;
    return fetch(local, options);
  } });
  const result = await f.run({ api });
  assert.equal(dropped, true); assert.equal(result.state, 'published'); assert.equal(f.remote.length, 3);
});

test('WinGet ZIP is byte-identical across source timestamps and modes, with readable original manifests', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'zel-winget-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = path.join(root, 'manifests'); await mkdir(source);
  const names = ['Shebka.Zel.installer.yaml', 'Shebka.Zel.locale.en-US.yaml', 'Shebka.Zel.yaml'];
  for (const name of names) await writeFile(path.join(source, name), `# ${name}\n`);
  const first = path.join(root, 'first.zip'), second = path.join(root, 'second.zip');
  await packageWinget(source, first);
  for (const name of names) { await utimes(path.join(source, name), new Date('2030-01-01'), new Date('2030-01-01')); await chmod(path.join(source, name), 0o600); }
  await packageWinget(source, second);
  assert.deepEqual(await readFile(first), await readFile(second));
  const result = JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c',
    'import json,sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps({n:z.read(n).decode() for n in z.namelist()}))', first], { encoding: 'utf8' }));
  assert.deepEqual(result, Object.fromEntries(names.map(name => [name, `# ${name}\n`])));
  await assert.rejects(packageWinget(source, first), { code: 'EEXIST' });
});

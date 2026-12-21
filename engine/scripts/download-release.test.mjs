import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { nativeTargets } from './release-policy.mjs';
import { downloadRelease, downloadTaggedInstallers, releaseAssets } from './download-release.mjs';

const version = 'v0.2.0-rc.1';
const installers = { 'install.sh': Buffer.from('unix installer\n'), 'install.ps1': Buffer.from('windows installer\n') };
async function fixture(t, target = nativeTargets[0]) {
  const root = await mkdtemp(path.join(tmpdir(), 'zel-release-download-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const archive = releaseAssets(version, target)[0];
  const bytes = Buffer.from(`archive bytes for ${target}`);
  const hash = createHash('sha256').update(bytes).digest('hex');
  const files = { ...installers, [archive]: bytes, [`${archive}.sha256`]: Buffer.from(`${hash}  ${archive}\n`),
    SHA256SUMS: Buffer.from(`${hash}  ./${archive}\n`) };
  const calls = [];
  const options = { version, target, repository: 'example/Zellij', destination: path.join(root, 'download'), installers,
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      const name = new URL(url).pathname.split('/').at(-1);
      return new Response(files[name] ?? 'missing', { status: files[name] ? 200 : 404 });
    } };
  return { root, archive, files, options, calls };
}

for (const target of nativeTargets) {
  test(`downloads and verifies the published ${target} archive and installers`, async t => {
    const f = await fixture(t, target);
    const result = await downloadRelease(f.options);
    assert.equal(result.archive.endsWith('.zip'), target.endsWith('windows-msvc'));
    for (const [name, bytes] of Object.entries(f.files)) assert.deepEqual(await readFile(path.join(f.options.destination, name)), bytes);
    assert.equal(f.calls.length, 5);
    assert.ok(f.calls.every(call => call.url.startsWith(`https://github.com/example/Zellij/releases/download/${version}/`)));
    assert.ok(f.calls.every(call => !call.init.headers && call.init.signal));
  });
}

test('shared release scope selects scoped asset URLs', async t => {
  const f = await fixture(t);
  const result = await downloadRelease({ ...f.options, repository: 'mylife-inc/releases', scope: 'zellij' });
  assert.equal(result.base, `https://github.com/mylife-inc/releases/releases/download/zellij-${version}`);
  assert.ok(f.calls.every(call => call.url.startsWith(`${result.base}/`)));
});

test('a previous release verifies against its own tagged installers when current installers changed', async t => {
  const f = await fixture(t);
  const sourceCalls = [];
  const tagged = await downloadTaggedInstallers({ version, repository: 'example/Zellij', fetchImpl: async (url, init) => {
    sourceCalls.push({ url, init });
    return new Response(installers[new URL(url).pathname.split('/').at(-1)]);
  } });
  assert.deepEqual(sourceCalls.map(call => call.url), ['install.sh', 'install.ps1'].map(name =>
    `https://raw.githubusercontent.com/example/Zellij/${version}/engine/scripts/${name}`));
  assert(sourceCalls.every(call => call.init.signal && !call.init.headers));
  const changedCurrent = { 'install.sh': Buffer.from('new Unix home policy'), 'install.ps1': Buffer.from('new Windows home policy') };
  await assert.rejects(downloadRelease({ ...f.options, installers: changedCurrent }), /differs from the tagged source/);
  await assert.rejects(access(f.options.destination));
  const result = await downloadRelease({ ...f.options, installers: tagged });
  assert.deepEqual(result.contents['install.sh'], installers['install.sh']);
  assert.deepEqual(result.contents['install.ps1'], installers['install.ps1']);
});

test('tagged installers use the previous layout only after a 404 on the first file', async () => {
  const calls = [];
  const result = await downloadTaggedInstallers({ version, repository: 'example/Zellij', fetchImpl: async url => {
    calls.push(url.split(version + '/')[1]);
    if (url.includes('/engine/')) return new Response(null, { status: 404 });
    return new Response(installers[url.split('/').at(-1)]);
  } });
  assert.deepEqual(calls, ['engine/scripts/install.sh', 'scripts/install.sh', 'scripts/install.ps1']);
  assert.deepEqual(result, installers);
  for (const status of [403, 500]) {
    let attempts = 0;
    await assert.rejects(downloadTaggedInstallers({ version, repository: 'example/Zellij', fetchImpl: async () => {
      attempts++;
      return new Response(null, { status });
    } }));
    assert.equal(attempts, 1);
  }
});

test('tagged installer source refuses invalid references, missing and oversized files', async () => {
  let calls = 0;
  const options = { version, repository: 'example/Zellij', fetchImpl: async () => { calls++; return new Response('missing', { status: 404 }); } };
  await assert.rejects(downloadTaggedInstallers({ ...options, version: '../main' }));
  await assert.rejects(downloadTaggedInstallers({ ...options, repository: 'example/Zellij\n' }));
  assert.equal(calls, 0);
  await assert.rejects(downloadTaggedInstallers(options), /Download failed \(404\)/);
  assert.equal(calls, 2);
  await assert.rejects(downloadTaggedInstallers({ ...options, fetchImpl: async () => new Response(Buffer.alloc(1024 * 1024 + 1)) }), /size limit/);
});

test('recovers a reset connection and a partial body without mixing archive bytes', async t => {
  const f = await fixture(t);
  let attempts = 0;
  const result = await downloadRelease({ ...f.options, fetchImpl: async (url, init) => {
    if (url.endsWith(`/${f.archive}`)) {
      attempts++;
      if (attempts === 1) throw new TypeError('fetch failed', { cause: Object.assign(new Error('read reset'), { code: 'ECONNRESET' }) });
      if (attempts === 2) return { ok: true, body: (async function* () {
        yield Buffer.from('incomplete bytes must be discarded');
        throw Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' });
      })() };
    }
    return f.options.fetchImpl(url, init);
  } });
  assert.equal(attempts, 3);
  assert.deepEqual(result.contents[f.archive], f.files[f.archive]);
  assert.deepEqual(await readFile(path.join(f.options.destination, f.archive)), f.files[f.archive]);
});

test('bounds network retries and saves nothing when the connection never recovers', async t => {
  const f = await fixture(t);
  let attempts = 0;
  await assert.rejects(downloadRelease({ ...f.options, fetchImpl: async () => {
    attempts++;
    throw new DOMException('Request timed out', 'TimeoutError');
  } }), error => {
    assert.match(error.message, new RegExp(f.archive.replaceAll('.', '\\.')));
    assert.match(error.message, /example\/Zellij/);
    assert.equal(error.cause.name, 'TimeoutError');
    return true;
  });
  assert.equal(attempts, 3);
  await assert.rejects(access(f.options.destination));
});

test('does not retry missing assets, oversized assets or integrity failures', async t => {
  for (const [change, expectedCalls] of [
    [f => { delete f.files[f.archive]; }, 1],
    [f => { f.files['install.sh'] = Buffer.alloc(1024 * 1024 + 1); }, 4],
    [f => { f.files[f.archive] = Buffer.from('corrupt'); }, 5],
    [f => { f.files['install.ps1'] = Buffer.from('changed installer'); }, 5],
  ]) {
    const f = await fixture(t);
    change(f);
    await assert.rejects(downloadRelease(f.options));
    assert.equal(f.calls.length, expectedCalls);
    await assert.rejects(access(f.options.destination));
  }
});

test('rejects corrupt, missing, ambiguous and mismatched assets without saving them', async t => {
  const cases = [
    f => { f.files[f.archive] = Buffer.from('corrupt archive'); },
    f => { delete f.files[`${f.archive}.sha256`]; },
    f => { f.files.SHA256SUMS = Buffer.from('malformed'); },
    f => { f.files.SHA256SUMS = Buffer.concat([f.files.SHA256SUMS, f.files.SHA256SUMS]); },
    f => { f.files.SHA256SUMS = Buffer.from(`${'0'.repeat(64)}  ${f.archive}\n`); },
    f => { f.files['install.sh'] = Buffer.from('different installer'); },
    f => { f.files['install.ps1'] = Buffer.from('different installer'); },
    f => { f.files['install.sh'] = Buffer.alloc(1024 * 1024 + 1); },
  ];
  for (const change of cases) {
    const f = await fixture(t);
    change(f);
    await assert.rejects(downloadRelease(f.options));
    await assert.rejects(access(f.options.destination));
  }
});

test('invalid references fail before downloading and existing directories remain untouched', async t => {
  const f = await fixture(t);
  for (const invalid of [{ version: '../bad' }, { target: 'unknown' }, { repository: 'example/repo\n' }, { scope: '../bad' }]) {
    await assert.rejects(downloadRelease({ ...f.options, ...invalid }));
  }
  assert.equal(f.calls.length, 0);
  await mkdir(f.options.destination);
  await writeFile(path.join(f.options.destination, 'keep'), 'authored');
  await assert.rejects(downloadRelease(f.options), { code: 'EEXIST' });
  assert.equal(await readFile(path.join(f.options.destination, 'keep'), 'utf8'), 'authored');
});

test('published image acceptance pulls and executes exactly four pinned variants', async t => {
  const f = await fixture(t);
  const bin = path.join(f.root, 'bin'); await mkdir(bin);
  const log = path.join(f.root, 'docker.jsonl');
  const engine = JSON.parse(await readFile('engine/packages/zellij/package.json', 'utf8'));
  const manifest = await readFile('cli/Cargo.toml', 'utf8');
  const currentVersion = `v${manifest.match(/\[workspace\.package\][\s\S]*?version = "([^"]+)"/)[1]}`;
  const program = `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.DOCKER_TEST_LOG, JSON.stringify(args)+'\\n');
if (args[0] === 'image') console.log(process.arch === 'arm64' ? 'arm64' : 'amd64');
if (args[0] === 'run' && args.includes('context')) {
  const schema = JSON.parse(fs.readFileSync('cli/crates/zellij-core/generated/schema.json', 'utf8'));
  if (process.env.DOCKER_TEST_SCHEMA_DRIFT === 'true') schema.sectionPresets = {};
  console.log(JSON.stringify(schema));
} else if (args[0] === 'run') {
  const tag = args[3];
  const features = tag.endsWith('-all') ? ['maths','diagrams'] : tag.endsWith('-maths') ? ['maths'] : tag.endsWith('-diagrams') ? ['diagrams'] : [];
  console.log(JSON.stringify({engine: ${JSON.stringify(engine)}, wrapper: {zellij: {features}}}));
}
`;
  await writeFile(path.join(bin, 'docker'), program, { mode: 0o755 });
  const env = { ...process.env,
    PATH: `${bin}:${path.dirname(process.execPath)}:${process.env.PATH}`, DOCKER_TEST_LOG: log,
    VERSION: currentVersion, RELEASE_IMAGE: 'ghcr.io/example/zellij-base' };
  execFileSync(process.execPath, ['engine/scripts/check-published-images.mjs'], { env });
  const calls = (await readFile(log, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  const expected = ['', '-maths', '-diagrams', '-all'].map(suffix => `ghcr.io/example/zellij-base:${currentVersion.slice(1)}${suffix}`);
  assert.deepEqual(calls.filter(args => args[0] === 'pull').map(args => args[1]), expected);
  assert.deepEqual(calls.filter(args => args[0] === 'run').map(args => args.slice(0, 4)), expected.flatMap(image => [
    ['run', '--rm', '--network=none', image], ['run', '--rm', '--network=none', image],
  ]));
  assert.deepEqual(calls.filter(args => args.includes('context')), expected.map(image => [
    'run', '--rm', '--network=none', image, 'node', '/opt/zellij/bin/zellij.mjs', 'context', '--json',
  ]));
  assert.throws(() => execFileSync(process.execPath, ['engine/scripts/check-published-images.mjs'], {
    env: { ...env, DOCKER_TEST_SCHEMA_DRIFT: 'true' }, stdio: 'pipe', maxBuffer: 8 * 1024 * 1024,
  }), error => error.status === 1 && error.stderr.toString().includes('published authoring model and presets'));
});

// Keep public Next PDF orchestration injectable: these tests never run a browser,
// Docker, installer or real public download.
async function nextPdfFixture(t, websites = false) {
  const { verifyPublishedNextPdf } = await import('./check-published-next-pdf.mjs');
  const { verifyPublishedWebsites } = await import('./check-published-websites.mjs');
  const f = await fixture(t);
  const calls = [];
  const options = { version: 'v0.2.0-rc.8', repository: 'example/Zellij',
    imageRepository: 'ghcr.io/example/zellij-base', captures: path.join(f.root, 'captures') };
  let downloadRoot;
  const hooks = {
    environment: { PATH: '/fixture', GITHUB_TOKEN: 'fixture-token', GH_TOKEN: 'fixture-token',
      ZEL_INSECURE_SKIP_CHECKSUM: 'true', ZELLIJ_IMAGE: 'wrong:latest', DOCKER_CONTEXT: 'default' },
    download: async args => {
      calls.push({ tool: 'download', args }); downloadRoot = path.dirname(args.destination);
      await mkdir(args.destination);
      await writeFile(path.join(args.destination, 'install.sh'), 'fixture installer');
      return { base: 'https://github.com/example/Zellij/releases/download/v0.2.0-rc.8',
        archive: `zel-v0.2.0-rc.8-${args.target}.tar.gz`, hash: 'a'.repeat(64) };
    },
    run: (tool, args, execution) => {
      calls.push({ tool, args, execution });
      if (args[0] === '--version') return 'zel 0.2.0-rc.8\n';
      if (tool === 'docker' && args[0] === 'image') return JSON.stringify([{ Architecture: process.arch === 'arm64' ? 'arm64' : 'amd64',
        RepoDigests: [`ghcr.io/example/zellij-base@sha256:${'b'.repeat(64)}`] }]);
      return '';
    },
  };
  return { ...f, options, hooks, calls, verify: () => (websites ? verifyPublishedWebsites : verifyPublishedNextPdf)(options, hooks), downloadRoot: () => downloadRoot };
}

test('public Next PDF gate installs checked bytes and pins the exact published engine', async t => {
  const f = await nextPdfFixture(t);
  const receipt = await f.verify();
  assert.equal(receipt.version, f.options.version);
  assert.equal(receipt.archive_sha256, 'a'.repeat(64));
  assert.equal(receipt.engine, 'ghcr.io/example/zellij-base:0.2.0-rc.8');
  assert.deepEqual(JSON.parse(await readFile(path.join(f.options.captures, 'published.json'), 'utf8')), receipt);
  const install = f.calls.find(c => c.tool === 'sh');
  assert.equal(install.execution.env.ZEL_VERSION, 'v0.2.0-rc.8');
  assert.equal(install.execution.env.ZEL_RELEASE_BASE_URL, 'https://github.com/example/Zellij/releases/download/v0.2.0-rc.8');
  const driver = f.calls.find(c => c.args[0] === 'engine/scripts/check-next-pdf.mjs');
  assert.equal(driver.args[1], path.join(install.execution.env.ZEL_INSTALL_DIR, 'zel'));
  assert.deepEqual(f.calls.filter(c => c.tool === 'docker').map(c => c.args), [
    ['pull', receipt.engine], ['image', 'inspect', receipt.engine],
  ]);
  for (const call of f.calls.filter(c => c.execution)) {
    const env = call.execution.env;
    for (const key of ['GH_TOKEN', 'GITHUB_TOKEN', 'ZEL_INSECURE_SKIP_CHECKSUM']) assert.equal(env[key], undefined);
    assert.equal(env.ZELLIJ_IMAGE, receipt.engine); assert.equal(env.DOCKER_CONTEXT, 'default');
  }
  await assert.rejects(access(f.downloadRoot()));
});

test('public Next PDF gate rejects invalid pins before installation or runtime access', async t => {
  for (const change of [{ version: 'main' }, { imageRepository: 'ghcr.io/example/zellij-base:latest' }]) {
    const f = await nextPdfFixture(t); Object.assign(f.options, change);
    await assert.rejects(f.verify()); assert.equal(f.calls.length, 0);
  }
});

test('public Next PDF gate stops before PDF execution for wrong binary or engine', async t => {
  for (const fault of ['version', 'architecture', 'digest']) {
    const f = await nextPdfFixture(t), run = f.hooks.run;
    f.hooks.run = (tool, args, options) => {
      const result = run(tool, args, options);
      if (fault === 'version' && args[0] === '--version') return 'zel 0.2.0-rc.7\n';
      if (tool === 'docker' && args[0] === 'image') {
        const engine = JSON.parse(result);
        if (fault === 'architecture') engine[0].Architecture = 'wrong';
        if (fault === 'digest') engine[0].RepoDigests = [];
        return JSON.stringify(engine);
      }
      return result;
    };
    await assert.rejects(f.verify());
    assert(!f.calls.some(c => c.args[0] === 'engine/scripts/check-next-pdf.mjs'));
    if (fault === 'version') assert(!f.calls.some(c => c.tool === 'docker'));
    await assert.rejects(access(f.downloadRoot()));
  }
});

test('public Next PDF gate retains identity evidence and propagates driver failures', async t => {
  const f = await nextPdfFixture(t), run = f.hooks.run;
  f.hooks.run = (tool, args, options) => {
    if (args[0] === 'engine/scripts/check-next-pdf.mjs') throw new Error('PDF download regression');
    return run(tool, args, options);
  };
  await assert.rejects(f.verify(), /PDF download regression/);
  assert.equal(JSON.parse(await readFile(path.join(f.options.captures, 'published.json'), 'utf8')).engine, 'ghcr.io/example/zellij-base:0.2.0-rc.8');
  await assert.rejects(access(f.downloadRoot()));
});


test('public website gate uses the downloaded CLI, exact engine and tagged website driver', async t => {
  const f = await nextPdfFixture(t, true);
  const receipt = await f.verify();
  const install = f.calls.find(c => c.tool === 'sh');
  const driver = f.calls.find(c => c.args[0] === 'engine/scripts/check-website-release.mjs');
  assert.equal(driver.args[1], path.join(install.execution.env.ZEL_INSTALL_DIR, 'zel'));
  assert.equal(driver.execution.env.ZELLIJ_IMAGE, receipt.engine);
  assert.equal(receipt.archive_sha256, 'a'.repeat(64));
  assert(!f.calls.some(c => c.args[0] === 'engine/scripts/check-next-pdf.mjs'));
  for (const call of f.calls.filter(c => c.execution)) {
    for (const key of ['GITHUB_TOKEN', 'GH_TOKEN', 'ZEL_INSECURE_SKIP_CHECKSUM']) assert.equal(call.execution.env[key], undefined);
  }
  await assert.rejects(access(f.downloadRoot()));
});

test('public website gate retains downloaded identities and propagates browser failures', async t => {
  const f = await nextPdfFixture(t, true), run = f.hooks.run;
  f.hooks.run = (tool, args, options) => {
    if (args[0] === 'engine/scripts/check-website-release.mjs') throw new Error('Website navigation regression');
    return run(tool, args, options);
  };
  await assert.rejects(f.verify(), /Website navigation regression/);
  assert.equal(JSON.parse(await readFile(path.join(f.options.captures, 'published.json'), 'utf8')).archive_sha256, 'a'.repeat(64));
  await assert.rejects(access(f.downloadRoot()));
});

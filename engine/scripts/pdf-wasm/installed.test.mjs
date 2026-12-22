// Real reviewed PDF package, served locally; renderer shell remains a fixture.
// Public-download acceptance is separate; this suite explicitly selects cached PDF.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { installCachedRenderer } from '../fixtures/install-cached-renderer.mjs';
import { withPreview, waitForValue } from './preview-watch.mjs';

const repo = process.cwd();
const zel = path.join(repo, `cli/target/debug/zel${process.platform === 'win32' ? '.exe' : ''}`);
const packageRoot = path.resolve(process.env.ZEL_PDF_RELEASE_TOOLCHAIN ?? 'engine/test-results/pdf-release/toolchain');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = async p => JSON.parse(await readFile(p, 'utf8'));
const packageReceipt = await json(path.join(packageRoot, 'verification.json'));
const version = packageReceipt.version;
const platform = `${process.platform === 'win32' ? 'win' : process.platform}-${process.arch}`;
const root = await mkdtemp(path.join(os.tmpdir(), 'zel-pdf-installed-'));
const home = path.join(root, 'home café 日本');
const site = path.join(root, 'book café 日本');
const emptyPath = path.join(root, 'empty');
const archiveRoot = path.join(root, 'archives');
const requests = [];
let passed = 0;
const evidencePath = path.join(repo, 'engine/test-results/pdf-installed/verification.json');
await rm(evidencePath, { force: true });
let base;

function launch(args, extra = {}) {
  const env = { ...process.env, PATH: emptyPath, ZELLIJ_HOME: home,
    ZEL_PDF_BASE_URL: `${base}pdf/`, ZEL_ENGINE_BASE_URL: `${base}renderer/`,
    ZEL_PDF_BACKEND: 'cached', ...extra };
  delete env.ZEL_ENGINE_CACHE;
  const child = spawn(zel, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '';
  child.stdout.on('data', b => { stdout += b; });
  child.stderr.on('data', b => { stderr += b; });
  const done = new Promise((resolve, reject) => {
    const timer = args.includes('--watch') ? undefined : setTimeout(() => {
      child.kill();
      reject(new Error(`CLI deadline: ${stdout}${stderr}`));
    }, 120_000);
    child.once('error', e => { clearTimeout(timer); reject(e); });
    child.once('close', (code, signal) => { clearTimeout(timer); resolve({ code, signal, stdout, stderr }); });
  });
  return { child, done, output: () => stdout + stderr };
}
async function good(args, env) {
  const result = await launch(args, env).done;
  assert.equal(result.code, 0, result.stderr);
  return result;
}
function archive(input, output) {
  execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c',
    "import sys; from pathlib import Path; sys.path.insert(0,sys.argv[1]); import distribution; distribution.archive(Path(sys.argv[2]),Path(sys.argv[3]))",
    path.join(repo, 'engine/scripts/pdf-wasm'), input, output], { timeout: 120_000 });
}
async function checksum(file) { await writeFile(file + '.sha256', `${hash(await readFile(file))}  ${path.basename(file)}\n`); }

async function fixture() {
  await mkdir(emptyPath); await mkdir(archiveRoot);
  await cp(path.join(repo, 'engine/scripts/fixtures/pdf-book'), site, { recursive: true });
  const manifestBytes = await readFile(path.join(packageRoot, 'package/manifest.json'));
  const manifest = JSON.parse(manifestBytes);
  assert.equal(manifest.format, 2);
  assert.equal(manifest.kind, 'zellij-pdf-toolchain');
  assert.equal(manifest.redistribution_review_complete, true);
  assert.equal(packageReceipt.redistributionReviewComplete, true);
  assert.equal(hash(manifestBytes), packageReceipt.manifestSha256);
  assert.deepEqual(manifest.source_archive, packageReceipt.sourceArchive);
  assert.equal(manifest.source_archive.name, `zel-pdf-sources-v${version}.tar.gz`);
  assert.equal(packageReceipt.archive.name, `zel-pdf-v${version}.tar.gz`);
  const archiveBytes = await readFile(path.join(packageRoot, packageReceipt.archive.name));
  assert.equal(archiveBytes.length, packageReceipt.archive.bytes);
  assert.equal(hash(archiveBytes), packageReceipt.archive.sha256);
  await writeFile(path.join(archiveRoot, packageReceipt.archive.name), archiveBytes);
  await cp(path.join(packageRoot, packageReceipt.archive.name + '.sha256'),
    path.join(archiveRoot, packageReceipt.archive.name + '.sha256'));
  const cache = await installCachedRenderer(zel, path.join(root, 'renderer'), path.join(repo, 'engine/scripts/fixtures/build-cached-engine.mjs'));
  const rendererArchive = path.join(archiveRoot, `zel-renderer-v${version}-${platform}.tar.gz`);
  archive(path.join(cache, `${version}-${platform}`), rendererArchive); await checksum(rendererArchive);
  return manifest;
}

test('installed CLI uses cached PDF execution and its verified private Node', { timeout: 600_000 }, async t => {
  t.after(async () => { await rm(root, { recursive: true, force: true }); });
  const manifest = await fixture();
  const server = createServer((req, res) => {
    requests.push(req.url);
    const name = req.url.split('/').pop();
    if (!/^(zel-pdf-v|zel-renderer-v)[A-Za-z0-9.-]+\.tar\.gz(?:\.sha256)?$/.test(name)) { res.writeHead(404).end(); return; }
    createReadStream(path.join(archiveRoot, name)).on('error', () => res.destroy()).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/`;
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });

  await t.test('native check and offline cache miss never download', async () => {
    await good(['pdf', site, '--check', '--offline']);
    const config = path.join(site, 'zel.yaml');
    const original = await readFile(config, 'utf8');
    // Diagnose an enabled PDF site without building or creating its cache.
    await writeFile(config, original + '\npdf: {enabled: true}\n');
    const diagnosis = JSON.parse((await good(['doctor', site, '--json'])).stdout);
    assert.equal(diagnosis.runtime.status, 'not_required');
    assert.equal(diagnosis.pdf_engine.status, 'download_required');
    assert.equal(diagnosis.rich_engine.status, 'download_required');
    const result = await launch(['pdf', site, '--offline']).done;
    assert.notEqual(result.code, 0); assert.match(result.stderr, /not cached/);
    assert.deepEqual(requests, []);
    await assert.rejects(readdir(home), { code: 'ENOENT' });
    passed++;
  });
  await t.test('cold PDF downloads both packages with an empty PATH and records the real backend', async () => {
    await good(['pdf', site]);
    assert.equal(requests.length, 4);
    assert(requests.some(p => p.includes('/renderer/')));
    const receipt = await json(path.join(site, 'pdf/pdf.json'));
    assert.equal(receipt.backend, 'luahbtex-wasm');
    assert.equal(receipt.toolchain_manifest_sha256, packageReceipt.manifestSha256);
    assert.equal(receipt.pdf_sha256, hash(await readFile(path.join(site, 'pdf/book.pdf'))));
    assert.equal(receipt.node, process.version);
    assert.equal(receipt.engine_release, '2026-f5d94438a7c75a23');
    for (const key of ['resource_lock_sha256', 'format_sha256', 'font_metadata_sha256']) {
      assert.match(receipt[key], /^[a-f0-9]{64}$/);
    }
    assert.deepEqual(receipt.source_archive, manifest.source_archive);
    assert.equal(receipt.toolchain_image, undefined);
    const diagnosis = JSON.parse((await good(['doctor', site, '--json'])).stdout);
    assert.equal(diagnosis.pdf_engine.status, 'cached');
    assert.equal(diagnosis.rich_engine.status, 'cached');
    passed++;
  });
  await t.test('offline alias and PDF-enabled build reuse both caches and preserve output on corruption', async () => {
    await good(['export', 'pdf', site, '--offline']);
    await good(['build', site, '--pdf', '--offline']);
    assert.equal(requests.length, 4);
    const publication = await json(path.join(site, 'site/_zellij/book.json'));
    const receipt = await json(path.join(site, 'site/_zellij/pdf/pdf.json'));
    assert.equal(receipt.revision, publication.revision);
    const before = await readFile(path.join(site, 'site/_zellij/pdf/book.pdf'));
    const node = path.join(home, 'cache/engines', `${version}-${platform}`, process.platform === 'win32' ? 'node.exe' : 'node');
    await rename(node, node + '.saved');
    try {
      const result = await launch(['build', site, '--pdf', '--offline']).done;
      assert.notEqual(result.code, 0); assert.match(result.stderr, /Rich renderer/);
      const diagnosis = await launch(['doctor', site, '--json']).done;
      assert.notEqual(diagnosis.code, 0);
      assert.match(JSON.parse(diagnosis.stdout).error.message, /Rich renderer/);
      assert.deepEqual(await readFile(path.join(site, 'site/_zellij/pdf/book.pdf')), before);
      assert.equal(requests.length, 4);
    } finally { await rename(node + '.saved', node); }
    passed++;
  });
  await t.test('watched preview rebuilds cached PDFs offline and serves the matching download', async () => {
    const run = launch(['view', site, '--pdf', '--offline', '--watch', '--no-open', '--port', '0']);
    await withPreview(run, async phase => {
      const receiptPath = path.join(site, 'site/_zellij/pdf/pdf.json');
      const url = await phase('initial PDF build', signal => waitForValue(signal,
        () => run.output().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]));
      const download = (name, receipt) => phase(name, async signal => {
        const response = await fetch(url + '/_zellij/pdf/book.pdf', { signal });
        assert.equal(response.status, 200);
        const bytes = Buffer.from(await response.arrayBuffer());
        assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
        assert.equal(hash(bytes), receipt.pdf_sha256);
      }, 15_000);
      const before = await json(receiptPath);
      await download('first PDF download', before);
      const file = path.join(site, 'content/principles.md');
      await writeFile(file, await readFile(file, 'utf8') + '\nA saved revision for the offline preview.\n');
      const after = await phase('offline PDF rebuild', signal => waitForValue(signal, async () => {
        try {
          const current = await json(receiptPath);
          if (current.revision && current.revision !== before.revision) return current;
        } catch (error) {
          // The publication directory can be absent briefly during its swap.
          if (error.code !== 'ENOENT') throw error;
        }
      }));
      assert.notEqual(after.pdf_sha256, before.pdf_sha256);
      assert.equal(after.pdf_sha256, hash(await readFile(path.join(site, 'site/_zellij/pdf/book.pdf'))));
      await download('rebuilt PDF download', after);
      assert.equal(requests.length, 4);
    });
    passed++;
  });
  assert.equal(passed, 4, 'Do not emit a passing receipt for failed subtests');
  const evidence = { schemaVersion: 1, compilerReviewComplete: true, rendererFixtureOnly: true,
    publicDownloadVerified: false, archive: packageReceipt.archive, sourceArchive: packageReceipt.sourceArchive,
    manifestSha256: packageReceipt.manifestSha256,
    platform: `${process.platform}-${process.arch}`, cases: passed, emptyPath: true,
    privateNodeReused: true, coldRequests: requests.length, offlineWatchRebuilt: true };
  await mkdir(path.join(repo, 'engine/test-results/pdf-installed'), { recursive: true });
  await writeFile(evidencePath, JSON.stringify(evidence, null, 2) + '\n');
});

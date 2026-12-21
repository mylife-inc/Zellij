// Real flat-folder watch/preview sessions must not silently switch to content/.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const windows = process.platform === 'win32';
const binary = path.resolve(process.argv[2] || `cli/target/debug/zel${windows ? '.exe' : ''}`);
const temp = await mkdtemp(path.join(tmpdir(), 'zellij-watch-layout-'));
const consoleRunner = path.join(temp, 'console.exe');
const env = { ...process.env, PATH: path.join(temp, 'no-tools') };
const snapshot = async root => {
  const result = {};
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const file = path.join(entry.parentPath, entry.name);
      result[path.relative(root, file)] = createHash('sha256').update(await readFile(file)).digest('hex');
    }
  }
  return result;
};
async function session(command, layout) {
  const root = path.join(temp, `${command}-${layout}`);
  const output = path.join(temp, `${command}-${layout}-site`);
  const config = path.join(root, layout === 'explicit' ? '.preview.yaml' : 'zel.yaml');
  const original = layout === 'bare' ? null : 'name: Original flat title\n';
  await mkdir(path.join(root, 'content'), { recursive: true });
  await writeFile(path.join(root, 'index.md'), '# Original flat home\n');
  await writeFile(path.join(root, 'content/index.md'), '# Nested home\n');
  if (original !== null) await writeFile(config, original);
  // An explicit named configuration continues to ignore an invalid default.
  if (layout === 'explicit') await writeFile(path.join(root, 'zel.yaml'), 'invalid default: [');
  const selected = layout === 'explicit' ? ['--config', config] : [root];
  const args = [command, ...selected, '--target', 'portable', ...(command === 'view' ? ['--watch', '--no-open', '--port', '0', '--out', output] : [])];
  const child = spawn(windows ? consoleRunner : binary, windows ? [binary, ...args] : args, { env, stdio: ['pipe', 'pipe', 'pipe'] });
  let stdout = '', stderr = '', exit;
  child.stdout.on('data', data => stdout += data);
  child.stderr.on('data', data => stderr += data);
  const closed = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => { exit = { code, signal }; resolve(exit); });
  });
  const until = async (predicate, label) => {
    const deadline = Date.now() + 15000;
    while (!await predicate()) {
      assert(!exit && Date.now() < deadline, `${label}\n${stdout}\n${stderr}`);
      await delay(50);
    }
  };
  const passes = () => stdout.split('Validation passed.').length - 1;
  try {
    await until(() => command === 'view' ? stdout.includes('Serving at ') : stdout.includes('Watching ') && passes() === 1, 'initial readiness');
    const url = command === 'view' ? stdout.match(/Serving at (http:\/\/\S+)/)[1] : null;
    const status = () => fetch(`${url}_zellij/preview.json`).then(r => r.json());
    const before = url ? await status() : null;
    const bytes = url ? await snapshot(output) : null;
    await writeFile(config, 'version: 1\nrenderer: portable\n');
    await until(async () => stderr.includes('site layout changed') || (url ? (await status()).version !== before.version : passes() > 1), 'layout change reported');
    assert.match(stderr, /site layout changed.*restart watching/, `${command}/${layout}: the running session must keep its initial layout`);
    if (url) {
      const current = await status();
      assert.match(current.error, /site layout changed/);
      assert.equal(current.version, before.version);
      assert.deepEqual(await snapshot(output), bytes);
      assert((await fetch(url).then(r => r.text())).includes('Original flat home'));
    } else {
      assert.equal(passes(), 1, 'validation must not silently select the nested layout');
    }
    if (original === null) await rm(config); else await writeFile(config, original);
    await writeFile(path.join(root, 'index.md'), '# Recovered flat home\n');
    await until(async () => url ? (await status()).version !== before.version && !(await status()).error : passes() === 2, 'recovery after restoring the layout');
    if (url) assert((await fetch(url).then(r => r.text())).includes('Recovered flat home'));
    assert.equal(await readFile(path.join(root, 'content/index.md'), 'utf8'), '# Nested home\n');
    console.log(`${command}/${layout}: rejects flat-to-versioned changes, preserves the session and recovers without restart.`);
  } finally {
    if (!exit) { if (windows) child.stdin.end('stop\n'); else child.kill('SIGINT'); }
    const result = await Promise.race([closed, delay(12000, undefined, { ref: false }).then(() => { child.kill(); throw new Error('watch did not stop'); })]);
    assert.equal(result.code, 0, stderr);
  }
}
try {
  if (windows) execFileSync('rustc', ['--edition=2024', 'engine/scripts/fixtures/preview-console.rs', '-o', consoleRunner], { stdio: 'inherit' });
  for (const command of ['watch', 'view']) for (const layout of ['bare', 'legacy', 'explicit']) await session(command, layout);
} finally {
  await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}

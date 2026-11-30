// Real Windows deny-delete handles; no production changes or installed tools.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { build } from 'esbuild';

assert.equal(process.platform, 'win32', 'This acceptance requires a real Windows host');
const root = await mkdtemp(path.join(os.tmpdir(), 'zellij-windows-lock-'));
const file = path.join(root, 'marker café.json');
const locker = path.join(root, 'lock.ps1');
let child;
let closed;
let startupError;
let watcher;
async function until(check, label) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (startupError) throw startupError;
    if (await check()) return;
    await delay(10);
  }
  throw new Error(`Windows lock fixture timed out: ${label}`);
}
async function hold(target = file, script = locker) {
  let output = '', errors = '';
  startupError = undefined;
  child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, target], { stdio: ['pipe', 'pipe', 'pipe'] });
  closed = new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal })));
  child.on('error', error => { startupError = error; });
  child.stdin.on('error', error => { startupError = error; });
  child.stdout.on('data', bytes => { output += bytes; });
  child.stderr.on('data', bytes => { errors += bytes; });
  await until(() => {
    assert.equal(child.exitCode, null, errors);
    return output.includes('LOCKED');
  }, 'deny-delete handle acquired');
}
async function release() {
  if (!child) return;
  if (child.exitCode === null && child.signalCode === null) child.stdin.end('release\n');
  let timer;
  const result = await Promise.race([closed, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Windows lock handle release timed out')), 10000);
  })]).finally(() => clearTimeout(timer));
  assert.equal(result.code, 0);
  child = undefined;
}
try {
  await build({ entryPoints: ['engine/packages/zellij/src/cli/write-prepared-file.ts'], bundle: true,
    platform: 'node', format: 'esm', outfile: path.join(root, 'writer.mjs') });
  const { writePreparedFile } = await import(pathToFileURL(path.join(root, 'writer.mjs')).href);
  await writeFile(locker, `$ErrorActionPreference = 'Stop'\n$stream = [System.IO.FileStream]::new($args[0], [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)\ntry { [Console]::WriteLine('LOCKED'); [Console]::ReadLine() | Out-Null } finally { $stream.Dispose() }\n`);
  await writeFile(file, 'previous');
  await hold();
  const once = path.join(root, 'once.tmp');
  await writeFile(once, 'baseline');
  await assert.rejects(rename(once, file), error => ['EPERM', 'EACCES', 'EBUSY'].includes(error.code));
  assert.equal(await readFile(file, 'utf8'), 'previous');
  await rm(once);
  await Promise.all([writePreparedFile(file, 'replacement'), delay(100).then(release)]);
  assert.equal(await readFile(file, 'utf8'), 'replacement');
  await hold();
  await assert.rejects(writePreparedFile(file, 'must not replace'), error => ['EPERM', 'EACCES', 'EBUSY'].includes(error.code));
  assert.equal(await readFile(file, 'utf8'), 'replacement');
  assert(!(await readdir(root)).some(name => name.endsWith('.tmp')));
  await release();
  console.log('Windows prepared-file locks: one-shot rename fails; transient lock recovers; persistent lock preserves output and removes temporary files.');

  const directoryLocker = path.join(root, 'lock-directory.ps1');
  await writeFile(directoryLocker, `$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class DirectoryLock {
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true, ExactSpelling=true)]
  public static extern SafeFileHandle CreateFileW(string path, uint access, uint share, IntPtr security, uint disposition, uint flags, IntPtr template);
}
'@
# Request read access, not a metadata-only handle; omit FILE_SHARE_DELETE.
$handle = [DirectoryLock]::CreateFileW($args[0], [uint32]2147483648, 3, [IntPtr]::Zero, 3, 0x02000000, [IntPtr]::Zero)
if ($handle.IsInvalid) { throw [System.ComponentModel.Win32Exception]::new([System.Runtime.InteropServices.Marshal]::GetLastWin32Error()) }
try { [Console]::WriteLine('LOCKED'); [Console]::ReadLine() | Out-Null } finally { $handle.Dispose() }
`);
  // The unbundled engine graph is for Next's compiler, not Node's ESM loader.
  // Bundle this test entry with the same dependency boundary as the CLI.
  const watchModule = path.join(root, 'watch.mjs');
  await build({ entryPoints: ['engine/packages/zellij/src/cli/watch-preparation.ts'], bundle: true,
    platform: 'node', format: 'esm', outfile: watchModule,
    external: ['react', 'react-dom', 'next', 'next/*', 'remark-math', 'rehype-mathjax', 'mermaid'],
    banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
  });
  const { watchPreparation } = await import(pathToFileURL(watchModule).href);
  const app = path.join(root, 'app');
  const content = path.join(app, 'content');
  await mkdir(path.join(content, 'assets'), { recursive: true });
  await writeFile(path.join(content, 'site.yaml'), 'name: Windows asset locks\n');
  await writeFile(path.join(content, 'assets/logo.svg'), '<svg>previous</svg>');
  const errors = [];
  watcher = await watchPreparation({ appRoot: app, contentDir: content, onWarning: () => {} }, {
    intervalMs: 50, onError: error => errors.push(error),
  });
  const output = path.join(app, 'public/_zellij');
  const served = path.join(output, 'assets');
  const revision = await readFile(path.join(output, 'dev-revision.json'), 'utf8');
  const manifest = await readFile(path.join(output, 'asset-manifest.json'), 'utf8');
  await hold(served, directoryLocker);
  await assert.rejects(rename(served, path.join(root, 'one-shot-assets')), error => ['EPERM', 'EACCES', 'EBUSY'].includes(error.code));
  await writeFile(path.join(content, 'assets/logo.svg'), '<svg>replacement</svg>');
  await until(() => errors.length === 1, 'asset rename lock reported');
  await delay(250); // span more than one debounced retry while the lock remains held
  assert.equal(errors.length, 1, 'identical lock errors should be reported once');
  assert.equal(await readFile(path.join(served, 'logo.svg'), 'utf8'), '<svg>previous</svg>');
  assert.equal(await readFile(path.join(output, 'dev-revision.json'), 'utf8'), revision);
  assert.equal(await readFile(path.join(output, 'asset-manifest.json'), 'utf8'), manifest);
  await release(); // no extra source edit or restart
  await until(async () => await readFile(path.join(output, 'dev-revision.json'), 'utf8') !== revision, 'asset recovery after lock release');
  assert.equal(await readFile(path.join(served, 'logo.svg'), 'utf8'), '<svg>replacement</svg>');
  assert.notEqual(await readFile(path.join(output, 'asset-manifest.json'), 'utf8'), manifest);
  await watcher.close(); watcher = undefined;
  assert(!(await readdir(output)).some(name => name.startsWith('.assets-')));
  console.log('Windows asset-directory lock: one-shot rename fails; old assets and revision survive; releasing the handle recovers without another edit.');

} finally {
  if (child) {
    try { await release(); } catch { child?.kill(); await closed; }
  }
  await watcher?.close();
  await rm(root, { recursive: true, force: true });
}

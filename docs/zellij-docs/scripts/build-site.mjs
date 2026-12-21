// Build from this workspace's authored content, using the current checkout.
import { execFileSync } from 'node:child_process';
import { access, lstat, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = path.resolve(import.meta.dirname, '..');
const engine = path.resolve(root, '../../engine');
const run = (entry, args, cwd, env = process.env) =>
  execFileSync(process.execPath, [entry, ...args], { cwd, env, stdio: 'inherit' });

if (process.argv[2] === 'export') {
  const env = { ...process.env, ZELLIJ_OUTPUT: 'export', NEXT_TELEMETRY_DISABLED: '1' };
  run(path.join(engine, 'packages/zellij/bin/zellij.mjs'), ['prepare'], root, env);
  run(createRequire(import.meta.url).resolve('next/dist/bin/next'), ['build', '--webpack'], root, env);
} else if (process.argv[2] === 'preview') {
  // Keep the request, scratch files and final file:// site inside the docs workspace.
  const build = path.join(root, '.build');
  await mkdir(build, { recursive: true });
  const work = await mkdtemp(path.join(build, 'preview-'));
  const destination = path.join(root, 'site');
  const output = path.join(work, 'site');
  const backup = path.join(work, 'previous');
  let moved = false;
  try {
    await writeFile(path.join(work, 'request.json'), JSON.stringify({
      operation: 'build', content: path.join(root, 'content'), output,
      features: ['maths', 'diagrams'], target: 'file',
    }));
    run(path.join(engine, 'dist/standalone-engine/engine.mjs'), ['request.json'], work);
    await access(path.join(output, 'index.html'));
    // Only replace an earlier preview created by this script.
    await writeFile(path.join(output, '.zellij-preview'), '');
    const previous = await lstat(destination).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (previous) {
      if (!previous.isDirectory()) throw new Error('Expected a preview directory at ' + destination);
      await access(path.join(destination, '.zellij-preview'));
      await rename(destination, backup);
      moved = true;
    }
    await rename(output, destination);
    moved = false;
    console.log('Open ' + path.join(destination, 'index.html'));
  } finally {
    if (moved) await rename(backup, destination);
    await rm(work, { recursive: true, force: true });
  }
} else {
  throw new Error('Choose preview or export');
}

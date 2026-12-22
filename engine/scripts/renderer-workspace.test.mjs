// Run after build-standalone-engine.mjs. Exercise the same bundle the CLI invokes.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const engine = path.resolve(import.meta.dirname, '../dist/standalone-engine/engine.mjs');

for (const scenario of ['project directory', 'foreign request', 'populated output']) {
  test('renderer refuses writes in a ' + scenario, async t => {
    const root = await mkdtemp(path.join(tmpdir(), 'zel workspace '));
    t.after(() => rm(root, { recursive: true, force: true }));
    const cwd = path.join(root, 'work');
    const output = path.join(root, 'site');
    await mkdir(cwd);
    await mkdir(output);
    const request = path.join(cwd, 'request.json');
    const input = JSON.stringify({ content: path.join(root, 'content'), features: [], output });
    await writeFile(request, input);
    if (scenario === 'project directory') {
      await writeFile(path.join(cwd, 'package.json'), '{"name":"keep-me"}');
      await writeFile(path.join(cwd, 'zellij.config.yaml'), 'version: 1');
    }
    if (scenario === 'populated output') await writeFile(path.join(output, 'index.html'), 'keep me');
    const arg = scenario === 'foreign request' ? path.join(root, 'request.json') : request;
    if (arg !== request) await writeFile(arg, input);

    const snapshot = async dir => Promise.all((await readdir(dir)).sort().map(async name =>
      [name, await readFile(path.join(dir, name), 'utf8')]));
    const before = await Promise.all([snapshot(cwd), snapshot(output)]);
    const result = spawnSync(process.execPath, [engine, arg], { cwd, encoding: 'utf8', timeout: 30000 });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.deepEqual(await Promise.all([snapshot(cwd), snapshot(output)]), before);
    assert.match(result.stderr, scenario === 'populated output' ? /empty output directory/ : /renderer work directory/);
  });
}

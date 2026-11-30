import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, expect, it, vi } from 'vitest';
import { watchPreparation, type PreparationWatch } from './watch-preparation';

vi.mock('node:fs/promises', async original => {
  const fs = await original<typeof import('node:fs/promises')>();
  return { ...fs, rename: vi.fn(fs.rename) };
});
const native = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
const platform = process.platform;
const roots: string[] = [];
const watchers: PreparationWatch[] = [];
afterEach(async () => {
  await Promise.all(watchers.splice(0).map(watcher => watcher.close()));
  vi.mocked(rename).mockReset().mockImplementation(native.rename);
  Object.defineProperty(process, 'platform', { value: platform });
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })));
});
async function fixture(target: string, code: string) {
  const root = await mkdtemp(path.join(tmpdir(), 'zellij-watch-lock-'));
  roots.push(root);
  const content = path.join(root, 'content');
  await mkdir(path.join(content, 'assets'), { recursive: true });
  await writeFile(path.join(content, 'site.yaml'), 'name: Locked assets\n');
  await writeFile(path.join(content, 'assets/logo.svg'), '<svg>before</svg>');
  const errors: unknown[] = [];
  const watcher = await watchPreparation({ appRoot: root, contentDir: content, onWarning: () => {} }, {
    intervalMs: 20, onError: error => errors.push(error),
  });
  watchers.push(watcher);
  Object.defineProperty(process, 'platform', { value: target });
  const output = path.join(root, 'public/_zellij');
  const previousRevision = await readFile(path.join(output, 'dev-revision.json'), 'utf8');
  const previousManifest = await readFile(path.join(output, 'asset-manifest.json'), 'utf8');
  let locked = true, attempts = 0;
  vi.mocked(rename).mockImplementation(async (from, to) => {
    if (from === path.join(output, 'assets')) {
      attempts++;
      if (locked) throw Object.assign(new Error(`${code}: permission denied, rename '${from}' -> '${to}'`), {
        code, syscall: 'rename', path: from, dest: to,
      });
    }
    await native.rename(from, to);
  });
  await writeFile(path.join(content, 'assets/logo.svg'), '<svg>after</svg>');
  await expect.poll(() => errors.length).toBe(1);
  return { content, output, previousRevision, previousManifest, errors, watcher,
    unlock: () => { locked = false; }, attempts: () => attempts,
    asset: () => readFile(path.join(output, 'assets/logo.svg'), 'utf8'),
    revision: () => readFile(path.join(output, 'dev-revision.json'), 'utf8'),
  };
}

it.each(['EPERM', 'EACCES', 'EBUSY'])('recovers an unchanged asset edit after a Windows %s lock clears', async code => {
  const f = await fixture('win32', code);
  await expect.poll(f.attempts, { timeout: 1500 }).toBeGreaterThan(1);
  expect(f.errors).toHaveLength(1); // repeated identical errors are not spammed
  expect(await f.asset()).toBe('<svg>before</svg>');
  expect(await f.revision()).toBe(f.previousRevision);
  expect(await readFile(path.join(f.output, 'asset-manifest.json'), 'utf8')).toBe(f.previousManifest);
  f.unlock(); // no further source edit or restart
  await expect.poll(f.revision).not.toBe(f.previousRevision);
  expect(await f.asset()).toBe('<svg>after</svg>');
  expect(await readFile(path.join(f.output, 'asset-manifest.json'), 'utf8')).not.toBe(f.previousManifest);
  expect((await readdir(f.output)).filter(name => name.startsWith('.assets-'))).toEqual([]);
  const attempts = f.attempts();
  await delay(100);
  expect(f.attempts()).toBe(attempts); // successful preparation stops retrying
});

it.each([['linux', 'EPERM'], ['win32', 'ENOSPC']])('does not retry unchanged %s %s failures', async (target, code) => {
  const f = await fixture(target, code);
  f.unlock();
  await delay(160);
  expect(f.attempts()).toBe(1);
  expect(await f.asset()).toBe('<svg>before</svg>');
  expect(await f.revision()).toBe(f.previousRevision);
});

it('closes promptly with a persistent Windows lock and retains the previous assets', async () => {
  const f = await fixture('win32', 'EPERM');
  await expect.poll(f.attempts, { timeout: 1500 }).toBeGreaterThan(1);
  await f.watcher.close();
  const attempts = f.attempts();
  await delay(100);
  expect(f.attempts()).toBe(attempts);
  expect(await f.asset()).toBe('<svg>before</svg>');
  expect(f.errors).toHaveLength(1);
  expect((await readdir(f.output)).filter(name => name.startsWith('.assets-'))).toEqual([]);
});

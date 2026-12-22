import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withPreview, waitForValue } from './preview-watch.mjs';

function preview() {
  let exit, fail;
  const done = new Promise((resolve, reject) => { exit = resolve; fail = reject; });
  const child = { kill() { exit({ signal: 'SIGTERM' }); } };
  return { child, done, exit, fail, output: () => 'watch output' };
}

test('each build has a fresh deadline, even if together they exceed 120 seconds', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const run = preview();
  await withPreview(run, async phase => {
    for (const name of ['startup', 'rebuild']) {
      const result = phase(name, () => new Promise(resolve => setTimeout(resolve, 80_000, name)));
      t.mock.timers.tick(80_000);
      assert.equal(await result, name);
    }
  });
  assert.deepEqual(await run.done, { signal: 'SIGTERM' });
});

test('a crash or spawn failure interrupts polling and reports the active phase', async () => {
  for (const crash of [run => run.exit({ code: 9 }), run => run.fail(new Error('spawn failed'))]) {
    const run = preview();
    await assert.rejects(withPreview(run, phase => phase('startup', signal => {
      crash(run);
      return waitForValue(signal, () => false);
    })), /startup after \d+ ms: (preview exited \(9\)|spawn failed)\nwatch output/);
  }
});

test('a stalled rebuild aborts its outstanding request and reports CLI output', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let signal;
  await assert.rejects(withPreview(preview(), async phase => {
    await phase('startup', async () => true);
    const pending = phase('rebuild', s => {
      signal = s;
      return new Promise(() => {});
    });
    t.mock.timers.tick(90_000);
    await pending;
  }), /rebuild after \d+ ms: deadline 90000 ms\nwatch output/);
  assert.equal(signal.aborted, true);
});

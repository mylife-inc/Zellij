import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localRegistry, prepareRegistryImage } from './fixtures/local-registry.mjs';

const failure = stderr => Object.assign(new Error('fixture'), { stderr });

test('retry transient registry downloads before any container is started', async () => {
  const attempts = [];
  const delays = [];
  await prepareRegistryImage(args => {
    attempts.push(args.join(' '));
    if (args[0] === 'image') return '';
    if (attempts.length < 4) throw failure('GET registry blob: 502 Bad Gateway');
  }, ms => delays.push(ms));
  assert.deepEqual(attempts, ['image ls --quiet registry:3', ...Array(3).fill('pull registry:3')]);
  assert.deepEqual(delays, [2000, 4000]);
});

test('stop after three pulls and surface other failures immediately', async () => {
  for (const [reason, expected] of [['503 Service Unavailable', 3], ['unauthorized', 1]]) {
    let pulls = 0;
    const error = failure(reason);
    await assert.rejects(prepareRegistryImage(args => {
      if (args[0] === 'image') return '';
      pulls++;
      throw error;
    }, () => {}), e => e === error);
    assert.equal(pulls, expected);
  }
});

test('reuse cached registry and never repeat a failed container start', async () => {
  const commands = [];
  const containers = [];
  const error = failure('502 Bad Gateway');
  await assert.rejects(localRegistry(args => {
    commands.push(args[0]);
    if (args[0] === 'image') return 'cached';
    throw error;
  }, containers, 'test'), e => e === error);
  assert.deepEqual(commands, ['image', 'run']);
  assert.deepEqual(containers, ['zel-publication-registry-test']);
});

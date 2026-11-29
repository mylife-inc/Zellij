// Investigation only: execute unchanged historical acceptance commands.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
const [sourceArg, outputArg, order] = process.argv.slice(2);
assert(sourceArg && outputArg && ['forward', 'reverse'].includes(order));
const source = path.resolve(sourceArg), output = path.resolve(outputArg);
await mkdir(output, { recursive: true });
const files = ['scripts/check-docs-preservation.mjs', 'scripts/check-docs-preservation.test.mjs', 'scripts/browser-failure-state.mjs', 'package-lock.json'];
const sourceHashes = {};
for (const file of files) sourceHashes[file] = createHash('sha256').update(await readFile(path.join(source, file))).digest('hex');
const sequence = ['full', 'positive', 'positive', 'full', 'full', 'positive'];
if (order === 'reverse') sequence.reverse();
const report = { order, sequence, sourceHashes, node: process.version, startedAt: new Date().toISOString(), rounds: [] };
const save = () => writeFile(path.join(output, 'outcomes.json'), JSON.stringify(report, null, 2) + '\n');
await save();
async function command(round, label, args) {
  const started = Date.now();
  let stdout = '', stderr = '';
  const child = spawn(process.execPath, args, { cwd: source,
    env: { ...process.env, ZELLIJ_BROWSER_DIAGNOSTICS: path.join(output, `round-${round}-diagnostics`) },
    stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', bytes => { stdout += bytes.toString(); });
  child.stderr.on('data', bytes => { stderr += bytes.toString(); });
  const result = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code, signal }));
  });
  await writeFile(path.join(output, `round-${round}-${label}.stdout.log`), stdout);
  await writeFile(path.join(output, `round-${round}-${label}.stderr.log`), stderr);
  return { label, args, ...result, elapsedMs: Date.now() - started,
    preservationPassed: stdout.includes('Preservation passed:'),
    passed: Number(stdout.match(/^# pass (\d+)$/m)?.[1] ?? 0),
    failed: Number(stdout.match(/^# fail (\d+)$/m)?.[1] ?? 0),
    skipped: Number(stdout.match(/^# skipped (\d+)$/m)?.[1] ?? 0),
    stdoutSha256: createHash('sha256').update(stdout).digest('hex'),
    stderrSha256: createHash('sha256').update(stderr).digest('hex') };
}
for (const [index, mode] of sequence.entries()) {
  const round = { round: index + 1, mode, startedAt: new Date().toISOString(), commands: [] };
  report.rounds.push(round); await save();
  if (mode === 'full') {
    round.commands.push(await command(round.round, 'ordinary', ['scripts/check-docs-preservation.mjs'])); await save();
  }
  round.commands.push(await command(round.round, 'regressions', ['--test', '--test-reporter=tap',
    ...(mode === 'positive' ? ['--test-name-pattern=^preservation accepts '] : []),
    'scripts/check-docs-preservation.test.mjs']));
  round.passed = round.commands.every(result => result.code === 0 && result.signal === null &&
    (result.label === 'ordinary' ? result.preservationPassed : result.passed === (mode === 'full' ? 6 : 2) && result.failed === 0));
  await save(); console.log(JSON.stringify(round));
}
report.completedAt = new Date().toISOString();
report.passed = report.rounds.every(round => round.passed);
await save();
if (!report.passed) process.exitCode = 1;

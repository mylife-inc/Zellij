import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { releasePolicy, imageTags, releaseNotes } from './release-policy.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const image = 'ghcr.io/mylife-inc/zellij-base';
const workflow = name => yaml.load(readFileSync(path.join(root, `.github/workflows/${name}.yml`), 'utf8'));
const step = (job, name) => job.steps.find(item => item.name === name);

test('standalone site recipe selects the matching CLI release image', () => {
  const version = readFileSync(path.join(root, 'cli/Cargo.toml'), 'utf8').match(/^version = "([^"]+)"/m)?.[1];
  const selected = readFileSync(path.join(root, 'engine/docker/site.Dockerfile'), 'utf8').match(/^ARG ZELLIJ_VERSION=(.+)$/m)?.[1];
  assert(version, 'Missing native workspace version');
  assert.equal(selected, version, 'Update the standalone recipe when bumping the CLI release');
});

// Every command boundary is replaced. These tests cannot reach Docker or GitHub.
function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'zellij-release-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, 'bin');
  mkdirSync(bin);
  const calls = path.join(dir, 'calls.jsonl');
  for (const tool of ['docker', 'gh', 'git']) {
    writeFileSync(path.join(bin, tool), `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
const record = { tool: ${JSON.stringify(tool)}, args };
const notesIndex = args.indexOf('--notes-file');
if (notesIndex !== -1) record.notes = fs.readFileSync(args[notesIndex + 1], 'utf8');
fs.appendFileSync(process.env.RECORDED_CALLS, JSON.stringify(record) + '\\n');
if (${JSON.stringify(tool)} === 'gh' && args[0] === 'release' && args[1] === 'view') process.exit(1);
if (${JSON.stringify(tool)} === 'git') process.exit(99);
`, { mode: 0o755 });
  }
  const env = { ...process.env, PATH: `${bin}:${path.dirname(process.execPath)}:${process.env.PATH}`, RECORDED_CALLS: calls,
    DOCKER_HOST: 'unused://test', ZELLIJ_REGISTRY: 'ghcr.io', ZELLIJ_OWNER: 'mylife-inc', ZELLIJ_IMAGE: image, ZELLIJ_RELEASES_REPO: 'example/releases', ZELLIJ_RELEASE_SCOPE: 'zellij',
    RUNNER_TEMP: dir, REGISTRY: 'ghcr.io', IMAGE: 'mylife-inc/zellij-base', GITHUB_OUTPUT: path.join(dir, 'outputs') };
  const records = () => {
    try { return readFileSync(calls, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line)); }
    catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  };
  const shell = (command, extra = {}) => execFileSync('bash', ['-e', '-o', 'pipefail', '-c', command], { cwd: root, env, encoding: 'utf8', ...extra });
  return { dir, env, records, shell };
}

test('release versions reject malformed tags before they become shell output', () => {
  assert.deepEqual(releasePolicy('v0.2.0'), { version: '0.2.0', series: '0.2', stable: true, prerelease: false });
  for (const version of ['v0.2.0-rc.1', 'v1.0.0-alpha-beta.0', 'v1.0.0-0']) assert.equal(releasePolicy(version).prerelease, true);
  for (const version of [undefined, '', 'main', '0.2.0', 'v01.2.0', 'v0.02.0', 'v0.2.00', 'v0.2.0-rc.01',
    'v0.2.0-', 'v0.2.0-rc..1', 'v0.2.0+build', 'v0.2.0\n', 'v0.2.0-rc\nlatest=true', 'v0.2.0-$(id)', `v0.2.0-${'x'.repeat(128)}`]) {
    assert.throws(() => releasePolicy(version), undefined, String(version));
  }
});

test('all four variants have exact candidate tags and stable-only aliases', () => {
  for (const features of ['none', 'maths', 'diagrams', 'all']) {
    const suffix = features === 'none' ? '' : `-${features}`;
    assert.deepEqual(imageTags('v0.2.0-rc.1', image, features), [`${image}:0.2.0-rc.1${suffix}`]);
    assert.deepEqual(imageTags('v0.2.0', image, features), ['0.2.0', '0.2', 'latest'].map(version => `${image}:${version}${suffix}`));
  }
  for (const invalid of [`${image}:latest`, `${image}\n`, '-t evil', '$(id)/repo']) assert.throws(() => imageTags('v1.0.0', invalid));
  assert.throws(() => imageTags('v1.0.0', image, 'invalid'));
});

test('both release repositories use their own pinned installers and correct image tags', () => {
  for (const version of ['v0.2.0', 'v0.2.0-rc.1']) {
    for (const scope of ['', 'zellij']) {
      const notes = releaseNotes(version, 'example/releases', scope);
      const base = `https://github.com/example/releases/releases/download/${scope ? `${scope}-` : ''}${version}`;
      assert.ok(notes.includes(`curl -fsSL '${base}/install.sh'`));
      assert.ok(notes.includes(`ZEL_VERSION='${version}' ZEL_RELEASE_BASE_URL='${base}' sh ./install.sh`));
      assert.ok(notes.includes(`.\\install.ps1 -Version '${version}' -ReleaseBaseUrl '${base}'`));
      assert.ok(notes.includes(`${image}:${version.slice(1)}-all`));
      assert.ok(notes.includes(`export ZELLIJ_IMAGE='${image}:${version.slice(1)}'`));
      assert.ok(notes.includes(`$env:ZELLIJ_IMAGE = '${image}:${version.slice(1)}'`));
      assert.doesNotMatch(notes, /raw\.githubusercontent|:latest|:v0/);
    }
  }
  assert.throws(() => releaseNotes('v1.0.0', 'example/releases\n'));
  assert.throws(() => releaseNotes('v1.0.0', 'example/releases', "evil'"));
});

test('candidate release pages include the reviewed version-specific notes', () => {
  for (const version of ['v0.2.0-rc.1', 'v0.2.0-rc.2']) {
    for (const scope of ['', 'zellij']) {
      const notes = execFileSync(process.execPath, ['engine/scripts/release-policy.mjs', 'notes', version, 'example/releases', scope], { cwd: root, encoding: 'utf8' });
      assert.match(notes, /Candidate highlights/);
      assert.match(notes, /Portable documentation/);
      assert.match(notes, /Compatibility and current limits/);
      assert.ok(notes.includes(`releases/download/${scope ? 'zellij-' : ''}${version}/install.sh`));
      if (version === 'v0.2.0-rc.2') {
        assert.match(notes, /Changes since 0\.2\.0-rc\.1/);
        assert.match(notes, /not claimed fixed in this candidate/);
      }
    }
  }
});

test('published acceptance validates version input and checks the immutable tag separately from its harness', t => {
  const f = fixture(t);
  const acceptance = workflow('release-acceptance');
  assert.equal(acceptance.on.workflow_dispatch.inputs.version.type, 'string');
  assert.deepEqual(acceptance.permissions, { contents: 'read' });
  const native = acceptance.jobs.native;
  const runtime = step(native, 'Check the hosted Docker endpoint for PDF acceptance');
  const install = step(native, 'Install public downloads and exercise the released binary');
  assert.equal(runtime.if, "contains(matrix.target, 'linux')");
  assert.equal(runtime.env.DOCKER_CONTEXT, 'default');
  assert.equal(install.env.DOCKER_CONTEXT, "${{ contains(matrix.target, 'linux') && 'default' || '' }}");
  assert.ok(native.steps.indexOf(runtime) < native.steps.indexOf(install));
  for (const job of [...Object.values(acceptance.jobs).filter(job => job.steps), workflow('next-pdf-acceptance').jobs['next-pdf'], workflow('website-acceptance').jobs.websites]) {
    const validate = step(job, 'Validate published version');
    for (const version of ['v0.2.0-rc.1', 'v0.2.0']) f.shell(validate.run, { env: { ...f.env, VERSION: version } });
    for (const version of ['main', 'refs/heads/main', 'v0.2.0\n', '']) {
      const result = spawnSync('bash', ['-c', validate.run], { cwd: root, env: { ...f.env, VERSION: version }, encoding: 'utf8' });
      assert.notEqual(result.status, 0);
    }
    const source = step(job, 'Check out the released source');
    assert.equal(source.with.ref, 'refs/tags/${{ env.VERSION }}');
    assert.equal(source.with.path, 'release-source');
    assert.equal(source.with['persist-credentials'], false);
    assert.ok(job.steps.indexOf(validate) < job.steps.indexOf(source));
    const run = job.steps.find(step => /^node .*check-published-(release|images|next-pdf|websites|cached-pdf)\.mjs/.test(step.run ?? ''));
    assert.equal(run['working-directory'], source.with.path);
    assert.match(run.run, /^node \.\.\/engine\/scripts\/check-published-(?:release|images|next-pdf|websites|cached-pdf)\.mjs$/);
  }
  assert.deepEqual(f.records(), []);
});

for (const version of ['v0.2.0-rc.1', 'v0.2.0']) {
  test(`local image publisher sends the exact ${version} tag set to Docker`, t => {
    const f = fixture(t);
    execFileSync('bash', ['engine/scripts/publish.sh', 'image', version, 'linux/amd64,linux/arm64'], { cwd: root, env: f.env });
    const calls = f.records();
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0].args, ['info']);
    const args = calls[1].args;
    assert.deepEqual(args.slice(0, 2), ['buildx', 'build']);
    assert.deepEqual(args.flatMap((arg, i) => arg === '--tag' ? [args[i + 1]] : []),
      (version.includes('-') ? ['0.2.0-rc.1'] : ['0.2.0', '0.2', 'latest']).map(tag => `${image}:${tag}`));
    assert.equal(args[args.indexOf('--platform') + 1], 'linux/amd64,linux/arm64');
  });

  test(`local native publisher pins ${version} and sets prerelease status`, t => {
    const f = fixture(t);
    const dist = path.join(f.dir, 'release assets');
    mkdirSync(dist);
    writeFileSync(path.join(dist, `zel-${version}-fixture.tar.gz`), 'test archive');
    execFileSync('bash', ['engine/scripts/publish.sh', 'release', version, dist], { cwd: root, env: f.env });
    const calls = f.records();
    assert.equal(calls.length, 2);
    const created = calls[1];
    assert.deepEqual(created.args.slice(0, 3), ['release', 'create', `zellij-${version}`]);
    assert.equal(created.args.includes('--prerelease'), version.includes('-'));
    assert.equal(created.args.includes('--latest=false'), version.includes('-'));
    assert.ok(created.notes.includes(`ZEL_VERSION='${version}'`));
    assert.ok(created.notes.includes(`/releases/download/zellij-${version}/install.sh`));
    assert.ok(created.args.includes('install.ps1'));
    assert.ok(created.args.includes('SHA256SUMS'));
    assert.doesNotMatch(created.notes, /raw\.githubusercontent/);
    assert.equal(readFileSync(path.join(dist, 'install.sh'), 'utf8'), readFileSync(path.join(root, 'engine/scripts/install.sh'), 'utf8'));
  });
}

test('malformed local versions fail without contacting either publishing tool', t => {
  const f = fixture(t);
  for (const command of ['image', 'release']) {
    const result = spawnSync('bash', ['engine/scripts/publish.sh', command, 'v0.2.0\n'], { cwd: root, env: f.env });
    assert.notEqual(result.status, 0);
  }
  assert.deepEqual(f.records(), []);
});

test('release workflow selects and publishes the expected manifest tags', t => {
  const f = fixture(t);
  const job = workflow('release').jobs.manifests;
  const digests = path.join(f.dir, 'digests');
  mkdirSync(digests);
  const hashes = ['a'.repeat(64), 'b'.repeat(64)];
  for (const hash of hashes) writeFileSync(path.join(digests, hash), '');
  for (const version of ['v0.2.0-rc.1', 'v0.2.0']) {
    for (const features of ['none', 'maths', 'diagrams', 'all']) {
      const env = { ...f.env, VERSION: version, FEATURES: features };
      f.shell(step(job, 'Select release image tags').run, { env });
      f.shell(step(job, 'Stitch the architectures into one manifest').run, { env, cwd: digests });
      const args = f.records().at(-1).args;
      const suffix = features === 'none' ? '' : `-${features}`;
      const tags = (version.includes('-') ? ['0.2.0-rc.1'] : ['0.2.0', '0.2', 'latest']).map(tag => `${image}:${tag}${suffix}`);
      assert.deepEqual(args, ['buildx', 'imagetools', 'create', ...tags.flatMap(tag => ['-t', tag]), ...hashes.map(hash => `${image}@sha256:${hash}`)]);
    }
  }
  // Missing or unexpected architecture artifacts must fail before publication.
  writeFileSync(path.join(digests, 'unexpected'), '');
  const count = f.records().length;
  assert.throws(() => f.shell(step(job, 'Stitch the architectures into one manifest').run, { cwd: digests, stdio: 'pipe' }));
  assert.equal(f.records().length, count);
});

test('publication requires successful native verification including Scoop', () => {
  const job = workflow('release').jobs.publish;
  const required = ['verify', 'binaries', 'docs', 'scoop'];
  for (const dependency of required) assert.ok(job.needs.includes(dependency));
  const expression = job.if.match(/^\$\{\{\s*([\s\S]*?)\s*\}\}$/)?.[1];
  assert.ok(expression, 'Expected an explicit publication condition');
  // Evaluate the actual workflow condition against GitHub's dependency results.
  const eligible = new Function('needs', 'always', `return (${expression});`);
  const success = Object.fromEntries(job.needs.map(name => [name, { result: 'success' }]));
  assert.equal(eligible(success, () => true), true);
  for (const dependency of required) {
    for (const result of ['failure', 'cancelled', 'skipped']) {
      assert.equal(eligible({ ...success, [dependency]: { result } }, () => true), false,
        `${dependency} ${result} must prevent native publication`);
    }
  }
  // Image publication is independent; the native release can still be usable.
  assert.equal(eligible({ ...success, manifests: { result: 'failure' } }, () => true), true);
});

test('workflow effects are gated by the checked release policy', () => {
  const jobs = workflow('release').jobs;
  assert.equal(jobs.verify.outputs.stable, '${{ steps.policy.outputs.stable }}');
  assert.match(jobs.verify.steps.find(s => s.id === 'policy').run, /package-native.*--check-version[\s\S]*release-policy\.mjs outputs/);
  for (const job of [jobs.docs, jobs.publish, jobs.manifests]) assert.ok(job.needs.includes('verify'));
  assert.equal(step(jobs.docs, 'Deploy to Netlify'), undefined);
  assert.ok(step(jobs.docs, 'Documentation publishes independently'));
  assert.doesNotMatch(JSON.stringify(jobs.docs), /NETLIFY_AUTH_TOKEN|NETLIFY_SITE_ID|DEPLOY_DOCS/);
  assert.equal(step(jobs.publish, 'Keep the installer current in the releases repository').if, "needs.verify.outputs.stable == 'true' && env.HAS_RELEASES_TOKEN == 'true'");
  const publishers = jobs.publish.steps.filter(s => s.run?.includes('node engine/scripts/publish-release.mjs'));
  assert.equal(publishers.length, 2);
  assert(!jobs.publish.steps.some(s => s.uses?.startsWith('softprops/action-gh-release')));
  for (const release of publishers) {
    assert.equal(release.env.VERSION, '${{ github.ref_name }}');
    assert.match(release.run, /release-notes\.md/);
    assert.match(release.run, /--receipt=/);
  }
  assert.equal(publishers[0].env.GH_TOKEN, '${{ github.token }}');
  assert.match(publishers[0].run, /--target="\$GITHUB_SHA" --generate-notes/);
  assert.equal(publishers[1].env.GH_TOKEN, '${{ secrets.RELEASES_GITHUB_TOKEN }}');
  assert.equal(publishers[1].if, "env.HAS_RELEASES_TOKEN == 'true'");
  assert.match(publishers[1].run, /--scope=zellij/);
  assert.match(step(jobs.publish, 'Write pinned release installation instructions').run, /package-winget\.mjs/);
  assert.equal(step(jobs.publish, 'Retain publication receipts even after interruption').if, 'always()');
  const base = workflow('base-image');
  assert.equal(base.jobs.build.if, "github.ref == 'refs/heads/main'");
  for (const job of Object.values(base.jobs)) {
    for (const meta of job.steps.filter(s => s.uses?.startsWith('docker/metadata-action'))) {
      assert.equal(meta.with.tags.trim(), 'type=ref,event=branch');
    }
  }
});

test('candidate helper preflight never reads or enables production docs settings', t => {
  const f = fixture(t);
  f.shell(`source engine/scripts/app.sh
_zrepo() { echo example/project; }
_zvar() { echo 'unexpected variable read' >&2; exit 99; }
_zsecret_exists() { echo 'unexpected secret read' >&2; exit 99; }
_zrelease_preflight v0.2.0-rc.1
`);
  assert.deepEqual(f.records().map(call => call.args), [['repo', 'view', 'example/project', '--json', 'name']]);
});

test('development image helpers default to local tags when building and pushing', t => {
  const f = fixture(t);
  f.shell(`source engine/scripts/app.sh
zimage-size() { :; }
zimage-all
GITHUB_TOKEN=fixture-token zimage-push
`);
  const calls = f.records();
  const builds = calls.filter(call => call.args[0] === 'build');
  assert.equal(builds.length, 4);
  for (const [index, suffix] of ['', '-maths', '-diagrams', '-all'].entries()) {
    const args = builds[index].args;
    assert.deepEqual(args.flatMap((arg, i) => arg === '-t' ? [args[i + 1]] : []),
      [`zellij-base:local${suffix}`, `${image}:local${suffix}`]);
  }
  assert.deepEqual(calls.at(-1).args, ['push', `${image}:local`]);
  assert.ok(calls.every(call => call.args.every(arg => !arg.includes(':latest'))));
});

test('branch manifest command preserves main tags and validates architecture digests', t => {
  const f = fixture(t);
  const job = workflow('base-image').jobs.merge;
  const digests = path.join(f.dir, 'digests');
  mkdirSync(digests);
  const hashes = ['a'.repeat(64), 'b'.repeat(64)];
  for (const hash of hashes) writeFileSync(path.join(digests, hash), '');
  const env = { ...f.env, DOCKER_METADATA_OUTPUT_JSON: JSON.stringify({ tags: [`${image}:main-all`] }) };
  f.shell(step(job, 'Stitch the architectures into one manifest').run, { cwd: digests, env });
  assert.deepEqual(f.records()[0].args, ['buildx', 'imagetools', 'create', '-t', `${image}:main-all`,
    ...hashes.map(hash => `${image}@sha256:${hash}`)]);
  rmSync(path.join(digests, hashes[0]));
  writeFileSync(path.join(digests, 'invalid-digest'), '');
  assert.throws(() => f.shell(step(job, 'Stitch the architectures into one manifest').run, { cwd: digests, env, stdio: 'pipe' }));
  assert.equal(f.records().length, 1);
});

test('normal and emergency release helpers reject a mismatched workspace version before publishing', t => {
  const f = fixture(t);
  // The emergency helper must not reach its build or publishing commands.
  for (const helper of ['zrelease', 'zrelease-local']) {
    const result = spawnSync('bash', ['-c', `source engine/scripts/app.sh; ${helper} v999.999.999-rc.1`], { cwd: root, env: f.env });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr.toString(), /must match the committed workspace version/);
  }
  assert.deepEqual(f.records(), []);
});

test('published Next PDF acceptance uses the released binary and never builds a replacement engine', () => {
  const accepted = workflow('release-acceptance').jobs['next-pdf'];
  assert.equal(accepted.uses, './.github/workflows/next-pdf-acceptance.yml');
  assert.equal(accepted.with.version, '${{ inputs.version || github.ref_name }}');
  const job = workflow('next-pdf-acceptance').jobs['next-pdf'];
  assert.deepEqual(job.strategy.matrix.runner, ['ubuntu-latest', 'ubuntu-24.04-arm']);
  const tagged = step(job, 'Check out the released source');
  assert.equal(tagged.with.ref, 'refs/tags/${{ env.VERSION }}');
  assert.equal(tagged.with.path, 'release-source');
  const published = step(job, 'Verify public CLI and Next-image PDF delivery');
  assert.equal(published.if, "inputs.version != '' && steps.capability.outputs.available == 'true'");
  assert.equal(published.run, 'node ../engine/scripts/check-published-next-pdf.mjs');
  assert.equal(published['working-directory'], 'release-source');
  assert.equal(published.env.DOCKER_CONTEXT, 'default');
  const builds = job.steps.filter(s => /cargo build|docker build|npm run build/.test(s.run || ''));
  assert.equal(builds.length, 3);
  assert(builds.every(s => s.if === "inputs.version == ''"), 'Public acceptance must not rebuild CLI or engine');
  assert(!job.steps.some(s => s.uses?.startsWith('docker/login-action')), 'Published images are pulled anonymously');
  assert.match(step(job, 'Check released PDF capability').run, /package-native.*--check-version[\s\S]*existsSync\('engine\/scripts\/check-next-pdf\.mjs'\)/);
});


test('published website acceptance keeps source builds separate and skips unavailable older capabilities', () => {
  const accepted = workflow('release-acceptance').jobs.websites;
  assert.equal(accepted.uses, './.github/workflows/website-acceptance.yml');
  assert.equal(accepted.with.version, '${{ inputs.version || github.ref_name }}');
  assert.equal(workflow('ci').jobs.websites.uses, accepted.uses);
  const job = workflow('website-acceptance').jobs.websites;
  assert.deepEqual(job.strategy.matrix.runner, ['ubuntu-latest', 'ubuntu-24.04-arm']);
  const published = step(job, 'Verify public CLI and website templates');
  assert.equal(published.run, 'node ../engine/scripts/check-published-websites.mjs');
  assert.equal(published['working-directory'], 'release-source');
  assert.equal(published.if, "inputs.version != '' && steps.capability.outputs.available == 'true'");
  assert.equal(published.env.DOCKER_CONTEXT, 'default');
  const builds = job.steps.filter(s => /cargo build|build-standalone-engine|npm run build/.test(s.run || ''));
  assert.equal(builds.length, 3);
  assert(!job.steps.some(s => /docker build/.test(s.run || '')), 'Source web acceptance must use the current cached renderer');
  const renderer = step(job, 'Prepare the matching cached website renderer');
  assert.match(renderer.run, /prepare-standalone-test-cache/);
  assert.match(renderer.run, /ZEL_ENGINE_CACHE=.*GITHUB_ENV/);
  assert(builds.every(s => s.if === "inputs.version == ''"));
  assert(!job.steps.some(s => s.uses?.startsWith('docker/login-action')));
  assert.match(step(job, 'Check released website capability').run, /existsSync\('engine\/scripts\/check-website-release\.mjs'\)/);
});

test('tagged checkouts keep scripts, templates and test results in the same layout', async t => {
  const { releaseLayout } = await import('./release-layout.mjs');
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const temp = mkdtempSync(path.join(tmpdir(), 'zel-tag-layout-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  mkdirSync(path.join(temp, 'scripts'));
  writeFileSync(path.join(temp, 'scripts/package-native.mjs'), '');
  assert.deepEqual(releaseLayout(temp), { scripts: 'scripts', templates: 'templates', results: 'test-results' });
  assert.deepEqual(releaseLayout(root), { scripts: 'engine/scripts', templates: 'cli/templates', results: 'engine/test-results' });
});

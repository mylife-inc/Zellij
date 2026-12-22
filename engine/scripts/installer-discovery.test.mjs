// Exercise the standalone scripts without network access. Stop at the first
// archive request. check-native-install.mjs covers the rest of the installation.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const windows = process.platform === 'win32';
const api = 'https://api.github.com/repos/mylife-inc/releases/releases?per_page=100';
const stable = tag => ({ tag_name: 'zellij-' + tag, draft: false, prerelease: false });
const other = { tag_name: 'other-v2.0.0', draft: false, prerelease: false };
const full = Array.from({ length: 100 }, () => other);

const curl = `#!/bin/sh
for uri do :; done
printf '%s\\n' "$uri" >> requests
case "$uri" in
  *'/releases?per_page=100') page=1 ;;
  *'&page='*) page="\${uri##*=}" ;;
  *) exit 22 ;;
esac
cat "page-$page.json"
`;
const powershell = `
function Invoke-RestMethod($Uri, $Headers, $TimeoutSec) {
    [IO.File]::AppendAllText($env:LOG_PATH, ($Uri + [Environment]::NewLine))
    $page = ($Uri -split '&page=')[-1]
    # 5.1 returns the JSON array as one pipeline object, 7 enumerates it.
    # Capture first, then emulate the single array object from Invoke-RestMethod.
    $items = Get-Content -Raw -LiteralPath "page-$page.json" -ErrorAction Stop | ConvertFrom-Json
    return ,@($items)
}
function Invoke-WebRequest($Uri, $OutFile, $TimeoutSec, [switch]$UseBasicParsing) {
    [IO.File]::AppendAllText($env:LOG_PATH, ($Uri + [Environment]::NewLine))
    throw 'Stopped before downloading the archive'
}
& $env:INSTALLER_PATH
exit $LASTEXITCODE
`;

for (const shell of windows ? ['powershell.exe', 'pwsh'] : ['sh']) {
  function lookup(pages, version = '') {
    const cwd = mkdtempSync(path.join(tmpdir(), 'zel discovery '));
    try {
      const script = path.join(import.meta.dirname, windows ? 'install.ps1' : 'install.sh');
      const log = path.join(cwd, 'requests');
      writeFileSync(path.join(cwd, 'curl'), curl, { mode: 0o755 });
      writeFileSync(path.join(cwd, 'lookup.ps1'), powershell);
      for (const [i, items] of pages.entries()) {
        writeFileSync(path.join(cwd, `page-${i + 1}.json`), JSON.stringify(items, null, i % 2 ? 2 : 0));
      }
      const args = windows ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'lookup.ps1'] : [script];
      const env = { ...process.env, ZEL_VERSION: version, ZEL_INSTALL_DIR: cwd,
        ZEL_RELEASE_BASE_URL: '', GITHUB_TOKEN: '', GH_TOKEN: '', INSTALLER_PATH: script, LOG_PATH: log };
      delete env.ZEL_SCOPE;
      delete env.ZEL_REPO;
      if (!windows) env.PATH = cwd + path.delimiter + env.PATH;
      const result = spawnSync(shell, args, { cwd, env, encoding: 'utf8', timeout: 30000 });
      assert.ifError(result.error);
      assert.equal(result.status, 1, result.stderr);
      return { requests: readFileSync(log, 'utf8').trim().split(/\r?\n/), stderr: result.stderr };
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }

  test(`${shell}: ignores draft, prerelease and nested tags in compact JSON`, () => {
    const items = [
      { ...other, assets: [stable('v9.0.0')], body: 'Quote "tag_name": "zellij-v8.0.0" and braces }{[]' },
      stable('v4.1.0-rc.1'), stable('v4.1'), stable('v1.2.3'), stable('v1.1.0'),
      { ...stable('v2.0.0'), draft: true },
      { prerelease: true, tag_name: 'zellij-v3.0.0', draft: false },
    ];
    const { requests } = lookup([items]);
    assert.equal(requests.length, 2);
    assert.match(requests[1], /\/zellij-v1\.2\.3\/zel-v1\.2\.3-/);
  });

  test(`${shell}: searches later shared-repository pages and stops at a match`, () => {
    const { requests } = lookup([full, [stable('v3.1.4')]]);
    assert.deepEqual(requests.slice(0, 2), [api + '&page=1', api + '&page=2']);
    assert.equal(requests.length, 3);
    assert.match(requests[2], /\/zellij-v3\.1\.4\/zel-v3\.1\.4-/);
  });

  test(`${shell}: ends on a short page and never installs previews by default`, () => {
    const { requests, stderr } = lookup([[other, stable('v1.0.0-rc.1'), { ...stable('v2.0.0'), prerelease: true }]]);
    assert.equal(requests.length, 1);
    assert.match(stderr, /no stable/i);
  });

  test(`${shell}: a failed second page does not report an empty stable channel`, () => {
    const { requests, stderr } = lookup([full]);
    assert.deepEqual(requests, [api + '&page=1', api + '&page=2']);
    assert.doesNotMatch(stderr, /no stable/i);
    assert.match(stderr, /page.2|page-2\.json/i);
  });

  test(`${shell}: caps shared repository scans at ten pages`, () => {
    const { requests, stderr } = lookup(Array(10).fill(full));
    assert.equal(requests.length, 10);
    assert.equal(requests.at(-1), api + '&page=10');
    assert.match(stderr, /no stable/i);
  });

  test(`${shell}: an explicit preview bypasses discovery`, () => {
    const { requests } = lookup([], 'v1.2.3-rc.4');
    assert.equal(requests.length, 1);
    assert.match(requests[0], /\/zellij-v1\.2\.3-rc\.4\/zel-v1\.2\.3-rc\.4-/);
  });
}

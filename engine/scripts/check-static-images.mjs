// Real image acceptance: both renderers, including hosted basePath, run on an
// unprivileged HTTP server. Publication uses a disposable loopback registry.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { localRegistry, pullPublishedImage } from './fixtures/local-registry.mjs';

const zel = path.resolve(process.argv[2] ?? 'cli/target/debug/zel');
const root = await mkdtemp(path.join(tmpdir(), 'zellij-static-images-'));
const suffix = `${process.pid}-${Date.now()}`;
const images = [];
const containers = [];
const docker = (args) => execFileSync('docker', args, { encoding: 'utf8', timeout: 120_000 }).trim();
const run = (args, extra = {}) => execFileSync(zel, args, { cwd: root, env: { ...process.env, ...extra }, stdio: 'inherit', timeout: 600_000 });
const asset = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="9"/></svg>';
async function write(relative, body) {
  const file = path.join(root, relative);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
}
async function response(origin, url, status = 200) {
  const res = await fetch(`${origin}${url}`, { signal: AbortSignal.timeout(5000), redirect: 'manual' });
  assert.equal(res.status, status, `${url}: ${res.status}`);
  return res;
}
async function resources(origin, html) {
  // Connection hints name an origin, not a document to fetch. React can emit
  // <link rel="preconnect" href="/"> even when the site lives below basePath.
  const tags = [...html.matchAll(/<(?:a|img|script|link|source)\b[^>]*>/g)]
    .map((m) => m[0]).filter((tag) => !/\brel="(?:preconnect|dns-prefetch)"/.test(tag));
  const urls = new Set(tags.flatMap((tag) => [...tag.matchAll(/\s(?:src|href)="([^"]+)"/g)])
    .map((m) => m[1].replaceAll('&amp;', '&')).filter((url) => url.startsWith('/') && !url.startsWith('//')));
  assert(urls.size > 0);
  for (const url of urls) {
    const res = await fetch(new URL(url, origin), { signal: AbortSignal.timeout(5000) });
    assert.equal(res.status, 200, `Missing generated resource ${url}`);
    await res.arrayBuffer();
  }
}
async function serve(tag, kind, prefix) {
  const name = `zel-static-${kind}-${suffix}`;
  containers.push(name);
  docker(['run', '-d', '--name', name, '--read-only', '--tmpfs', '/tmp', '-p', '127.0.0.1::3000', tag]);
  const details = JSON.parse(docker(['inspect', name]))[0];
  assert.equal(details.Config.User, 'nginx');
  const port = details.NetworkSettings.Ports['3000/tcp'][0].HostPort;
  const origin = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const res = await fetch(`${origin}${prefix}/index.html`, { signal: AbortSignal.timeout(1000) });
      if (res.status === 200) { ready = true; break; }
    } catch { /* Wait for NGINX to start. */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert(ready, `Server did not become ready: ${docker(['logs', name])}`);
  docker(['exec', name, 'sh', '-c', details.Config.Healthcheck.Test[1]]);
  const html = await (await response(origin, `${prefix}/index.html`)).text();
  await response(origin, `${prefix}/missing-route`, 404);
  await response(origin, `${prefix}/.zellij-output`, 404);
  await response(origin, `${prefix}/zel.yaml`, 404);
  await response(origin, `${prefix}/site.yaml`, 404);
  await response(origin, `${prefix}/index.md`, 404);
  if (kind === 'portable') {
    assert(html.includes('Portable images'));
    assert(html.includes('nested/page.html#details'));
    assert(html.includes('https://company.example'));
    const page = await (await response(origin, '/nested/page.html?source=image')).text();
    assert(page.includes('id="details"'));
    await response(origin, '/nested/page');
    const redirect = await response(origin, '/nested', 301);
    assert.equal(redirect.headers.get('location'), '/nested/');
    assert((await (await response(origin, '/nested/')).text()).includes('Nested index'));
    assert.equal(await (await response(origin, '/assets/logo.svg')).text(), asset);
    const pdf = await response(origin, '/assets/Manual%20copy.pdf');
    assert.equal(pdf.headers.get('content-type'), 'application/pdf');
    await response(origin, '/unreferenced.txt', 404);
    // Portable references are relative, so resolve them against the actual page.
    for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (/^(?:https?:|#)/.test(m[1])) continue;
      assert.equal((await fetch(new URL(m[1], `${origin}/index.html`))).status, 200, m[1]);
    }
  } else {
    const manual = await (await response(origin, `${prefix}/manual`)).text();
    assert(manual.includes('Hosted images'));
    assert(manual.includes(`href="https://static.example${prefix}/manual"`));
    assert((await (await response(origin, `${prefix}/sitemap.xml`)).text()).includes(`<loc>https://static.example${prefix}/manual</loc>`));
    assert((await (await response(origin, `${prefix}/manual/next`)).text()).includes('More documentation'));
    assert.equal(await (await response(origin, `${prefix}/_zellij/assets/logo.svg`)).text(), asset);
    const search = await (await response(origin, `${prefix}/_zellij/search-index.json`)).json();
    assert(search.some((entry) => entry.route === '/manual/next'));
    if (prefix) await response(origin, '/manual', 404);
    await resources(origin, manual);
    // Next serializes an unprefixed redirect digest in exported HTML; its
    // browser router applies basePath. Verify navigation, not that wire format.
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const failures = [];
      page.on('pageerror', (error) => failures.push(error.message));
      page.on('response', (res) => { if (res.status() >= 400) failures.push(`${res.status()} ${res.url()}`); });
      await page.goto(`${origin}${prefix}/`);
      await page.waitForURL(`${origin}${prefix}/manual`);
      if (!prefix) {
        await page.locator('mjx-container svg').first().waitFor();
        await page.locator('.zellij-mermaid svg').waitFor();
      } else {
        assert.equal(await page.locator('mjx-container, .zellij-mermaid').count(), 0);
        assert((await page.locator('article').innerText()).includes('$x^2$'));
      }
      await page.getByRole('link', { name: 'Next', exact: true }).click();
      await page.waitForURL(`${origin}${prefix}/manual/next`);
      await page.reload();
      assert((await page.textContent('body')).includes('More documentation'));
      assert.deepEqual(failures, [], 'Browser errors or missing resources');
    } finally {
      await browser.close();
    }
  }
  console.log(`${kind}: routes, assets, health check and source isolation passed (${prefix || '/'}).`);
}

try {
  await write('docs/zellij/zel.yaml', 'version: 1\nrenderer: portable\nname: Portable images\ntheme: forest\nbrand:\n  logo: {src: assets/logo.svg, alt: Company, href: https://company.example}\nnav:\n  - {page: index.md, label: Welcome}\n  - label: Guide\n    children:\n      - {page: nested/page.md}\n');
  await write('docs/zellij/content/index.md', '# Portable images\n\n[Details](nested/page.md#details)\n\n[PDF](assets/Manual%20copy.pdf)\n');
  await write('docs/zellij/content/nested/page.md', '# Another page\n\n## Details\n\n[Home](../index.md)\n');
  await write('docs/zellij/content/nested/index.md', '# Nested index\n');
  await write('docs/zellij/content/assets/logo.svg', asset);
  await write('docs/zellij/content/assets/Manual copy.pdf', '%PDF-1.4\nfixture\n');
  await write('docs/zellij/content/unreferenced.txt', 'not public');
  await write('docs/zellij/site/index.html', 'previous output');
  const registry = await localRegistry(docker, containers, suffix);
  const portable = `${registry}/acceptance/static:${suffix}`;
  const config = await readFile(path.join(root, 'docs/zellij/zel.yaml'), 'utf8');
  await write('docs/zellij/zel.yaml', `${config}image: {name: '${portable}'}\npublish: {action: push, image: static}\n`);
  images.push(portable);
  run(['publish']);
  pullPublishedImage(docker, portable);
  assert.equal(await readFile(path.join(root, 'docs/zellij/site/index.html'), 'utf8'), 'previous output');
  await serve(portable, 'portable', '');

  // Two hosted builds cover both deployment roots using the same source.
  await write('hosted/zel.yaml', 'version: 1\nrenderer: hosted\n');
  await write('hosted/content/01-guide/_sidebar.yaml', 'title: Manual\nroute: /manual\nnav: [index, next]\n');
  await write('hosted/content/01-guide/index.mdx', '# Hosted images\n\n[Next](/manual/next)\n\n![Logo](/_zellij/assets/logo.svg)\n\n$x^2$\n\n```mermaid\ngraph TD; A-->B;\n```\n');
  await write('hosted/content/01-guide/next.mdx', '# Next page\n\nMore documentation.\n');
  await write('hosted/content/assets/logo.svg', asset);
  // Start from an enabled base to prove --features none really overrides it.
  // Feature selection changes only the disposable wrapper manifest here.
  const enabledBase = `zel-features-base:${suffix}`;
  images.push(enabledBase);
  execFileSync('docker', ['build', '--build-arg', `BASE=${process.env.ZELLIJ_IMAGE || 'zellij-ci'}`, '-t', enabledBase, '-'], {
    input: 'ARG BASE\nFROM ${BASE}\nRUN node /opt/zellij/bin/zellij.mjs features all /app\n',
    stdio: ['pipe', 'inherit', 'inherit'], timeout: 120_000,
  });
  const originalContent = await readFile(path.join(root, 'hosted/content/01-guide/index.mdx'), 'utf8');
  for (const [label, prefix] of [['root', ''], ['prefix', '/products/.docs']]) {
    const settings = `name: Hosted images\nhome: 01-guide\nbasePath: /authored\nsiteUrl: https://authored.example\nnav: { search: true, themeToggle: true }\n`;
    await write('hosted/content/site.yaml', settings);
    execFileSync(process.execPath, [fileURLToPath(new URL('../../engine/packages/zellij/bin/zellij.mjs', import.meta.url)),
      'check', path.join(root, 'hosted/content'), '--deep', '--strict'], { stdio: 'inherit' });
    const tag = `zellij-static-hosted-${label}:${suffix}`;
    images.push(tag);
    const selection = prefix ? 'none' : 'all';
    // Reuse the export across all -> none to catch stale rendered output.
    const overrides = ['--base-path', prefix || '/', '--site-url', 'https://static.example', ...(prefix ? ['--no-check'] : [])];
    run(['build', 'hosted', '--target', 'static', '--features', selection, '--out', 'hosted-output', ...overrides], { ZELLIJ_IMAGE: enabledBase });
    const html = await readFile(path.join(root, 'hosted-output/manual.html'), 'utf8');
    assert.equal(html.includes('<mjx-container'), selection === 'all');
    run(['image', 'static', 'hosted', '--tag', tag, '--features', selection, ...overrides], { ZELLIJ_IMAGE: enabledBase });
    assert.equal(await readFile(path.join(root, 'hosted/content/site.yaml'), 'utf8'), settings);
    assert.equal(await readFile(path.join(root, 'hosted/content/01-guide/index.mdx'), 'utf8'), originalContent);
    await serve(tag, 'hosted-' + label, prefix);
  }
  // A distribution predating explicit rendering selection must fail before npm
  // installation and leave the last successful export in place.
  const incompatibleBase = `zel-features-old-base:${suffix}`;
  images.push(incompatibleBase);
  execFileSync('docker', ['build', '--build-arg', `BASE=${enabledBase}`, '-t', incompatibleBase, '-'], {
    input: "ARG BASE\nFROM ${BASE}\nRUN node -e 'const fs=require(\"fs\"); const p=\"/opt/zellij/package.json\"; const j=JSON.parse(fs.readFileSync(p)); delete j.zellij.featureSelectionVersion; fs.writeFileSync(p, JSON.stringify(j));'\n",
    stdio: ['pipe', 'inherit', 'inherit'], timeout: 120_000,
  });
  const previous = await readFile(path.join(root, 'hosted-output/manual.html'), 'utf8');
  assert.throws(() => execFileSync(zel, ['image', 'static', 'hosted', '--features', 'none', '--tag', `zel-incompatible:${suffix}`], {
    cwd: root, env: { ...process.env, ZELLIJ_IMAGE: incompatibleBase }, encoding: 'utf8', timeout: 120_000,
  }), error => error.status === 3 && error.stderr.includes('does not support explicit feature selection'));
  assert.equal(await readFile(path.join(root, 'hosted-output/manual.html'), 'utf8'), previous);

} finally {
  for (const name of containers) {
    try { docker(['rm', '-f', name]); } catch { /* Keep the original failure. */ }
  }
  for (const tag of images) {
    try { docker(['image', 'rm', tag]); } catch { /* Failed builds have no tag. */ }
  }
  await rm(root, { recursive: true, force: true });
}

// Compare a built documentation site with the preserved public production inventory.
// Local only: no production writes, credentials, Docker or external browser requests.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { checkProducts } from './check-product-presets.mjs';
import { browserFailureState } from './browser-failure-state.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const output = path.resolve(process.argv[2] ?? path.join(repo, 'docs/zellij-docs/out'));
const baseline = JSON.parse(await readFile(new URL('../../docs/specs/evidence/zellij-production-comparison-2026-11-02.json', import.meta.url)));
const gallery = (await readdir(new URL('../../docs/zellij-docs/content/03-sections/gallery/', import.meta.url)))
  .filter(name => name.endsWith('.mdx') && name !== 'index.mdx')
  .map(name => '/sections/gallery/' + name.slice(0, -4));
const addedRoutes = [...new Set([...baseline.new_routes, '/sections/gallery', ...gallery, '/sections/compact', '/sections/compose', '/sections/authoring', '/sections/interactive', '/sections/products', '/sections/immersive', '/sections/media-accordion', '/cli/books', '/cli/compile', '/guide/quickstart/books', '/guide/quickstart/website-templates'])];
const aliases = JSON.parse(await readFile(new URL('../../docs/specs/evidence/zellij-legacy-heading-aliases-2026-11-02.json', import.meta.url)));
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const base = path.resolve(output, `.${pathname}`);
    if (base !== output && !base.startsWith(output + path.sep)) { res.writeHead(403).end(); return; }
    for (const candidate of [base, `${base}.html`, path.join(base, 'index.html')]) {
      try {
        const body = await readFile(candidate);
        res.writeHead(200, { 'content-type': mime[path.extname(candidate)] ?? 'application/octet-stream' }).end(body);
        return;
      } catch (error) { if (!['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code)) throw error; }
    }
    res.writeHead(404).end('Not found');
  } catch { res.writeHead(500).end('Local fixture error'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
let page;
const errors = [];
const pendingRequests = new Map();
const failedRequests = [];
let currentVisit;
try {
  for (const asset of baseline.authored_assets) {
    const bytes = await readFile(path.join(output, asset.path));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), asset.sha256, `Published asset changed: ${asset.path}`);
  }
  browser = await chromium.launch();
  const context = await browser.newContext();
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  page = await context.newPage();
  if (process.env.ZELLIJ_BROWSER_DIAGNOSTICS) {
    page.on('request', request => pendingRequests.set(request, {
      url: request.url(), type: request.resourceType(), observedAt: new Date().toISOString(),
      observedDuringVisit: currentVisit,
    }));
    page.on('requestfinished', request => pendingRequests.delete(request));
    page.on('requestfailed', request => {
      if (failedRequests.length === 100) failedRequests.shift();
      failedRequests.push({ ...pendingRequests.get(request), failedAt: new Date().toISOString(), failure: request.failure() });
      pendingRequests.delete(request);
    });
  }
  page.on('pageerror', error => errors.push({ kind: 'pageerror', url: page.url(), message: error.message }));
  // React reports recoverable hydration failures through console.error, not
  // necessarily pageerror. A page can recover and still fail acceptance.
  page.on('console', message => {
    if (message.type() === 'error') errors.push({ kind: 'console.error', url: page.url(), message: message.text() });
  });
  const assertNoErrors = () => assert.deepEqual(errors, [], `Browser runtime errors at ${page.url()}`);
  const visit = async route => {
    currentVisit = { route, startedAt: new Date().toISOString() };
    assert.equal((await page.goto(origin + route)).status(), 200, route);
    // This docs fixture enables the theme toggle on every route. Its neutral
    // SSR label changes only in useEffect, so load alone is not our readiness
    // signal. This also detects a page whose client scripts never hydrate.
    try {
      await page.getByRole('button', { name: /^Switch to (light|dark) theme$/ }).waitFor({ timeout: 15_000 });
    } catch (error) {
      throw new Error(`Documentation hydration readiness failed at ${page.url()}`, { cause: error });
    } finally {
      // Keep the causal browser error if it prevented mounting altogether.
      assertNoErrors();
    }
    // A sibling URL such as ./books works on /cli/ci but resolves under
    // /cli/ci/ when the same document opens from cli/ci/index.html.
    const relativeLinks = await page.locator('main a[href^="./"], main a[href^="../"]')
      .evaluateAll(links => links.map(link => link.getAttribute('href')));
    assert.deepEqual(relativeLinks, [], route + ' needs site-root links for the offline edition');
  };
  let headingCount = 0;
  for (const entry of baseline.pages) {
    await visit(entry.route);
    const result = await page.evaluate(ids => ids.map(id => ({ id, count: [...document.querySelectorAll('[id]')].filter(el => el.id === id).length })), entry.heading_ids);
    for (const { id, count } of result) assert.equal(count, 1, `${entry.route}#${id}: expected one target`);
    headingCount += entry.heading_ids.length;
  }
  for (const route of addedRoutes) {
    await visit(route);
    if (gallery.includes(route)) {
      const example = page.locator('[data-variant="document"]');
      assert.equal(await example.locator('.zellij-preview-document .zs-section').count() > 0, true, route);
      await example.getByRole('tab', { name: 'Markdown source', exact: true }).click();
      assert.match(await example.locator('.zellij-code code').innerText(), /^::: /m, route);
    }
  }
  // Nested steps, callouts and a long filename share the phone viewport.
  // A clipped Copy button can be lost even when the page itself still fits.
  const guideViewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 800 });
  await visit('/guide/quickstart/from-scratch');
  const procedure = await page.evaluate(async () => {
    await document.fonts.ready;
    const bars = [...document.querySelectorAll('.zellij-steps .zellij-code-bar')];
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      nested: !!document.querySelector('.zellij-steps .zellij-steps .zellij-callout'),
      titles: bars.filter(bar => bar.querySelector('.zellij-code-title')).length,
      clipped: bars.filter(bar => {
        const button = bar.querySelector('.zellij-code-copy');
        if (!button) return true;
        const box = button.getBoundingClientRect();
        const bounds = bar.getBoundingClientRect();
        return box.width === 0 || box.left < bounds.left - 1 || box.right > bounds.right + 1;
      }).map(bar => bar.textContent.trim()),
    };
  });
  assert.ok(procedure.nested && procedure.titles > 0, 'Missing nested steps or code titles');
  assert.ok(procedure.overflow <= 1, 'Nested steps widened the guide by ' + procedure.overflow + 'px');
  assert.deepEqual(procedure.clipped, [], 'Code controls outside their toolbar');
  for (const route of ['/cli', '/cli/config']) {
    await visit(route);
    const widths = await page.locator('main .zellij-prose').first().evaluate(async article => {
      await document.fonts.ready;
      const original = document.documentElement.scrollWidth;
      // Authors also use long slash-separated paths outside inline code.
      const path = document.createElement('p');
      path.textContent = 'guides/'.repeat(12) + 'index.md';
      article.append(path);
      const withPath = document.documentElement.scrollWidth;
      path.remove();
      return { original, withPath };
    });
    assert.equal(widths.original, 320, route + ' should fit the phone viewport');
    assert.equal(widths.withPath, 320, route + ' should wrap a long path in prose');
  }
  await page.setViewportSize(guideViewport);
  await visit('/sections/compact');
  for (const type of ['feature-grid', 'hero-split']) {
    const example = page.locator('[data-example="' + type + '"]');
    await example.getByRole('tab', { name: 'Markdown', exact: true }).click();
    assert.ok((await example.getByRole('tabpanel').locator('code:visible').innerText()).startsWith('::: ' + type));
    await example.getByRole('tab', { name: 'YAML', exact: true }).click();
    assert.ok((await example.getByRole('tabpanel').locator('code:visible').innerText()).startsWith(type + ':'));
  }
  let paired = 0;
  for (const family of ['openers', 'grids', 'narrative', 'proof', 'media']) {
    await visit('/sections/' + family);
    for (const example of await page.locator('[data-example]').all()) {
      const name = await example.getAttribute('data-example');
      const tab = label => example.getByRole('tab', { name: label, exact: true });
      const code = example.getByRole('tabpanel').locator('code:visible');
      await tab('Markdown').click();
      assert.match(await code.innerText(), new RegExp('^::: (native )?' + name + '( |$)', 'm'));
      await tab('YAML').click();
      assert.ok((await code.innerText()).startsWith(name + ':'), name);
      await tab('Preview').click();
      paired++;
    }
  }
  assert.equal(paired, 23);
  await visit('/sections/gallery/billboard');
  const billboard = page.locator('[data-variant="document"] [data-look="billboard"]');
  const title = await billboard.locator('.zs-title').boundingBox();
  const actions = await billboard.locator('.zs-actions').boundingBox();
  const image = await billboard.locator('img').boundingBox();
  assert.ok(title.y + title.height <= actions.y && actions.y + actions.height <= image.y,
    'Billboard copy, actions and illustration must stack');
  await visit('/guide/quickstart');
  const bar = page.locator('.zellij-header .zellij-nav-link:visible');
  assert.deepEqual((await bar.allTextContents()).map(s => s.trim()), ['Why Zellij', 'Quickstart', 'Guide', 'Reference']);
  const active = page.locator('.zellij-header .zellij-nav-link[data-active="true"]:visible');
  assert.deepEqual(await active.allTextContents(), ['Quickstart']);
  await visit('/sections/gallery/exploded');
  assert.deepEqual(await active.allTextContents(), ['Reference']);
  await page.locator('.zellij-nav-trigger:visible').filter({ hasText: 'Reference' }).hover();
  const drawer = page.locator('.zellij-mega-panel:visible');
  await drawer.waitFor();
  assert.deepEqual(await drawer.locator('.zellij-mega-link[data-active="true"] .zellij-mega-label').allTextContents(), ['Section gallery']);
  assert.equal(await drawer.locator('.zellij-mega-link[href="/guide/content-model"] .zellij-mega-description').textContent(), 'Files, folders and routes');
  await page.mouse.move(10, 800);
  await visit('/sections/immersive');
  assert.equal(await page.locator('.zs-stage').count(), 4);
  assert.equal(await page.locator('[data-look=editorial] .zs-card').count(), 2);
  await visit('/sections/products');
  const productViewport = page.viewportSize();
  await checkProducts(page);
  await page.emulateMedia({ media: null, reducedMotion: null });
  await page.setViewportSize(productViewport);
  await visit('/sections/interactive');
  const bound = page.locator('.zs-benchmark');
  await bound.getByRole('combobox', { name: 'Size' }).selectOption('15″');
  await bound.getByRole('combobox', { name: 'Scene' }).selectOption('Forest');
  await bound.getByText('102 fps', { exact: true }).waitFor();
  assert.deepEqual(await bound.locator('.zs-bar strong').allTextContents(), ['79 fps', '58 fps']);
  const linked = page.locator('.zs-linked[data-controls="swatches"]');
  await linked.getByRole('button', { name: 'Ink', exact: true }).click();
  assert.equal(await linked.locator('.zs-panel:visible img').count(), 3);
  await page.keyboard.press('ArrowRight');
  await linked.locator('#sage').waitFor();
  await page.locator('.zs-models select').first().selectOption('2');
  await page.locator('.zs-models th:visible').filter({ hasText: /^Studio$/ }).first().waitFor();
  const points = page.locator('.zs-point');
  await points.last().click();
  await page.locator('#cover-title').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await points.last().evaluate(node => node === document.activeElement), true);
  await page.emulateMedia({ media: 'print' });
  assert.equal(await linked.locator('.zs-panel:visible img').count(), 12);
  await page.emulateMedia({ media: 'screen' });
  assertNoErrors();
  await visit('/sections/authoring');
  const benchmark = page.locator('.zs-benchmark');
  await benchmark.getByRole('combobox', { name: 'Size' }).selectOption('15″');
  await benchmark.getByRole('combobox', { name: 'Scene' }).selectOption('Forest');
  await benchmark.getByText('102 fps', { exact: true }).waitFor();
  assert.equal(await benchmark.locator('.zs-table').isVisible(), false);
  await benchmark.getByRole('button', { name: 'All values' }).click();
  await benchmark.locator('.zs-table').waitFor();
  assert.equal(await benchmark.locator('tbody tr').count(), 4);
  assert.equal(await page.locator('.zs-cell').count(), 4);
  await page.locator('.zs-actions').getByRole('link', { name: 'Explore', exact: true }).click();
  await page.waitForURL(url => url.hash === '#field-notes');
  assert.equal(await page.locator('#field-notes').count(), 1);
  assertNoErrors();
  await visit('/sections/compose');
  const composition = page.locator('[data-example="compose"]');
  await composition.getByRole('heading', { name: 'Clarity, composed.' }).waitFor();
  assert.equal(await composition.locator('.zellij-gradient-reveal-paint').first().evaluate(element => getComputedStyle(element).opacity), '1');
  await composition.getByRole('tab', { name: 'Source', exact: true }).click();
  assert.match(await composition.getByRole('tabpanel').filter({ visible: true }).innerText(), /type: compose/);
  await composition.getByRole('tab', { name: 'Preview', exact: true }).click();
  await composition.getByRole('heading', { name: 'Clarity, composed.' }).waitFor();
  assertNoErrors();
  await visit('/sections/media-accordion');
  const accordion = page.locator('[data-example="media-accordion"]');
  await accordion.getByRole('button', { name: 'Make room for ideas.', exact: true }).click();
  await accordion.getByRole('img', { name: 'A white curve of architecture against a cobalt sky', exact: true }).waitFor();
  await accordion.getByRole('tab', { name: 'Source', exact: true }).click();
  assert.match(await accordion.getByRole('tabpanel').filter({ visible: true }).innerText(), /type: media-accordion/);
  await accordion.getByRole('tab', { name: 'Preview', exact: true }).click();
  await accordion.getByRole('button', { name: 'Find your focus.', exact: true }).waitFor();
  assertNoErrors();
  for (const route of new Set(aliases.map(alias => alias.route))) {
    const entries = aliases.filter(alias => alias.route === route);
    await visit(route + '#' + encodeURIComponent(entries[0].legacy_id));
    await page.waitForFunction(id => {
      const top = document.getElementById(id).getBoundingClientRect().top;
      return top >= 0 && top < innerHeight;
    }, entries[0].legacy_id);
    const margins = await page.evaluate(ids => ids.map(id => ({ id, margin: parseFloat(getComputedStyle(document.getElementById(id)).scrollMarginTop) })), entries.map(entry => entry.legacy_id));
    for (const { id, margin } of margins) assert(margin > 0, `${route}#${id}: sticky-header offset missing`);
  }
  await visit('/');
  const stage = page.locator('.zellij-hero-stage');
  assert.equal(await stage.locator('h1').innerText(), 'Zellij');
  const checkArt = async (name) => {
    const art = stage.locator('img:visible');
    assert.equal(await art.count(), 1);
    assert.ok((await art.getAttribute('src')).includes('/home/' + name + '.webp'));
    const dimensions = await art.evaluate(async image => {
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    });
    assert.ok(dimensions[0] >= 3840 && dimensions[0] * 2 === dimensions[1] * 5,
      'Both editorial hero images must fill a 5:2 stage at 4K width');
  };
  for (const colorScheme of ['dark', 'light']) {
    await page.emulateMedia({ colorScheme });
    await checkArt(colorScheme === 'dark' ? 'book-night' : 'book');
  }
  const feature = page.locator('#what .zellij-promo-media img');
  await feature.scrollIntoViewIfNeeded();
  assert.ok(await feature.evaluate(async image => {
    await image.decode();
    return image.naturalWidth >= 1920 && image.naturalHeight >= 768;
  }), 'The second showcase must have a high-definition source');
  const tiles = page.locator('#themes .zellij-promo-tile');
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    const [left, right] = await tiles.evaluateAll(nodes => nodes.map(node => {
      const copy = node.querySelector('.zellij-promo-copy').getBoundingClientRect();
      const art = node.querySelector('.zellij-promo-media').getBoundingClientRect();
      return { x: node.parentElement.offsetLeft, top: node.parentElement.offsetTop, separate: art.top >= copy.bottom };
    }));
    assert(left.separate && right.separate, 'Showcase copy overlaps its artwork');
    assert(width < 900 ? left.x === right.x && left.top < right.top : left.x < right.x && left.top === right.top);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert(await page.locator('a[href="https://github.com/mylife-inc/Zellij"]').count() > 0);
  assert.equal(await page.locator('a[href="https://github.com/shebka/zellij"]').count(), 0);
  await page.locator('[data-zellij-search-trigger]').first().click();
  await page.getByRole('searchbox', { name: 'Search the guide' }).fill('runtime');
  await page.getByRole('option').first().waitFor();
  await Promise.all([
    page.waitForURL(url => url.pathname !== '/'),
    page.getByRole('option').first().click(),
  ]);
  const fragment = new URL(page.url()).hash.slice(1);
  if (fragment) assert(await page.evaluate(id => Boolean(document.getElementById(id)), decodeURIComponent(fragment)), 'Search result fragment is missing');
  assertNoErrors();
  // Hold the external runtime until a real click reaches server-rendered
  // markup. Waiting for the theme toggle here would mask a lost first click.
  currentVisit = { route: '/', phase: 'early search', startedAt: new Date().toISOString() };
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  let held = 0;
  await page.route(origin + '/_next/static/**/*.js*', async route => {
    held++;
    await pending;
    await route.continue();
  });
  try {
    await page.goto(origin + '/', { waitUntil: 'commit' });
    await page.locator('[data-zellij-search-trigger]').first().click();
    assert(held > 0, 'Expected to delay the Next runtime');
    assert.equal(await page.getByRole('searchbox').count(), 0);
    assert.equal(await page.getByRole('button', { name: /^Switch to (light|dark) theme$/ }).count(), 0);
  } finally {
    release();
  }
  const earlySearch = page.getByRole('searchbox', { name: 'Search the guide' });
  await earlySearch.waitFor({ timeout: 15_000 });
  await earlySearch.fill('runtime');
  await page.getByRole('option').first().waitFor();
  await earlySearch.press('Escape');
  await earlySearch.waitFor({ state: 'hidden' });
  assertNoErrors();
  console.log('Search accepted a click before hydration and returned indexed results.');
  console.log(`Preservation passed: ${baseline.pages.length} original routes, ${addedRoutes.length} added routes, ${headingCount} original heading IDs, ${aliases.length} compatibility mappings, ${baseline.authored_assets.length} byte-identical images, current repository links and no captured browser errors after hydration.`);
} catch (error) {
  const directory = process.env.ZELLIJ_BROWSER_DIAGNOSTICS;
  if (directory && page) {
    try {
      const state = await browserFailureState(page);
      await mkdir(directory, { recursive: true });
      await writeFile(path.join(directory, `docs-failure-state-${Date.now()}-${process.pid}.json`), JSON.stringify({
        error: String(error), stack: error.stack, browserErrors: errors, currentVisit,
        pendingRequests: [...pendingRequests.values()].slice(-100), failedRequests, state,
      }, null, 2));
    } catch (captureError) {
      console.error(`Browser diagnostic capture failed: ${captureError}`);
    }
  }
  throw error;
} finally {
  if (browser) await browser.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

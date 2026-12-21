import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { chromium, webkit, expect } from '@playwright/test';

const [entry, version, mode, output] = process.argv.slice(2);
assert(entry && version && ['baseline', 'candidate'].includes(mode) && output);
const result = { version, mode, checkedAt: new Date().toISOString(), checks: [] };
for (const [name, engine] of Object.entries({ chromium, webkit })) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'no-preference' });
    const errors = [], http = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.route(/^https?:/, route => { http.push(route.request().url()); return route.abort(); });
    await page.goto(pathToFileURL(entry).href);
    await expect(page.getByRole('button', { name: /^Switch to (light|dark) theme$/ })).toBeVisible();
    const header = page.locator('.zellij-header');
    await expect(header).toHaveAttribute('data-solid', 'false');
    const read = () => header.evaluate(element => {
      const style = getComputedStyle(element);
      return { transition: style.transitionProperty, backdrop: style.backdropFilter || style.webkitBackdropFilter, solid: element.dataset.solid };
    });
    const initial = await read();
    assert.equal(initial.transition.includes('backdrop-filter'), mode === 'baseline');
    for (const property of ['transform', 'background-color', 'border-color']) assert(initial.transition.includes(property));
    await page.evaluate(() => window.scrollTo(0, 350));
    await expect(header).toHaveAttribute('data-solid', 'true');
    // The baseline animates this property; wait for its endpoint, not merely
    // the attribute that starts the transition.
    // The showcase uses Cupertino, whose themed endpoint overrides chrome.css.
    await expect(header).toHaveCSS('backdrop-filter', /blur\(20px\)/);
    await expect(header).toHaveCSS('backdrop-filter', /saturate\(1\.8\)/);
    const solid = await read();
    assert.match(solid.backdrop, /blur\(20px\)/);
    assert.match(solid.backdrop, /saturate\(1\.8\)/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(header).toHaveCSS('transition-property', 'none');
    assert.deepEqual(http, [], 'Offline checks must not use HTTP');
    assert.deepEqual(errors, [], 'Offline checks must not report browser errors');
    result.checks.push({ browser: name, browserVersion: await browser.version(), initial, solid, reducedMotion: 'none', httpRequests: http, browserErrors: errors });
  } finally { await browser.close(); }
}
await writeFile(output, JSON.stringify(result, null, 2) + '\n');
console.log(`${version}: ${mode} header transitions, frosted endpoint and reduced motion verified in both offline browsers.`);

import { test, expect, type Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const runNative = promisify(execFile);
import { browserFailureState } from '../../../scripts/browser-failure-state.mjs';
const variants = [
  { name: 'showcase-control', url: '/' },
  { name: 'escape-cancel', url: '/' },
  { name: 'showcase-flat', url: '/' },
  { name: 'header-no-backdrop', url: '/' },
  { name: 'header-instant-backdrop', url: '/' },
  { name: 'dom-effects', url: '/__resize-reduction/dom.html' },
  { name: 'dom-flat', url: '/__resize-reduction/dom.html?effects=off' },
].filter(variant => variant.name === (process.env.PROBE_VARIANT ?? 'showcase-control'));
const observedErrors = new WeakMap<Page, string[]>();
test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) return;
  const output = info.outputPath('resize-state.json');
  await writeFile(output, JSON.stringify({ status: info.status, title: info.title,
    worker: info.parallelIndex, workerPid: process.pid, capturedAtEpochMs: Date.now(), pageErrors: observedErrors.get(page) ?? [],
    state: await browserFailureState(page) }, null, 2));
  await info.attach('resize-state', { path: output, contentType: 'application/json' });
  // Native attachment pauses only these synthetic browser processes after the
  // original failure and responsive-state capture. Never alter the passing path.
  try {
    await runNative('python3', ['../../scripts/browser-scheduling-probe/stacks.py', info.outputPath('native-stacks'), String(process.pid)],
      { timeout: 12_000, maxBuffer: 1024 * 1024 });
  } catch (error) {
    await writeFile(info.outputPath('native-capture-error.txt'), String(error));
  }
});

// Distinct cases share the normal two worker/browser processes. No repeat-each
// worker restart, active heartbeat or injected stall; assertion deadlines stay 5s.
const cases = Number(process.env.PROBE_CASES ?? 32);
if (!Number.isInteger(cases) || cases < 1 || cases > 64) throw new Error('PROBE_CASES must be 1..64');
for (let iteration = 0; iteration < cases; iteration++) {
  for (const variant of variants) {
    test(`${variant.name} / sequence ${iteration + 1}`, async ({ page }, info) => {
      const errors: string[] = [];
      observedErrors.set(page, errors);
      page.on('pageerror', error => errors.push(error.message));
      if (variant.name === 'escape-cancel') await page.addInitScript(() => {
        document.addEventListener('keydown', event => {
          if (event.key === 'Escape') event.preventDefault();
        }, true);
      });
      await page.goto(variant.url, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const nav = page.getByRole('navigation', { name: 'Main', exact: true });
      if (variant.url === '/') {
        await page.addStyleTag({ content: '.zellij-nav-link, .zellij-nav-probe-label { font-size: 1.25rem; }' });
      }
      if (variant.name === 'showcase-flat') await page.addStyleTag({ content:
        '*, *::before, *::after { animation: none !important; transition: none !important; filter: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
      });
      if (variant.name === 'header-no-backdrop') await page.addStyleTag({ content:
        '.zellij-header { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
      });
      if (variant.name === 'header-instant-backdrop') await page.addStyleTag({ content:
        '.zellij-header { transition-property: transform, background-color, border-color !important; }',
      });
      for (let cycle = 0; cycle < 5; cycle++) {
        await test.step(`narrow/open/Escape/widen ${cycle + 1}`, async () => {
          await page.setViewportSize({ width: 901, height: 900 });
          const more = nav.locator('[data-nav-index="more"] > button');
          await expect(more).toBeVisible();
          await expect(nav.locator('[data-nav-index]:not([data-nav-index="more"])')).toHaveCount(0);
          await more.focus();
          await page.keyboard.press('ArrowDown');
          await expect(nav.locator('[data-nav-index="more"] a').first()).toBeFocused();
          await expect(nav.locator('[data-nav-index="more"] a').filter({ hasText: 'Guide' }).last()).toBeVisible();
          await page.keyboard.press('Escape');
          await expect(more).toBeFocused();
          // Keep the critical Escape → resize interval free of extra evaluation.
          await page.setViewportSize({ width: 1600, height: 900 });
          await expect(more).toHaveCount(0);
          await expect(nav.getByRole('link', { name: 'Guide', exact: true })).toBeVisible();
          await expect(nav.locator('[data-zellij-navitem]:focus')).toHaveCount(1);
        });
      }
      await info.attach('page-errors', { body: JSON.stringify(errors), contentType: 'application/json' });
      expect(errors).toEqual([]);
    });
  }
}

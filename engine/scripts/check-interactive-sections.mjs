// Run against a built rich file export of the interactive sections guide.
// node engine/scripts/check-interactive-sections.mjs site/sections/interactive/index.html
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from '@playwright/test';
import assert from 'node:assert/strict';
if (!process.argv[2]) throw new Error('Pass the path to the interactive guide HTML file');
const url = pathToFileURL(path.resolve(process.argv[2])).href;
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text().slice(0, 175));
    });
    await page.route(/^https?:/, (r) => {
      errors.push(r.request().url());
      return r.abort();
    });
    await page.goto(url);
    const pick = page.locator('.zs-linked[data-controls="swatches"]');
    const stops = page.locator('.zs-linked[data-controls="steps"]');
    const points = page.locator('.zs-linked[data-controls="points"]');
    const turn = page.locator('.zs-linked[data-controls="gallery"]').last();
    await pick.locator('.zs-options button').first().waitFor();
    await pick.getByRole('button', { name: 'Ink', exact: true }).click();
    assert.equal(await pick.locator('.zs-panel:visible img').count(), 3);
    assert.deepEqual(
      await pick.locator('.zs-panel:visible img').evaluateAll((els) => els.map((e) => e.alt)),
      ['Ink recorder from the front', 'Ink volume rocker', 'Ink battery cover'],
    );
    await page.keyboard.press('ArrowRight');
    assert.equal(await pick.locator('.zs-panel:visible h3').getAttribute('id'), 'sage');
    await stops.locator('.zs-options button').last().click();
    assert.equal(
      await stops.locator('.zs-panel:visible img').getAttribute('alt'),
      'Sharp trees and distant peaks',
    );
    await page.locator('.zs-linked select').selectOption('1');
    assert.match(
      await page.locator('.zs-linked[data-controls=picker] .zs-panel:visible').innerText(),
      /Two more hours/,
    );
    await page.locator('.zs-models select').first().selectOption('2');
    assert.deepEqual(
      await page.locator('.zs-models thead tr').first().locator('th:visible').allInnerTexts(),
      ['Specification', 'Studio', 'Air'],
    );
    assert.equal(
      await page.locator('.zs-models tbody').first().locator('td:visible').first().innerText(),
      '3',
    );
    await page.getByRole('button', { name: 'Watch film', exact: true }).click();
    await page.locator('dialog[open]').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('dialog[open]').waitFor({ state: 'hidden' });
    await points.locator('.zs-point').last().click();
    assert.equal(await points.locator('.zs-panel:visible h3').getAttribute('id'), 'gain');
    await page.keyboard.press('Escape');
    assert.ok(
      await points
        .locator('.zs-point')
        .last()
        .evaluate((e) => document.activeElement === e),
    );
    await page.locator('.zs-slider input').press('Home');
    assert.equal(await page.locator('.zs-slider input').inputValue(), '0');
    await page.locator('.zs-slider button').last().click();
    assert.equal(await page.locator('.zs-slider input').inputValue(), '100');
    const bound = page.locator('.zs-benchmark');
    await bound.locator('select').first().selectOption('15″');
    await bound.locator('select').last().selectOption('Forest');
    assert.equal(await bound.locator('dd').textContent(), '102 fps');
    assert.deepEqual(await bound.locator('strong').allTextContents(), ['79 fps', '58 fps']);
    await turn.getByRole('button', { name: 'Previous' }).click();
    assert.equal(await turn.locator('.zs-panel:visible img').getAttribute('alt'), 'Left');
    assert.equal(await page.locator('[data-story-active=true]').count(), 0);
    for (const width of [1100, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'document overflow ' + width,
      );
    }
    await page.setViewportSize({ width: 1500, height: 1000 });
    await page.emulateMedia({ media: 'print' });
    assert.equal(await pick.locator('.zs-panel:visible img').count(), 12);
    assert.equal(await page.locator('.zs-models thead tr').first().locator('th:visible').count(), 4);
    await page.emulateMedia({ media: 'screen', reducedMotion: 'no-preference' });
    await page.goto(url + '#ink');
    await pick.locator('#ink').waitFor();
    await page.locator('.zs-section[data-preset="story"] [data-story-active="true"]').first().waitFor();
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll('article img')).every((img) => img.naturalWidth > 0),
    );
    assert.equal(await page.locator('track').count(), 3);
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll('track')).every(
        (track) => track.readyState === 2 && track.track.cues.length === 1,
      ),
    );
    const plain = await browser.newPage({ javaScriptEnabled: false });
    await plain.goto(url);
    assert.equal(
      await plain.locator('.zs-linked[data-controls="swatches"] .zs-panel:visible img').count(),
      12,
    );
    assert.equal(await plain.locator('.zs-panel[hidden]').count(), 0);
    // Exercise natural scrolling on a fresh page without prior keyboard
    // navigation (keyboard interactions intentionally disable pinning).
    const p = await browser.newPage({ viewport: { width: 1500, height: 1020 } });
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await p.route(/^https?:/, (route) => {
      errors.push(route.request().url());
      return route.abort();
    });
    await p.goto(url);
    const stories = p.locator('.zs-section[data-preset=story] .zellij-compose-story');
    const layers = stories.first().locator('.zellij-story-scene').last();
    const film = stories.last().locator('.zellij-story-scene').last();
    await p.locator('[data-story-active=true]').first().waitFor();
    async function scroll(scene, ratio) {
      await scene.evaluate((el, v) => {
        const top = parseFloat(getComputedStyle(el).getPropertyValue('--zellij-story-top')) || 0;
        window.scrollTo({
          top: scrollY + el.getBoundingClientRect().top - top + innerHeight * 0.8 * v,
          behavior: 'instant',
        });
      }, ratio);
    }
    for (const ratio of [0.1, 0.85, 0.27]) {
      await scroll(layers, ratio);
      await p.waitForFunction(
        (v) =>
          Math.abs(
            Number(document.querySelector('.zs-underlay').closest('.zellij-story-scene').dataset.progress) -
              v,
          ) < 0.075,
        ratio,
      );
      const paint = await layers.locator('.zs-still').evaluate((e) => Number(getComputedStyle(e).opacity));

      assert.ok(Math.abs(paint - Math.min(1, ratio * 1.5)) < 0.12);
    }
    await p.waitForFunction(() => document.querySelectorAll('[data-story-active=true]').length === 2);
    await scroll(film, 0.55);
    const video = film.locator('video');
    await p.waitForFunction(() => {
      const v = document.querySelectorAll('video[data-story-video]')[1];
      return Math.abs(v.currentTime - 1.55) < 0.1 && !v.controls && !v.error;
    });

    await scroll(film, 0.12);
    await p.waitForFunction(
      () => Math.abs(document.querySelectorAll('video[data-story-video]')[1].currentTime - 1.12) < 0.1,
    );

    console.log(engine.name(), 'interactive section checks completed');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

// node engine/scripts/check-product-presets.mjs collection.html
import { chromium, webkit } from '@playwright/test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

// Use a showcase with feature and promo cards, a nested split with a primary
// action, and tall pictures in the paired accordion.
export async function checkShowcase(page) {
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('[data-mode=pairs][data-ready=true]').first().waitFor();
  const cards = ['[data-look=features] .zs-card', '[data-look=promos] .zs-cell'];
  for (const selector of cards) {
    const card = page.locator(selector).first();
    await page.mouse.move(1, 1);
    await card.scrollIntoViewIfNeeded();
    const start = await card.boundingBox();
    await card.hover();
    await page.waitForFunction(
      ({ selector, width }) => document.querySelector(selector).getBoundingClientRect().width > width + 4,
      { selector, width: start.width },
    );
    const bounds = await card.evaluate((e) => {
      const box = e.getBoundingClientRect(),
        rail = e.parentElement;
      const track = rail.getBoundingClientRect();
      return (
        getComputedStyle(rail).overflowY === 'visible' || (box.top >= track.top && box.bottom <= track.bottom)
      );
    });
    assert.ok(bounds, 'Hover was clipped: ' + selector);
  }
  const action = page.locator('.zs-split .zs-actions a').first();
  const ink = await action.evaluate((a) => getComputedStyle(a).color);
  await action.hover();
  assert.deepEqual(
    await action.evaluate((a) => [
      getComputedStyle(a).backgroundColor,
      getComputedStyle(a).textDecorationLine,
    ]),
    [ink, 'none'],
  );
  // The controls must not float over the preceding section when the track
  // is just below the fold. A manual start there would pause immediately.
  const cinema = page.locator('.zs-section[data-look=cinema]').first();
  const track = cinema.locator('.zellij-carousel-track');
  await cinema.locator('.zs-play').waitFor();
  await track.evaluate(node => {
    const top = node.getBoundingClientRect().top;
    window.scrollBy({ top: top - innerHeight - 16, behavior: 'instant' });
  });
  const slide = await track.boundingBox();
  const button = await cinema.locator('.zs-play').boundingBox();
  assert.ok(slide.y >= page.viewportSize().height, 'Expected the slide just below the fold');
  assert.ok(button.y >= slide.y, 'Playback control appears above its slide');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const selector of cards) {
    const card = page.locator(selector).first();
    await card.hover();
    assert.equal(await card.evaluate((e) => getComputedStyle(e).transform), 'none');
  }
  const panel = page.locator('[data-mode=pairs]').first();
  for (const button of (await panel.locator('button').all()).slice(1)) {
    await button.click();
    const image = panel.locator('.zs-fold-media:visible img');
    const height = await image.evaluate((img) => img.getBoundingClientRect().height);
    const box = await panel.boundingBox();
    assert.ok(Math.abs(box.height - height) < 1, 'The portrait should span the panel');
  }
}

export async function checkProducts(page) {
  const lineup = page.locator('.zs-section[data-look=lineup]');
  const features = page.locator('.zs-section[data-look=features]');
  const faq = page.locator('.zs-collection[data-mode=faq]');
  const pairs = page.locator('.zs-collection[data-mode=pairs]');
  const card = lineup.locator('.zs-card:visible');
  const detail = features.getByRole('button', { name: 'More about Choose the crop' });
  await detail.waitFor();
  assert.equal(await card.count(), 4);
  await lineup.getByRole('button', { name: 'Desk' }).click();
  assert.equal(await card.count(), 2);
  assert.equal(await card.first().locator('img').getAttribute('alt'), 'Studio edition of Tidal');
  assert.equal(await features.locator('.zs-card:visible').count(), 3);
  await detail.click();
  const dialog = features.locator('dialog[open]');
  await dialog.waitFor();
  assert.match(await dialog.innerText(), /crest of the wave/);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement?.classList.contains('zs-more'));
  await pairs.getByRole('button', { name: 'With a print' }).click();
  assert.match(await pairs.locator('.zs-fold-body:visible').innerText(), /ocean print/);
  assert.equal(await pairs.locator('.zs-fold-media:visible img').getAttribute('alt'), 'A turquoise wave');
  await pairs.getByRole('button', { name: 'With a print' }).focus();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  assert.match(await pairs.locator('.zs-fold-body:visible').innerText(), /reading stand/);
  const cinema = page.locator('.zs-section[data-look=cinema]');
  const dot = (name) => cinema.locator('.zs-dot[aria-current=true][aria-label="Show ' + name + '"]');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await cinema.locator('.zs-play').waitFor({ state: 'detached' });
  await cinema.getByRole('button', { name: 'Show First light' }).click();
  await dot('First light').waitFor();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const play = cinema.getByRole('button', { name: 'Play slideshow' });
  const pause = cinema.getByRole('button', { name: 'Pause slideshow' });
  await play.click();
  await pause.waitFor();
  await dot('Blue hour').waitFor({ timeout: 12500 });
  await pause.click();
  await play.waitFor();
  await play.click();
  await pause.waitFor();
  await cinema.locator('.zellij-carousel-track').focus();
  await play.waitFor();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await cinema.locator('.zs-play').waitFor({ state: 'detached' });
  await faq.locator('button').nth(0).click();
  await faq.locator('button').nth(1).click();
  assert.equal(await faq.locator('.zs-fold-body:visible').count(), 2);
  await page.emulateMedia({ media: 'print' });
  assert.equal(await card.count(), 4);
  assert.equal(await pairs.locator('.zs-fold-media:visible').count(), 3);
  assert.equal(await faq.locator('.zs-fold-body:visible').count(), 3);
  assert.equal(await features.locator('[data-slot=detail]:visible').count(), 3);
  await page.emulateMedia({ media: 'screen' });
  assert.equal(await card.count(), 2);
  await page.evaluate(() => {
    location.hash = 'pocket';
  });
  await lineup.locator('#pocket').waitFor();
  assert.equal(await card.count(), 4);
  await page.evaluate(() => {
    location.hash = 'with-a-field-guide';
  });
  await pairs.getByRole('button', { name: 'With a field guide', expanded: true }).waitFor();
  for (const width of [900, 390, 320]) {
    await page.setViewportSize({ width, height: 860 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'overflow at ' + width,
    );
  }
  await lineup.locator('.zellij-carousel-arrows button').last().click();
  await page.waitForFunction(
    () =>
      Math.abs(document.querySelector('.zs-section[data-look=lineup] .zellij-carousel-track').scrollLeft) > 1,
  );
}
async function offline(file) {
  const url = pathToFileURL(path.resolve(file)).href;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      for (const javaScriptEnabled of [true, false]) {
        const page = await browser.newPage({
          javaScriptEnabled,
          viewport: { width: 1120, height: 800 },
          reducedMotion: 'reduce',
          colorScheme: engine === webkit ? 'dark' : 'light',
        });
        page.setDefaultTimeout(9000);
        const errors = [];
        page.on('request', (r) => {
          if (!r.url().startsWith('data:') && r.url() !== url) errors.push(r.url().slice(0, 120));
        });
        page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
        page.on('console', (m) => {
          if (m.type() === 'error') errors.push(m.text().slice(0, 200));
        });
        await page.route(/^https?:/, (r) => r.abort());
        await page.goto(url + '#a-frame-within-a-frame');
        assert.equal(await page.locator('section.zs-section').count(), 14);
        assert.ok(
          await page
            .locator('img')
            .evaluateAll((imgs) => imgs.length > 10 && imgs.every((i) => i.naturalWidth > 0)),
        );
        if (javaScriptEnabled) {
          const deepLink = page.locator('dialog[open] #a-frame-within-a-frame');
          await deepLink.waitFor();
          await page.keyboard.press('Escape');
          await deepLink.waitFor({ state: 'hidden' });
          await checkProducts(page);
        } else {
          assert.equal(await page.locator('.zs-fold-body:visible').count(), 6);
          assert.equal(await page.locator('[data-slot=detail]:visible').count(), 3);
        }
        assert.deepEqual(errors, []);
        await page.close();
      }
      console.log(engine.name() + ' passed with and without JavaScript.');
    } finally {
      await browser.close();
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw new Error('Pass the compiled collection.html file');
  await offline(process.argv[2]);
}

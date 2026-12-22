// node docs/tests/page-studies/check.mjs [standalone.html] or set ZEL to a matching development CLI.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, copyFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { chromium, webkit } from '@playwright/test';

const here = import.meta.dirname;
async function build() {
  const out = path.join(here, 'generated');
  const source = path.join(here, '../../zellij-docs/content/assets');
  await mkdir(path.join(out, 'assets'), { recursive: true });
  for (const name of ['compose-study.svg', 'compose-motion.mp4', 'compose-motion.en.vtt', 'editorial', 'editions'])
    await cp(path.join(source, name), path.join(out, 'assets', name), { recursive: true });
  await copyFile(path.join(here, 'immersive.md'), path.join(out, 'immersive.md'));
  const zel = process.env.ZEL || path.resolve('cli/target/debug/zel');
  execFileSync(zel, ['html', path.join(out, 'immersive.md'), '--force', '--offline'], { stdio: 'inherit' });
  return path.join(out, 'immersive.html');
}
const file = process.argv[2] ?? (await build());
const url = pathToFileURL(file).href;
const html = await readFile(file, 'utf8');
assert.ok(html.includes('data-zel-media='));
assert.equal(html.split('id="zellij-file-page"').at(-1).includes('data:video/'), false);

async function scroll(stage, fraction) {
  await stage.evaluate((el, fraction) => {
    const rect = el.getBoundingClientRect();
    scrollTo({ top: scrollY + rect.top + (rect.height - innerHeight) * fraction, behavior: 'instant' });
  }, fraction);
  await stage.page().waitForFunction(
    ({ el, fraction }) => {
      const value = el.style.getPropertyValue('--zs-progress');
      return !!value && Math.abs(Number(value) - fraction) < 0.01;
    },
    { el: await stage.elementHandle(), fraction },
    { timeout: 7000 },
  );
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    for (const width of [1280, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message.slice(0, 160)));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text().slice(0, 160));
      });
      page.on('request', (r) => {
        if (/^https?:/.test(r.url())) errors.push('External request');
      });
      await page.route(/^https?:/, (route) => route.abort());
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForFunction(
        () =>
          document.querySelectorAll('.zs-stage').length > 0 &&
          [...document.querySelectorAll('.zs-stage')].every((el) => el.dataset.running),
        null,
        { timeout: 15000 },
      );
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.equal(
        await page.evaluate(
          () =>
            [...document.links].filter(
              (a) =>
                a.getAttribute('href')?.startsWith('#') &&
                !document.getElementById(decodeURIComponent(a.hash.slice(1))),
            ).length,
        ),
        0,
      );
      const stage = (name) => page.locator('[data-stage=' + name + ']').first();
      const reveal = stage('reveal');
      await scroll(reveal, 0.52);
      assert.ok(Math.abs((await reveal.locator('.zs-stage-cover').boundingBox()).y) < 2);
      assert.ok((await reveal.locator('.zs-stage-sheet').boundingBox()).y < 410);
      const portals = page.locator('[data-stage=portal]');
      for (const portal of await portals.all()) {
        const video = portal.locator('video');
        for (const fraction of [0.73, 0.19]) {
          await scroll(portal, fraction);
          const opacity = await portal
            .locator('.zs-stage-copy')
            .evaluate((el) => Number(getComputedStyle(el).opacity));
          assert.ok(fraction > 0.6 ? opacity < 0.05 : opacity > 0.95);
          if (await video.count()) {
            await page.waitForFunction(
              ({ el, fraction }) =>
                el.readyState >= 2 &&
                el.paused &&
                !el.seeking &&
                Math.abs(el.currentTime - fraction * (el.duration - 0.05)) < 0.15,
              { el: await video.elementHandle(), fraction },
              { timeout: 12000 },
            );
          }
        }
      }
      const exploded = stage('exploded');
      const gap = () =>
        exploded.evaluate((el) => {
          const layers = el.querySelectorAll('.zs-stage-art');
          return (
            layers[layers.length - 1].getBoundingClientRect().top - layers[0].getBoundingClientRect().top
          );
        });
      await scroll(exploded, 0);
      const closed = await gap();
      await scroll(exploded, 0.9);
      assert.ok((await gap()) > closed + 75);
      await scroll(exploded, 0);
      assert.ok(Math.abs((await gap()) - closed) < 2);
      for (const sequence of await page.locator('[data-stage=sequence]').all()) {
        const arts = sequence.locator('.zs-stage-art');
        for (const fraction of [1, 0]) {
          await scroll(sequence, fraction);
          assert.equal(
            await (fraction ? arts.last() : arts.first()).evaluate((el) => getComputedStyle(el).opacity),
            '1',
          );
          assert.ok(Math.abs((await arts.first().boundingBox()).y) <= 2);
        }
      }
      const rail = page.locator('[data-look=editorial] .zellij-carousel-track').first();
      await rail.scrollIntoViewIfNeeded();
      assert.ok(await rail.evaluate((el) => el.scrollWidth > el.clientWidth));
      const portal = stage('portal');
      await scroll(portal, 0);
      await portal.getByRole('button', { name: 'Read without effects' }).click();
      await portal.locator('video[controls]').waitFor();
      await portal.getByRole('button', { name: 'Enable scroll effects' }).click();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('[data-running]').first().waitFor({ state: 'detached' });
      assert.equal(await page.locator('.zs-stage video:not([controls])').count(), 0);
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll('.zs-stage-art')].every(
            (el) => getComputedStyle(el).opacity === '1' && getComputedStyle(el).position !== 'sticky',
          ),
        null,
        { timeout: 3000 },
      );
      await page.emulateMedia({ media: 'print', reducedMotion: 'no-preference' });
      await page.waitForFunction(() => !document.querySelector('[data-running]'));
      assert.deepEqual(errors, []);
      console.log(
        engine.name(),
        width,
        'scroll, reverse, controls, reduced motion, print and local media OK',
      );
      await page.close();
    }
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.route(/^https?:/, (route) => route.abort());
    await page.goto(url, { timeout: 90000 });
    assert.equal(await page.locator('[data-running]').count(), 0);
    assert.ok(await page.locator('.zs-stage video[controls]').count());
    assert.ok(
      await page.evaluate(() => [...document.images].every((img) => img.complete && img.naturalWidth)),
    );
    assert.ok(
      await page
        .locator('.zs-stage-copy')
        .evaluateAll((nodes) => nodes.every((node) => node.getBoundingClientRect().height > 0)),
    );
    console.log(engine.name(), 'no-script reading order and images OK');
  } finally {
    await browser.close();
  }
}

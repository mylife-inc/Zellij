import assert from 'node:assert/strict';
import { copyFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from '@playwright/test';

// Use only the checked-in illustrations and clip. Catch a missing runtime
// component even if the server-rendered document looks right without JS.
export async function checkCampaign(file, run) {
  const assets = new URL('../../docs/zellij-docs/content/assets/', import.meta.url);
  await copyFile(new URL('compose-motion.mp4', assets), file('motion.mp4'));
  await copyFile(new URL('recorder/focus-0.svg', assets), file('hill.svg'));
  await copyFile(new URL('recorder/focus-3.svg', assets), file('forest.svg'));
  const slides = Array.from({ length: 9 }, (_, i) =>
    '### View ' + (i + 1) + '\n![The hills :: forest.svg]\n\nListen for the birds.').join('\n\n');
  await writeFile(file('campaign.md'), `---
presentation:
  layout: showcase
  campaign: true
  images:
    hill.svg: { copy: bottom, clip: motion.mp4, mobileClip: motion.mp4 }
---
::: hero billboard
# High country
![The ridge :: hill.svg]
:::

::: grid promos
## Locations

### Lookout
![The lookout :: forest.svg]

### Path
![The trail :: forest.svg]
:::

::: gallery cinema
## A day in the hills

${slides}
:::
`);
  run('html', 'campaign.md');
  for (const [engine, width] of [[chromium, 1280], [webkit, 390]]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width, height: 800 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route(/^https?:/, route => { errors.push('external media'); return route.abort(); });
      await page.goto(pathToFileURL(file('campaign.html')).href);
      const dots = page.locator('.zs-dot');
      await dots.nth(8).waitFor();
      const clip = page.locator('video.zel-campaign-clip');
      assert.equal(await clip.getAttribute('src'), null);
      const tops = await page.locator('[data-look=promos] .zs-cell').evaluateAll(
        cells => cells.map(cell => cell.getBoundingClientRect().top),
      );
      assert.equal(tops.length, 2);
      assert.equal(tops[0] === tops[1], width > 734);
      assert.equal(await page.evaluate(() => document.body.scrollWidth - innerWidth), 0);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      // The decoder may be unavailable. The responsive still must also work.
      await page.waitForFunction(() => document.querySelector('video')?.src.startsWith('data:video/mp4'));
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForFunction(() => document.querySelector('video')?.paused);
      await dots.nth(2).click();
      await page.waitForFunction(() => document.querySelectorAll('.zs-dot')[2]?.hasAttribute('aria-current'));
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  }
}

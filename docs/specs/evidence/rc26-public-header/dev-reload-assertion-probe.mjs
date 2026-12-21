import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { chromium, webkit, expect } from '@playwright/test';

const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const width = Number(url.searchParams.get('width') ?? 80);
  res.setHeader('Content-Type', 'text/html');
  res.end(`<img alt="Watched image" src="data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='40'/>`)}">`);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
try {
  for (const [name, engine] of Object.entries({ chromium, webkit })) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage();
      await page.goto(origin);
      await expect(page.getByAltText('Watched image')).toHaveJSProperty('naturalWidth', 80);
      // Deliberately hold the old callback across a real navigation to reproduce
      // the Windows failure class deterministically, not its natural incidence.
      let evaluating;
      const ready = new Promise(resolve => evaluating = resolve);
      await page.exposeFunction('evaluating', evaluating);
      const old = expect.poll(() => page.getByAltText('Watched image').evaluate(async img => {
        await window.evaluating();
        await new Promise(resolve => setTimeout(resolve, 3000));
        return img.naturalWidth;
      }), { timeout: 30000 }).toBe(160);
      const rejected = assert.rejects(old, /Execution context was destroyed/);
      await ready;
      await page.goto(`${origin}?width=160`);
      await rejected;
      await page.goto(origin);
      const current = expect(page.getByAltText('Watched image')).toHaveJSProperty('naturalWidth', 160, { timeout: 30000 });
      for (const width of [120, 140, 160]) await page.goto(`${origin}?width=${width}`);
      await current;
      await assert.rejects(expect(page.getByAltText('Watched image')).toHaveJSProperty('naturalWidth', 999, { timeout: 250 }), /999/);
      console.log(`${name}: old callback rejects on navigation; locator assertion survives three navigations; wrong final width still fails.`);
    } finally { await browser.close(); }
  }
} finally { await new Promise(resolve => server.close(resolve)); }

// The same synthetic books and assertions exercise native and rich renderers.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {expect} from '@playwright/test';
export async function checkCsl(page,origin,captures,prefix,{rich=false,kind='author-date'}={}) {
  const route=name=>new URL(rich?`${name}/index.html`:name,origin).href;
  const errors=[];const onError=e=>errors.push(e.message);page.on('pageerror',onError);
  try {
    await page.goto(route('chapters/one.html'));
    const article=page.locator('article').first();
    if(kind==='note') {
      await expect(article.locator('.footnote-reference a')).toHaveText(['1','2','3','4']);
      await expect(article.locator('.footnote-definition')).toHaveCount(4);
      await expect(article.locator('.footnote-definition').nth(1)).toContainText('Ibid.');
      await expect(article.locator('.footnote-definition').nth(2)).toContainText("Zed's <script> & argument");
      await article.locator('.footnote-reference a').nth(2).click();
      await expect(page.locator('#early')).toBeInViewport();
      await page.goto(route('two.html'));
      await expect(page.locator('article .footnote-reference a')).toHaveText('5');
      await expect(page.locator('article .footnote-definition')).toContainText('Ibid.');
    } else if(kind==='numeric') {
      await expect(article).toContainText('[1, 2]');
      assert.equal(await article.locator('.csl-sup').first().evaluate(e=>getComputedStyle(e).verticalAlign),'super');
    } else {
      await expect(article).toContainText('(Alpha, 2024, pp. 42–44; Zulu, 2025)');
      const links=article.locator('a[href*="bibliography.html"]');
      const first=links.first();await expect(first).toContainText('Alpha');
      await first.focus();await page.keyboard.press('Enter');
      await expect(page.locator('#_zel-bib-a')).toBeInViewport();
    }
    await page.goto(route('bibliography.html'));
    await expect(page.locator('.zellij-csl-bibliography > li')).toHaveCount(2);
    const italic=page.locator('#_zel-bib-a .csl-italic').first();
    await expect(italic).toHaveText('A careful argument');
    assert.equal(await italic.evaluate(e=>getComputedStyle(e).fontStyle),'italic');
    const caps=page.locator('#_zel-bib-a .csl-small-caps').first();
    assert.equal(await caps.evaluate(e=>getComputedStyle(e).fontVariantCaps),'small-caps');
    await expect(page.locator('#_zel-bib-z')).toContainText("Zed's <script> & argument");
    assert.equal(await page.locator('article script').count(),0);
    if(kind==='numeric') {
      const labels=await page.locator('.csl-first-field').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().x));
      const bodies=await page.locator('.csl-entry-content').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().x));
      assert(Math.abs(labels[0]-labels[1])<1);assert(Math.abs(bodies[0]-bodies[1])<1);
    }
    for (const width of [1280,390]) {
      await page.setViewportSize({width,height:900});await page.evaluate(()=>document.fonts.ready);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'CSL publication overflows');
      await mkdir(captures,{recursive:true});await page.screenshot({path:path.join(captures,`${prefix}-${width}.png`),fullPage:true});
    }
    assert.deepEqual(errors,[]);
  }finally {page.off('pageerror',onError);}
}

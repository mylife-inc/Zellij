// Run with matching renderer and PDF caches. The test harness needs Playwright
// and pdftotext. The tested zel process gets an empty executable search path.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from '@playwright/test';
import { checkCampaign } from './check-campaign.mjs';
import { checkShowcase } from './check-product-presets.mjs';

const binary = path.resolve(
  process.argv[2] ?? 'cli/target/debug/zel' + (process.platform === 'win32' ? '.exe' : ''),
);
const root = await mkdtemp(path.join(os.tmpdir(), 'zel chapter été '));
const env = {
  ...process.env,
  PATH: path.join(root, 'empty'),
  ZEL_ENGINE_BASE_URL: 'http://127.0.0.1:1/',
  ZEL_PDF_BASE_URL: 'http://127.0.0.1:1/',
};
delete env.ZEL_PDF_BACKEND;
const run = (...args) =>
  execFileSync(binary, [...args, '--offline'], { cwd: root, env, timeout: 240000, stdio: 'pipe' });
const file = (name) => path.join(root, name);
const sample =
  '# Measuring motion\n\n::: hero glow\n## Compare frame rates\n\n::actions [See the table :: #results]\n:::\n\nThe travel time is $t=d/v$.\n\n::: section\n::behavior select=one controls=tabs\n## Pick a camera\n\n### Ridge\nRidge uses the wide lens.\n\n### Valley\nValley uses the macro lens.\n:::\n\n::: benchmark unit=fps\n## Results\n\n| Size | Scene | Air | Studio |\n| --- | --- | --- | --- |\n| 4K | Park | 60 | 120 |\n| HD | Park | 144 | 240 |\n| 4K | Hill | 55 | 113 |\n| HD | Hill | 135 | 237 |\n:::\n\n![Wave :: wave.png]\n\n[Documentation :: https://zellij.shebka.net]\n';
try {
  await mkdir(env.PATH);
  await mkdir(file('notes'));
  await copyFile(
    path.join(import.meta.dirname, 'fixtures/pdf-book/content/assets/wave.png'),
    file('notes/wave.png'),
  );
  await writeFile(file('notes/chapter.md'), sample);
  await writeFile(file('notes/unrelated.md'), 'This text must never enter the output.');
  run('html', 'notes/chapter.md');
  run('compile', 'notes/chapter.md', '-o', 'alone/chapter.html');
  const html = await readFile(file('alone/chapter.html'));
  assert(html.equals(await readFile(file('notes/chapter.html'))));
  assert(!html.includes('This text must never enter'));
  assert.deepEqual(await readdir(file('alone')), ['chapter.html']);
  assert.throws(() => run('html', 'notes/chapter.md'), /already exists/);
  assert.throws(() => run('html', 'notes/chapter.md', '-o', 'wrong.pdf'), /expected a .html/);
  await writeFile(file('fail.mdx'), '{process.exit(0)}');
  assert.throws(() => run('compile', 'fail.mdx', '--force', '-o', 'alone/chapter.html'), /Expressions/);
  assert(html.equals(await readFile(file('alone/chapter.html'))));
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ reducedMotion: 'reduce' });
      const url = pathToFileURL(file('alone/chapter.html')).href;
      const errors = [];
      page.on('request', (request) => {
        if (request.url() !== url && !request.url().startsWith('data:')) errors.push(request.url());
      });
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text().slice(0, 200));
      });
      await page.route(/^https?:/, (route) => route.abort());
      await page.goto(url);
      await page.locator('.zs-options button').last().click();
      assert.match(await page.locator('.zs-panel:visible').innerText(), /macro lens/);
      assert.equal(await page.locator('img').evaluate((img) => img.naturalWidth), 500);
      assert(await page.locator('mjx-container svg').count());
      await page.getByText('See the table').click();
      await page.waitForURL(url + '#results');
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  }
  console.log('Identical self-contained HTML and safe output replacement verified in Chromium and WebKit.');
  await writeFile(
    file('notes/chapter.mdx'),
    sample
      .replace('::: hero glow', '<Hero variant="glow">')
      .replace('::actions [See the table :: #results]', '<Actions>[See the table :: #results]</Actions>')
      .replace(':::\n', '</Hero>\n'),
  );
  run('pdf', 'notes/chapter.mdx');
  const extracted = (name) => execFileSync('pdftotext', [file(name), '-'], { encoding: 'utf8' });
  const text = extracted('notes/chapter.pdf');
  for (const term of ['Ridge uses', 'Valley uses', '120', '144', '237', 'Unit: fps', 'Wave'])
    assert(text.includes(term), term);
  assert.doesNotMatch(text, /:::|<Hero|Contents|Anonymous|Chapter 1/);
  // Compile the published shorthand examples together. The print backend
  // uses a local PNG in place of each illustration in the web edition.
  const guide = await readFile(
    path.join(import.meta.dirname, '../../docs/zellij-docs/content/03-sections/products.mdx'),
    'utf8',
  );
  const productExamples = [...guide.matchAll(/^```md\n([\s\S]*?)\n```/gm)].filter(
    (match) => match[1].startsWith('::: ') && match[1].endsWith('\n:::'),
  );
  assert.equal(productExamples.length, 14);
  const products = productExamples.map((match) => match[1]).join('\n\n');
  await writeFile(
    file('notes/products.md'),
    '# Field guide\n\n' + products.replaceAll(/assets\/(?:editorial|editions)\/[\w-]+\.webp/g, 'wave.png'),
  );
  const showcase = productExamples
    .map(([, block]) => {
      if (block.startsWith('::: hero split')) return '::: section\n## In the field\n\n' + block + '\n:::';
      return block;
    })
    .join('\n\n');
  await writeFile(
    file('notes/portrait.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1400"><rect width="800" height="1400" fill="indigo"/></svg>',
  );
  await writeFile(
    file('notes/showcase.md'),
    '---\npresentation: { layout: showcase, theme: cupertino }\n---\n' +
      showcase.replaceAll(/assets\/(?:editorial|editions)\/[\w-]+\.webp/g, 'portrait.svg'),
  );
  run('html', 'notes/showcase.md');
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage();
      await page.goto(pathToFileURL(file('notes/showcase.html')).href);
      await checkShowcase(page);
    } finally {
      await browser.close();
    }
  }
  console.log('Showcase hover, reduced motion and full-height paired artwork verified.');
  await checkCampaign(file, run);
  run('pdf', 'notes/products.md');
  const print = extracted('notes/products.pdf').replace(/\s+/g, ' ');
  let cursor = 0;
  for (const detail of [
    'Travel',
    'Desk',
    'Studio Plus',
    'A frame within a frame',
    'On the shelf',
    'A first glimpse',
    'With a field guide',
    'With a print',
    'With a stand',
    'Blue hour',
    'First light',
    'Trim sizes',
    'Can I see a sample',
    'choose the binding',
    'Explore the field guide',
    'Printed colours depend',
  ]) {
    const at = print.indexOf(detail, cursor);
    assert(at >= 0, 'Missing or out-of-order text in the product PDF: ' + detail);
    cursor = at + detail.length;
  }
  assert.doesNotMatch(print, /:::|::group|::more|::actions/);
  await writeFile(
    file('summary.yaml'),
    'type: markdown-prose\nheading: Summary\nbody: |\n  @hero glow\n  ## Sound\n  Keep this detail.\n  @end\n',
  );
  run('compile', 'summary.yaml', '-o', 'print/summary.pdf');
  assert.match(extracted('print/summary.pdf'), /Keep this detail/);
  run('compile', 'summary.yaml');
  assert((await readFile(file('summary.html'))).includes('Keep this detail'));
  assert.equal(await readFile(file('notes/chapter.md'), 'utf8'), sample);
  console.log('MDX and YAML, print reading order, tables, offline execution and untouched sources verified.');
} finally {
  await rm(root, { recursive: true, force: true });
}

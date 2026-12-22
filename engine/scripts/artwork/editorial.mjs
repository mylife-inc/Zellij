// Rebuild the 4000 × 1600 documentation hero from typeset pages.
// Run with the workspace dependencies, Chromium and macOS system fonts.
import { chromium } from 'playwright';
import katex from 'katex';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const assets = new URL('../../../docs/zellij-docs/content/assets/', import.meta.url);
const css = pathToFileURL(createRequire(import.meta.url).resolve('katex/dist/katex.min.css'));
const photo = async name => 'data:image/webp;base64,' +
  (await readFile(new URL('editorial/' + name + '.webp', assets))).toString('base64');
const equation = tex => katex.renderToString(tex, { displayMode: true, throwOnError: true });

// Partial sums of the Fourier series for a square wave. Each successive
// slice includes one more odd harmonic.
function harmonics() {
  let plot = '';
  for (let n = 1; n <= 25; n++) {
    const points = [];
    for (let i = 0; i <= 750; i++) {
      const t = (i / 750 - .5) * 2 * Math.PI;
      let sum = 0;
      for (let k = 1; k <= 2*n-1; k += 2) sum += Math.sin(k*t) / k;
      const x = 131 + i * .405 - n * 4.95;
      const y = 68 + n * 4.0 - i * .044 - 46 * 4 * sum / Math.PI;
      points.push(x.toFixed(2) + ',' + y.toFixed(2));
    }
    plot += `<polyline points="${points.join(' ')}" fill="none"
      stroke="hsl(${189 + n * 2.6} 84% ${45 + n * .34}%)" stroke-width="1.45"/>`;
  }
  return `<svg viewBox="0 -22 448 260">${plot}</svg>`;
}

const design = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${css}">
<style>
*{box-sizing:border-box}
body{margin:0;width:2000px;height:800px;overflow:hidden;background:white;color:#11161c;
  font:19px/1.32 Georgia,serif;-webkit-font-smoothing:antialiased}
main{display:flex;align-items:center;justify-content:center;gap:37px;height:100%;padding-bottom:16px}
article{position:relative;width:503px;height:660px;padding:34px 42px;background:#fff;
  box-shadow:0 3px 7px #080e1914,0 13px 19px -10px #0d112333,0 24px 60px -16px #0d142238,
  0 0 0 1px #1014220d;overflow:hidden}
.dark{background:#000}
.dark article{box-shadow:0 0 1px 1px #ffffff2b,0 20px 62px -15px #aec9fe35}
.dark .math{background:#f6f8ff}
.dark .monograph{background:#fffaf5}
header,footer{display:flex;align-items:center;justify-content:space-between;font:600 12px 'Helvetica Neue',sans-serif;
  letter-spacing:.17em;text-transform:uppercase}
footer{position:absolute;bottom:28px;left:42px;right:42px;border-top:1px solid;padding-top:12px;font-size:11px}
header{padding-bottom:14px;border-bottom:1px solid}
h1,h2,p{margin:0;font-weight:400}
.math {transform:rotate(-5deg) translateY(6px)}
.math h1{font:normal 48px/1.1 Baskerville,serif;letter-spacing:-1.7px;margin:28px 0 12px}
.math header,.math footer{color:#254796}
.math p{font:19px/1.34 Baskerville,serif}
.math svg{display:block;width:100%;margin:6px 0 0}
.math .katex-display{margin:11px 0;font-size:17px}
.math .katex {color:#121d41}
.cover{background:#011323 center/cover url(${await photo('kingfisher')});width:524px;height:707px;
  color:#fff;padding:38px 42px;transform:translateY(-1px)}
.cover header{color:#c8e6ec;border:0;font-size:12px;padding-bottom:17px}
.cover h1{font:91px/.95 'Baskerville',serif;letter-spacing:-4px}
.cover em{font-weight:normal;letter-spacing:-5px}
.cover p{font:italic 23px Baskerville,serif;color:#f2d5ae;margin-top:15px}
.cover footer{border-color:#ffffff55;color:#f0f1ec}
.monograph{transform:rotate(5deg) translateY(6px);font-family:'Helvetica Neue',sans-serif}
.monograph h1{font:500 62px/.95 'Helvetica Neue',sans-serif;letter-spacing:-4.2px;margin:22px 0 20px}
.monograph img{display:block;width:100%;height:300px;object-fit:cover;object-position:50% 62%;margin:16px 0}
.monograph p{font:italic 20px/1.16 Baskerville,serif}
.monograph footer{border:0}
.monograph header span{color:#194bae}
</style>
<main>
<article class="math">
<header>Harmonic analysis <span>04</span></header>
<h1>Fourier series</h1>
<p>Every odd harmonic adds a finer detail to the wave. Look closely at the crests near each jump.</p>
${harmonics()}
${equation(String.raw`S_N(x)=\frac{4}{\pi}\sum_{k=0}^{N-1}\frac{\sin((2k+1)x)}{2k+1}`)}
${equation(String.raw`b_n=\frac{2}{\pi}\int_0^\pi\!\sin(nx)\,dx=\frac{2(1-(-1)^n)}{n\pi}`)}
<footer>Signals and symmetry <span>128</span></footer>
</article>
<article class="cover">
<header>Natural history <span>Volume 01</span></header>
<h1>The art <em>of</em><br><em>flight</em></h1>
<p>The river kingfisher</p>
<footer>Field studies <span>Alcedo atthis</span></footer>
</article>
<article class="monograph">
<header>Architecture <span>Essay No. 08</span></header>
<h1>Space<br>and light.</h1>
<img src="${await photo('museum')}">
<p>One curve frames the sky. Another draws a thin line of shade across the gallery.</p>
<footer>Form and structure <span>045</span></footer>
</article>
</main>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport:{width:2000,height:800},deviceScaleFactor:2});
  await page.goto(new URL('editorial.mjs', import.meta.url).href);
  await page.setContent(design);
  await page.evaluate(async () => {
    await document.fonts.ready;
    if (!document.fonts.check('20px KaTeX_Main')) throw new Error('Missing math font');
    for (const sheet of document.querySelectorAll('article')) {
      if (sheet.getBoundingClientRect().bottom >= innerHeight) throw new Error('Clipped page');
      const foot = sheet.querySelector('footer');
      const last = foot.previousElementSibling;
      if (last.offsetTop + last.offsetHeight > foot.offsetTop) throw new Error('Overlapping folio on ' + sheet.className);
    }
  });
  for (const mode of ['light','dark']) {
    await page.evaluate(mode => document.body.className = mode, mode);
    const file = mode === 'dark' ? 'book-night' : 'book';
    const output = await sharp(await page.screenshot()).webp({quality:94,smartSubsample:true,effort:6})
      .toFile(fileURLToPath(new URL('home/' + file + '.webp', assets)));
    console.log(file, output.width, output.height, output.size);
  }
} finally { await browser.close(); }

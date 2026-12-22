// Rebuild the gallery's book studies. Run with the workspace Chromium on macOS.
// The stage, spine, reverse, print proofs and transparent covers share one layout.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = new URL('../../../docs/zellij-docs/content/assets/', import.meta.url);
const out = new URL('editions/', root);
await mkdir(out, { recursive: true });
const collection = [
  ['clay', '01', 'First light', 'egret', '#ad4b2c', 'At the water’s edge', 'Light catches the tips of a white egret’s wings. The last drops of water still hang in the air.'],
  ['ink', '02', 'Tidal', 'wave', '#042844', 'Below the surface', 'As a wave breaks, it folds a pocket of air into the sea. For an instant, the water holds the shape of a shell.'],
  ['sage', '03', 'Highlands', 'valley', '#215346', 'A river through the hills', 'A footpath follows the crest of a green ridge. Far below, the river splits into narrow strands of silver.'],
  ['slate', '04', 'Form', 'museum', '#424855', 'A study of space', 'The roof turns against the blue sky. A moving line of shadow traces the curve of the gallery.'],
];

const layout = ([finish, number, title, photo, color, subtitle, prose]) => `<!doctype html>
<meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(ellipse at 15% 10%,#fff,#ececee 75%,#dedee1);
  font:16px 'Helvetica Neue',sans-serif; color:#fff8e9;--cover:${color};--gilt:#fae1b0}
main{display:grid;grid-template-rows:100%;place-items:center;height:100vh}
article{display:none;position:relative;width:444px;height:588px;background:var(--cover);
  padding:36px 34px 30px 46px;border-radius:4px 2px 2px 4px;overflow:hidden;
  box-shadow:inset 1px 1px 1px #ffffff75,inset -1px -2px 1px #0003,0 3px 4px #181c2440,
  4px 12px 18px -9px #0f141d66,8px 29px 44px -18px #0f141d55}
article:after{content:'';position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(90deg,#0003,transparent 2px,#fff1 6px,transparent 10px,#0003 15px,#fff2 17px,transparent 21px),
  repeating-linear-gradient(90deg,#fff1,transparent 1px,transparent 2px),
  repeating-linear-gradient(0deg,#0001,transparent 1px,transparent 2px)}
.front .cover,.back .reverse,.side .spine,.edge .leaves,.lid .cover,.base .reverse,.pages .leaves{display:block}
header,footer{font-size:12px;letter-spacing:2.4px;text-transform:uppercase;display:flex;
  justify-content:space-between;align-items:center;color:var(--gilt);font-weight:500}
header{padding-bottom:15px;border-bottom:1px solid}
footer{position:absolute;bottom:29px;left:46px;right:34px}
h1{font:normal 84px/1.1 Baskerville,serif;letter-spacing:-4px;margin:14px 0 17px}
h2{font:italic 25px/1.1 Baskerville,serif;margin:19px 0}
img{width:100%;height:288px;display:block;object-fit:cover}
.reverse{padding:36px 46px 30px 34px;transform:scaleX(-1)}
.reverse>*{transform:scaleX(-1)}
.reverse p{font:32px/1.15 Baskerville,serif;margin-top:50px;letter-spacing:-.45px}
.reverse footer{left:46px;right:34px;border-top:1px solid;padding-top:16px}
.spine{width:70px;padding:34px 16px;writing-mode:vertical-rl;display:none;border-radius:8px;
  background:linear-gradient(90deg,#0003,#fff2 18%,transparent 45%,#0003),var(--cover)}
.spine strong{font:42px/1 Baskerville,serif;letter-spacing:-1px}
.spine span{font-size:14px;letter-spacing:3px;text-transform:uppercase}
.side .spine{display:flex;align-items:center;justify-content:space-between}
.leaves{width:64px;padding:0;border:solid var(--cover);border-width:3px 6px;
  background:repeating-linear-gradient(90deg,#dacfc0,#fffdf5 1px,#faf5eb 3px)}
.leaves:after{display:none}
[data-proof='0'] .cover>*,[data-proof='1'] .cover>:not(img),[data-proof='2'] .cover>:is(header,footer,h2){visibility:hidden}
body:is(.lid,.pages,.base){background:transparent}
:is(.lid,.pages,.base) article{transform:matrix(1,.285,-.69,.35,0,-6);
  box-shadow:0 10px 0 var(--cover),0 17px 0 #132436,0 27px 18px #13243633}
.pages article{width:432px;height:570px;border:0;
  background:linear-gradient(90deg,#dfd8c2,#fff 10%,#f7f1dd);
  box-shadow:0 12px #e9e1cd,0 13px #cbbda0,0 25px #e9e1cd,0 26px #cbbda0,0 39px #eee8d8,0 45px 18px #13243644}
.base article>*{visibility:hidden}
</style><main>
<article class="cover"><header>Field studies <span>Vol. ${number}</span></header>
<h1>${title}</h1><img src="${new URL('editorial/' + photo + '.webp', root)}"><h2>${subtitle}</h2>
<footer>Photographic essays <span>${number}</span></footer></article>
<article class="reverse"><header>Field studies <span>Vol. ${number}</span></header>
<p>${prose}</p><footer>${title} <span>${finish}</span></footer></article>
<article class="spine"><strong>${title}</strong><span>Field studies</span><span>${number}</span></article>
<article class="leaves"></article></main>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport:{width:768,height:768}, deviceScaleFactor:2});
  await page.goto(import.meta.url);
  async function render(name, view, proof = '') {
    const layer = ['lid', 'base', 'pages'].includes(view);
    await page.setViewportSize({width:layer ? 960 : 768, height:layer ? 420 : 768});
    await page.evaluate(([view, proof]) => {
      document.body.className = view;
      document.body.dataset.proof = proof;
    }, [view, proof]);
    const fits = await page.evaluate(() => [...document.querySelectorAll('article')].every(el => {
      const box = el.getBoundingClientRect();
      return box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
    }));
    if (!fits) throw new Error('Clipped edition ' + name);
    const file = fileURLToPath(new URL(name + '.webp', out));
    const data = await page.screenshot({omitBackground:layer});
    const result = await sharp(data).webp({quality:91, smartSubsample:true, effort:5}).toFile(file);
    console.log(name, result.width, result.height, result.size);
  }
  for (const edition of collection) {
    await page.setContent(layout(edition));
    await page.evaluate(() => document.querySelector('img').decode());
    for (const view of ['front','side','back']) await render(edition[0] + '-' + view, view);
    if (edition[0] === 'ink') {
      for (const view of ['edge','lid','pages','base']) await render(view, view);
      for (let step=0;step<3;step++) await render('proof-' + step, 'front', String(step));
    }
  }
  // A wide contact sheet fits the documentation index without cropping the books.
  const jackets = [];
  for (const edition of collection) {
    await page.setContent(layout(edition));
    jackets.push(await page.locator('.cover').evaluate(el => el.outerHTML));
  }
  await page.setViewportSize({width:1020,height:600});
  await page.evaluate(({jackets, colours}) => {
    const main = document.querySelector('main');
    main.innerHTML = jackets.join('');
    main.style.cssText = 'display:flex;align-items:center;justify-content:center;';
    document.body.className = 'front';
    for (const [i, book] of [...main.children].entries()) {
      book.style.cssText = 'flex:none;margin:0 -114px;--cover:' + colours[i]
        + ';transform:translateY(' + (Math.abs(i - 1.5) * 26 - 26) + 'px) rotate('
        + ((i - 1.5) * 7) + 'deg) scale(.64)';
    }
    return Promise.all([...document.images].map(im => im.decode())).then(() => true);
  }, {jackets, colours:collection.map(item => item[4])});
  await sharp(await page.screenshot()).webp({quality:92,smartSubsample:true})
    .toFile(fileURLToPath(new URL('collection.webp', out)));
} finally { await browser.close(); }

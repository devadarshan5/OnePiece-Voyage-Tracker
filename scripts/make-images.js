// =========================================================================
// make-images.js - OPTIONAL tool. Makes the little pictures in src/static/:
//   favicon-32.png, icon-192.png, apple-touch-icon.png   the tab / home-screen icon
//   og.jpg                                                the picture shown when the link is shared
//
// You do NOT need to run this to build the site: the finished pictures are already in src/static/
// and are copied into the site by `npm run build`. Run it only if you want to change them:
//   1. replace src/static/source/favicon-original.jpg with your own square-ish image, or edit the
//      title / colours below
//   2. npm install --no-save playwright @fontsource/pirata-one @fontsource/crimson-pro
//      npx playwright install chromium        (once)
//   3. npm run images
// The preview picture is drawn from the site's own artwork (scripts/art.js), so it matches the pages.
// =========================================================================
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, buildModel } from './lib.js';
import { loadLanguages, makeI18n } from './i18n.js';
import { scene, compass } from './art.js';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('✗ Playwright is not installed. See the steps at the top of scripts/make-images.js.');
  process.exit(1);
}

const out = path.join(ROOT, 'src', 'static');
const SOURCE = path.join(out, 'source', 'favicon-original.jpg');

// The favicon source is a little wider than tall. Cut a centred square that keeps the whole picture
// with a small margin (x, y = top-left corner of the square, in source pixels).
const CROP = { x: 60, y: 40, size: 620 };

/** A font file from the optional @fontsource packages, as a data: address (or null if not installed). */
function fontFace(family, pkg, file, weight) {
  try {
    const data = fs.readFileSync(require.resolve(`${pkg}/files/${file}`)).toString('base64');
    return `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${data}) format('woff2')}`;
  } catch { return ''; }
}

const browser = await chromium.launch();
try {
  // ---- 1. icons --------------------------------------------------------------------------------
  const src = `data:image/jpeg;base64,${fs.readFileSync(SOURCE).toString('base64')}`;
  const page = await browser.newPage();
  await page.setContent('<canvas id="c"></canvas>');
  const icons = await page.evaluate(async ({ src, crop, sizes }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    // cut the square out, then shrink in halves: much smoother than one big jump
    let cur = document.createElement('canvas');
    cur.width = cur.height = crop.size;
    cur.getContext('2d').drawImage(img, crop.x, crop.y, crop.size, crop.size, 0, 0, crop.size, crop.size);
    const result = {};
    for (const [name, size] of Object.entries(sizes).sort((a, b) => b[1] - a[1])) {
      let from = cur;
      let w = from.width;
      while (w / 2 > size) {
        const half = document.createElement('canvas');
        half.width = half.height = Math.round(w / 2);
        const hc = half.getContext('2d');
        hc.imageSmoothingQuality = 'high';
        hc.drawImage(from, 0, 0, half.width, half.height);
        from = half; w = half.width;
      }
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const cc = c.getContext('2d');
      cc.imageSmoothingQuality = 'high';
      cc.drawImage(from, 0, 0, size, size);
      result[name] = c.toDataURL('image/png').split(',')[1];
    }
    return result;
  }, { src, crop: CROP, sizes: { 'favicon-32.png': 32, 'apple-touch-icon.png': 180, 'icon-192.png': 192 } });
  for (const [name, b64] of Object.entries(icons)) fs.writeFileSync(path.join(out, name), Buffer.from(b64, 'base64'));
  await page.close();

  // ---- 2. link-preview picture (1200 x 630) ----------------------------------------------------
  const model = buildModel();
  const langs = loadLanguages();
  const I = makeI18n('en', langs);
  const art = scene(model.pages.find((p) => p.id === 'wano'), { W: 1200, H: 630 });
  const faces = fontFace('Pirata One', '@fontsource/pirata-one', 'pirata-one-latin-400-normal.woff2', 400)
    + fontFace('Crimson Pro', '@fontsource/crimson-pro', 'crimson-pro-latin-400-normal.woff2', 400)
    + fontFace('Crimson Pro', '@fontsource/crimson-pro', 'crimson-pro-latin-600-normal.woff2', 600);
  const html = `<!doctype html><meta charset="utf-8"><style>
    ${faces}
    *{box-sizing:border-box;margin:0}
    body{width:1200px;height:630px;overflow:hidden;position:relative;background:#07131f;font-family:'Crimson Pro',Georgia,serif;color:#f3e7c8}
    .art,.art svg{position:absolute;inset:0;width:1200px;height:630px}
    .shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(7,19,31,.94) 0%,rgba(7,19,31,.82) 42%,rgba(7,19,31,.15) 78%,rgba(7,19,31,0) 100%)}
    .vignette{position:absolute;inset:0;box-shadow:inset 0 0 160px rgba(0,0,0,.55)}
    .compass{position:absolute;right:70px;top:150px;width:330px;height:330px;color:#f4c860;opacity:.92;filter:drop-shadow(0 6px 18px rgba(0,0,0,.45))}
    .text{position:absolute;left:84px;top:84px;width:800px}
    .eyebrow{font-size:27px;letter-spacing:.2em;text-transform:uppercase;color:#f4c860;font-weight:600}
    h1{font-family:'Pirata One','Crimson Pro',serif;font-weight:400;line-height:.92;margin-top:22px}
    h1 .a{display:block;font-size:168px;color:#f3e7c8}
    h1 .b{display:block;font-size:122px;color:#f4c860;margin-top:6px}
    .tag{margin-top:30px;font-size:34px;line-height:1.25;color:#dccb9d;white-space:nowrap}
    .chips{position:absolute;left:84px;bottom:44px;font-size:27px;letter-spacing:.06em;color:#f3e7c8;opacity:.85}
    .chips i{font-style:normal;color:#f4c860;margin:0 14px}
  </style>
  <div class="art">${art}</div><div class="shade"></div><div class="vignette"></div>
  ${compass()}
  <div class="text">
    <div class="eyebrow">Unofficial fan guide</div>
    <h1><span class="a">${I.t('brand_a')}</span><span class="b">${I.t('brand_b')}</span></h1>
    <p class="tag">What to watch, in what order, with no spoilers.</p>
  </div>
  <div class="chips">${model.pages.length} sagas<i>·</i>${langs.meta.length} languages<i>·</i>episodes, movies, specials</div>`;
  const shot = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await shot.setContent(html);
  await shot.evaluate(() => document.fonts.ready);
  await shot.screenshot({ path: path.join(out, 'og.jpg'), type: 'jpeg', quality: 90 }); // JPEG keeps it small enough for WhatsApp
  await shot.close();
  console.log('✓ wrote favicon-32.png, apple-touch-icon.png, icon-192.png and og.jpg to src/static/');
} finally {
  await browser.close();
}

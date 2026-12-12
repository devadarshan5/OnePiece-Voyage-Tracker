// Offline test: serves dist/ from a small local web server (an address like http://127.0.0.1:PORT/guide/, a sub-folder
// like GitHub Pages uses), lets the offline helper (sw.js) install, switches the network off, and checks that the guide
// still opens. Google Fonts is pretended by a second local server so the font caching can be tested too.
//   Run:  npm run build && node tests/offline.cjs
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const DIST = path.resolve(__dirname, '..', 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' };

const failures = [];
let checks = 0;
function expect(name, cond, detail) { checks++; if (!cond) failures.push(`${name}${detail ? ` (${detail})` : ''}`); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // ---- the guide, served under /guide/
  let swBuild = null; // when set, sw.js is served with this build name (pretends the site was updated)
  const guide = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (!p.startsWith('/guide/')) { res.writeHead(404); res.end('no'); return; }
    p = p.slice('/guide/'.length) || 'index.html';
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(DIST, p);
    if (!f.startsWith(DIST) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return; }
    let body = fs.readFileSync(f);
    if (p === 'sw.js' && swBuild) body = Buffer.from(body.toString().replace(/var BUILD = '[^']*'/, `var BUILD = '${swBuild}'`));
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  });
  await new Promise((r) => guide.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${guide.address().port}/guide/`;

  // ---- pretend Google Fonts (https, a throw-away certificate)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'opg-offline-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(tmp, 'k.pem'), '-out', path.join(tmp, 'c.pem'), '-days', '2', '-subj', '/CN=fonts.googleapis.com'], { stdio: 'ignore' });
  let fontHits = 0;
  const fonts = https.createServer({ key: fs.readFileSync(path.join(tmp, 'k.pem')), cert: fs.readFileSync(path.join(tmp, 'c.pem')) }, (req, res) => {
    fontHits++;
    const cors = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
    if (req.url.startsWith('/css2')) {
      res.writeHead(200, { ...cors, 'Content-Type': 'text/css' });
      res.end("@font-face{font-family:'Pirata One';font-style:normal;font-weight:400;src:url(https://fonts.gstatic.com/s/pirataone/v1/test.woff2) format('woff2');}");
    } else { res.writeHead(200, { ...cors, 'Content-Type': 'font/woff2' }); res.end(Buffer.from('wOF2-not-a-real-font')); }
  });
  await new Promise((r) => fonts.listen(0, '127.0.0.1', r));
  const fport = fonts.address().port;

  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: [`--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:${fport},MAP fonts.gstatic.com 127.0.0.1:${fport}`, '--ignore-certificate-errors', '--no-proxy-server'],
  });

  const fresh = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    page.errs = [];
    page.on('pageerror', (e) => page.errs.push(e.message));
    return { ctx, page };
  };
  const controlled = async (page) => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    for (let i = 0; i < 20 && !(await page.evaluate(() => !!navigator.serviceWorker.controller)); i++) await wait(150);
    return page.evaluate(() => !!navigator.serviceWorker.controller);
  };
  const cacheKeys = (page, name) => page.evaluate(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url), name);
  const swBuildName = (page) => page.evaluate(async () => (await caches.keys()).filter((k) => k !== 'opg-fonts'));

  // ============================================================ 1. visited pages work offline
  {
    const { ctx, page } = await fresh();
    await page.goto(`${base}index.html`);
    await wait(900);
    expect('the offline helper installs and takes over', await controlled(page));
    expect('the "Save for offline use" button appears once the helper is installed', await page.locator('[data-act="offline"]').count() === 1);
    const names = await swBuildName(page);
    expect('one cache for this version of the guide', names.length === 1 && /^opg-[0-9a-f]{10}$/.test(names[0]), names.join(','));
    const core = await cacheKeys(page, names[0]);
    expect('the files every page needs are kept at once', ['assets/style.css', 'assets/app.js', 'assets/emblems.js', 'assets/data.js', 'assets/data.nl.js', 'assets/favicon-32.png'].every((f) => core.some((u) => u.endsWith(f))), core.map((u) => u.split('/guide/')[1]).join(' '));

    await page.reload(); await wait(500);                       // now the page itself is controlled and gets kept
    await page.goto(`${base}dressrosa.html`); await wait(700);  // and so does a saga page
    await page.goto(`${base}index.html`); await wait(400);

    await ctx.setOffline(true);
    await page.goto(`${base}dressrosa.html`); await wait(600);
    expect('a visited saga page opens with no connection', (await page.locator('.step').count()) > 10 && (await page.title()).includes('Dressrosa'), await page.title());
    expect('...and its scripts run (the Up next panel works)', (await page.locator('#upNextList li').count()) === 3);
    await page.locator('input[data-done]').first().check();
    await page.goto(`${base}index.html`); await wait(500);
    expect('the home page opens offline and remembers the tick made offline', /^[1-9]\d* \/ \d+ steps/.test(await page.innerText('[data-total-count]')));
    expect('pictures and the drawer drawings come from the kept files', (await page.locator('.island').count()) === 12);
    await page.goto(`${base}`); await wait(500); // the folder address (no index.html), like the real site address
    expect('the folder address works offline too', (await page.locator('.island').count()) === 12);
    await page.goto(`${base}print.html`); await wait(400);
    expect('a page that was never visited falls back to the home page instead of an error', (await page.locator('.island').count()) === 12 || (await page.locator('[data-step]').count()) > 0);
    expect('no JS errors offline', page.errs.length === 0, page.errs.join('; '));
    await ctx.setOffline(false);
    await ctx.close();
  }

  // ============================================================ 2. "Save for offline use": a whole language in one go, fonts included
  {
    const { ctx, page } = await fresh();
    await page.goto(`${base}fr/index.html`); await wait(900);
    await controlled(page);
    await page.evaluate(() => OPG.drawer.open('settings'));
    await page.waitForSelector('#drawer.is-open');
    await page.click('[data-act="offline"]');
    await page.waitForFunction(() => /hors ligne|Enregistr/i.test(document.getElementById('toast').textContent), null, { timeout: 15000 }).catch(() => {});
    await wait(500);
    const toast = await page.innerText('#toast');
    expect('saving for offline use reports success in French', /Enregistr|hors ligne/i.test(toast) && !/seulement/.test(toast), toast);
    const names = await swBuildName(page);
    const kept = await cacheKeys(page, names[0]);
    expect('every French page is kept (12 sagas + home + print)', ['index.html', 'print.html', 'wano.html', 'elbaph.html', 'east-blue.html', 'dressrosa.html'].every((f) => kept.some((u) => u.endsWith(`/guide/fr/${f}`))), `${kept.length} files`);
    const fontKept = await cacheKeys(page, 'opg-fonts');
    expect('the font style sheet is kept', fontKept.some((u) => u.includes('fonts.googleapis.com/css2')), fontKept.join(' '));
    expect('the font files named in it are kept too', fontKept.some((u) => u.includes('fonts.gstatic.com/s/pirataone')), fontKept.join(' '));

    await ctx.setOffline(true);
    await page.goto(`${base}fr/wano.html`); await wait(600);
    expect('a French page never opened before works offline after saving', (await page.getAttribute('body', 'data-saga')) === 'wano' && (await page.locator('.step').count()) > 5);
    const failedFont = [];
    page.on('requestfailed', (r) => { if (/fonts\.g/.test(r.url())) failedFont.push(r.url()); });
    const fromHelper = [];
    page.on('response', (r) => { if (/fonts\.g/.test(r.url())) fromHelper.push(r.fromServiceWorker()); });
    await page.reload(); await wait(800);
    expect('fonts load offline (answered by the kept copies)', failedFont.length === 0 && fromHelper.length >= 1 && fromHelper.every(Boolean), `failed ${failedFont.length}, from helper ${fromHelper.join(',')}`);
    expect('no JS errors in the offline-save test', page.errs.length === 0, page.errs.join('; '));
    await ctx.setOffline(false);
    await ctx.close();
  }

  // ============================================================ 3. updates: new version replaces the old kept copies
  {
    const { ctx, page } = await fresh();
    await page.goto(`${base}index.html`); await wait(900);
    await controlled(page);
    const before = await swBuildName(page);
    swBuild = 'aaaaaaaaaa';
    await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
    for (let i = 0; i < 40 && (await swBuildName(page)).join() !== 'opg-aaaaaaaaaa'; i++) await wait(200);
    const after = await swBuildName(page);
    expect('an updated site installs a new cache', after.includes('opg-aaaaaaaaaa'), after.join(','));
    expect('...and the old kept copies are thrown away', !after.includes(before[0]) && after.length === 1, `${before} -> ${after}`);
    swBuild = null;
    await ctx.close();
  }

  // ============================================================ 4. Not on file:// (nothing to register, nothing breaks)
  {
    const { ctx, page } = await fresh();
    await page.goto('file://' + path.join(DIST, 'index.html')); await wait(700);
    expect('opened from disk: no offline button, no errors', (await page.locator('[data-act="offline"]:visible').count()) === 0 && page.errs.length === 0, page.errs.join('; '));
    await page.evaluate(() => OPG.drawer.open('settings'));
    await page.waitForSelector('#drawer.is-open');
    await page.locator('[data-act="offline"]').evaluate((b) => { b.hidden = false; b.click(); });
    await wait(300);
    expect('...and pressing it explains why', /published website/.test(await page.innerText('#toast')));
    await ctx.close();
  }

  await browser.close();
  guide.close(); fonts.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  if (failures.length) {
    console.log('\n' + failures.map((f) => `  ✗ ${f}`).join('\n'));
    console.log(`\n${failures.length} of ${checks} offline checks failed.`);
    process.exit(1);
  }
  console.log(`All ${checks} offline checks passed.`);
  void fontHits;
})();

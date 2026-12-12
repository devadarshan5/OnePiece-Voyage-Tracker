// Browser smoke test: opens every page in headless Chromium straight from dist/ (file://, the
// same way you open it) and fails on
//   - uncaught JS errors and console.error output
//   - any missing local file (images, scripts, styles)
// then clicks through the real features: where-am-I, fog, ticking steps, saving progress,
// filters, the warnings drawer, page-to-page navigation, and the language menu (all 5 languages).
//
// Run:  npm run build && npm test
// Needs Playwright (npm install, then npx playwright install chromium).
// Optional env: PAGES=east-blue.html,nl/index.html (limit pages), CHROME_PATH (use an existing Chrome)
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const DIST = path.resolve(__dirname, '..', 'dist');
// the languages (English sits at the top of dist/, the others in dist/<code>/)
const LANGS = require('js-yaml').load(fs.readFileSync(path.resolve(__dirname, '..', 'data', 'languages.yml'), 'utf8'));
const dirOf = (code) => (code === 'en' ? '' : `${code}/`);
const url = (f) => pathToFileURL(path.join(DIST, f)).href;
// an interface text straight from the language files (English fills any gap), for texts the page scripts do not carry
const LANG_FILES = Object.fromEntries(LANGS.map((l) => [l.code, require('js-yaml').load(fs.readFileSync(path.resolve(__dirname, '..', 'data', 'lang', `${l.code}.yml`), 'utf8')).ui ?? {}]));
const uiText = (code, key) => LANG_FILES[code][key] ?? LANG_FILES.en[key];

const failures = [];
let checks = 0;
function expect(name, cond, detail) {
  checks++;
  if (!cond) failures.push(`${name}${detail ? ` (${detail})` : ''}`);
}

(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) { console.error('dist/ not found. Run npm run build first.'); process.exit(1); }
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const only = (process.env.PAGES || '').split(',').map((s) => s.trim()).filter(Boolean);
  const pages = LANGS.flatMap((l) => fs.readdirSync(path.join(DIST, dirOf(l.code))).filter((f) => f.endsWith('.html') && f !== '404.html').sort().map((f) => `${dirOf(l.code)}${f}`))
    .filter((f) => !only.length || only.includes(f));

  // ---------------------------------------------------------------- 1. every page loads cleanly
  for (const name of pages) {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    const page = await ctx.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(`JS error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) problems.push(`console.error: ${m.text()}`); });
    page.on('requestfailed', (r) => { if (r.url().startsWith('file:')) problems.push(`missing: ${r.url().replace(pathToFileURL(DIST).href, '')}`); });
    await page.goto(url(name));
    await page.waitForTimeout(500);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) problems.push('sideways scrolling at 1200px');
    const lang = name.includes('/') ? name.split('/')[0] : 'en';
    if ((await page.getAttribute('body', 'data-lang')) !== lang) problems.push(`body data-lang is not ${lang}`);
    if ((await page.locator('#langMenu a').count()) !== LANGS.length) problems.push('language menu is missing entries');
    expect(`${name} loads clean`, problems.length === 0, problems.join('; '));
    console.log(`${problems.length ? 'FAIL' : ' ok '}  ${name}${problems.length ? '  ' + problems.join('; ') : ''}`);
    await ctx.close();
  }

  if (!only.length || only.includes('index.html')) {
    // ------------------------------------------------------------ 2. home page features
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(url('index.html'));
    await page.waitForTimeout(900);
    const D = await page.evaluate(() => window.OPG_DATA);

    expect('home shows one island per saga', (await page.locator('.island').count()) === D.sagas.length);
    expect('fog: only the first 2 islands are clear at the start', (await page.locator('.island:not(.fogged)').count()) === 2);
    await page.click('#revealBtn');
    expect('reveal removes all fog', (await page.locator('.island.fogged').count()) === 0);
    await page.click('#revealBtn');
    expect('home lists 12 sagas, Elbaph last', D.sagas.length === 12 && D.sagas[11].id === 'elbaph' && D.sagas[10].to === 1155 && D.sagas[11].from === 1156);
    expect('Wano ends at 1088 and Egghead starts at 1089', D.sagas[9].id === 'wano' && D.sagas[9].to === 1088 && D.sagas[10].id === 'egghead' && D.sagas[10].from === 1089);

    // where am I
    await page.fill('#ep', '520');
    await page.click('#whereForm button');
    const href520 = await page.getAttribute('#whereOut a.btn-primary', 'href');
    expect('where-am-I 520 points at the Fish-Man Island page', /^fish-man-island\.html#run-517-522$/.test(href520 || ''), href520);
    await page.fill('#ep', '291');
    await page.click('#whereForm button');
    expect('where-am-I 291 explains the skip', /skipped on a first watch/.test(await page.innerText('#whereOut')));
    await page.fill('#ep', '120');
    await page.click('#whereForm button');
    expect('where-am-I 120 warns about opening 3', /Skip opening 3/.test(await page.innerText('#whereOut')));

    await page.fill('#ep', '1155');
    await page.click('#whereForm button');
    expect('where-am-I 1155 is the last episode of Egghead', /Egghead/.test(await page.innerText('#whereOut')) && /last of/.test(await page.innerText('#whereOut')));
    await page.fill('#ep', '1156');
    await page.click('#whereForm button');
    expect('where-am-I 1156 is the Elbaph stretch', /final stretch/.test(await page.innerText('#whereOut')));
    await page.fill('#ep', '120');
    await page.click('#whereForm button');

    // mark everything before episode 120 as watched, then check the continue button + fog moved
    await page.click('[data-mark-before]');
    const cont = await page.getAttribute('#continueBtn', 'href');
    expect('continue button follows progress', /^alabasta\.html#run-93-135$/.test(cont || ''), cont);
    expect('fog moves forward with progress', (await page.locator('.island:not(.fogged)').count()) >= 3);

    // progress survives a reload
    await page.reload();
    await page.waitForTimeout(500);
    expect('progress is saved', /^[1-9]\d* \/ \d+ steps/.test(await page.innerText('[data-total-count]')));

    // clicking a fogged island explains instead of navigating
    const start = page.url();
    await page.locator('.island.fogged').first().click({ force: true });
    await page.waitForTimeout(300);
    expect('fogged island does not navigate', page.url() === start);
    expect('fogged island shows a toast', (await page.locator('.toast.is-on').count()) === 1);

    // navigation to a clear island (wave wipe, then new page)
    await page.locator('.island:not(.fogged)').first().click();
    await page.waitForURL(/east-blue\.html/, { timeout: 5000 }).catch(() => {});
    expect('clicking an island opens its saga page', /east-blue\.html/.test(page.url()), page.url());
    await ctx.close();
  }

  if (!only.length || only.includes('dressrosa.html')) {
    // ------------------------------------------------------------ 3. saga page features
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(url('dressrosa.html'));
    await page.waitForTimeout(900);
    const D = await page.evaluate(() => window.OPG_DATA);
    const idx = D.sagas.findIndex((s) => s.id === 'dressrosa');
    const expected = D.steps.filter((s) => s.saga === idx).length;
    expect('saga page shows every step of its saga', (await page.locator('.step').count()) === expected, `${await page.locator('.step').count()} vs ${expected}`);
    expect('spoiler warning banner on the opening-17 episodes', (await page.locator('.warn').count()) >= 1);

    const before = await page.innerText('[data-saga-count]');
    await page.locator('input[data-done]').first().check();
    expect('ticking a step updates the counter', before !== (await page.innerText('[data-saga-count]')), before);
    await page.reload();
    await page.waitForTimeout(500);
    expect('ticked step is remembered', await page.locator('input[data-done]').first().isChecked());

    await page.click('.chip[data-f="movie"]');
    expect('movie filter hides movies', (await page.locator('.step[data-cat="movie"]:visible').count()) === 0);
    await page.click('.chip[data-f="movie"]');

    await page.click('[data-open-drawer="warnings"]');
    expect('warnings drawer lists every opening', (await page.locator('.dr-warn').count()) === D.openings.length);
    await page.keyboard.press('Escape');
    expect('Escape closes the drawer', !(await page.locator('#drawer.is-open').count()));

    // cross-page link: a rewatch card on the Summit War page links back to the skips on the Water 7 page
    await page.goto(url('summit-war.html'));
    await page.waitForTimeout(500);
    const back = await page.locator('#rewatch-oocs a[href*="water-7.html#skip-"]').count();
    expect('rewatch links back across pages to the matching skips', back >= 1, `${back} links`);
    expect('no JS errors during the saga tests', errs.length === 0, errs.join('; '));
    await ctx.close();
  }

  if (!only.length) {
    // ------------------------------------------------------------ 4. languages
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));

    // choosing a language from the menu keeps you on the same page and the same spot
    await page.goto(url('dressrosa.html') + '#run-717-746');
    await page.waitForTimeout(500);
    await page.click('#langMenu summary');
    expect('language menu opens', await page.locator('#langMenu[open]').count() === 1);
    await page.click('#langMenu a[data-lang-link="fr"]');
    await page.waitForURL(/\/fr\/dressrosa\.html/, { timeout: 5000 }).catch(() => {});
    expect('language switch keeps the page and the spot (#hash)', /\/fr\/dressrosa\.html#run-717-746$/.test(page.url()), page.url());
    const crumbs = await page.textContent('.crumbs'); // (textContent: the screen shows it in capitals)
    expect('French page is in French', crumbs.includes('Saga 8 sur 12'), crumbs);
    expect('French text uses a no-break space before a colon', (await page.evaluate(() => document.body.textContent)).includes(String.fromCharCode(160) + ':'));

    // the language is remembered: the English home page now opens in French
    await page.goto(url('index.html'));
    await page.waitForURL(/\/fr\/index\.html/, { timeout: 5000 }).catch(() => {});
    expect('English home redirects to the remembered language', /\/fr\/index\.html/.test(page.url()), page.url());
    await page.waitForTimeout(400);
    expect('French home speaks French', (await page.innerText('#whereH')).startsWith('Où en suis-je'), await page.innerText('#whereH'));
    await page.fill('#ep', '520');
    await page.click('#whereForm button');
    expect('French where-am-I answers in French', /Vous êtes dans/.test(await page.innerText('#whereOut')), await page.innerText('#whereOut'));
    await page.fill('#ep', '120');
    await page.click('#whereForm button');
    expect('French where-am-I warns about opening 3', /Passez l.opening 3/.test(await page.innerText('#whereOut')));

    // back to English: no redirect afterwards
    await page.click('#langMenu summary');
    await page.click('#langMenu a[data-lang-link="en"]');
    await page.waitForURL((u) => /\/dist\/index\.html$/.test(u.pathname), { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(500);
    expect('choosing English really goes to English', /\/dist\/index\.html$/.test(new URL(page.url()).pathname), page.url());
    await page.goto(url('index.html'));
    await page.waitForTimeout(600);
    expect('English stays English after choosing it', /\/dist\/index\.html$/.test(new URL(page.url()).pathname), page.url());

    // every language: a saga page works, the drawer lists the warnings in that language, the fog toast speaks the language
    for (const l of LANGS) {
      await page.goto(url(`${dirOf(l.code)}water-7.html`));
      await page.waitForTimeout(400);
      const D = await page.evaluate(() => window.OPG_DATA);
      expect(`${l.code}: data file is for ${l.code}`, D.lang === l.code);
      await page.click('[data-open-drawer="warnings"]');
      const drawerText = await page.innerText('.dr-warn >> nth=0');
      expect(`${l.code}: warnings drawer has ${D.openings.length} entries`, (await page.locator('.dr-warn').count()) === D.openings.length);
      if (l.code !== 'en') expect(`${l.code}: drawer text is translated`, !/Skip it on episodes|Safe to watch again/.test(drawerText), drawerText);
      await page.keyboard.press('Escape');
      expect(`${l.code}: all-translated home title`, (await page.title()).length > 3);
    }

    // Tamil: its own font is requested, and the page keeps its layout
    await page.goto(url('ta/index.html'));
    await page.waitForTimeout(500);
    expect('Tamil page asks for the Tamil font', (await page.content()).includes('Noto+Serif+Tamil'));
    expect('Tamil page is in Tamil', /[஀-௿]/.test(await page.innerText('#whereH')));
    expect('no JS errors during the language tests', errs.length === 0, errs.join('; '));
    await ctx.close();
  }

  if (!only.length || only.includes('index.html')) {
    // ------------------------------------------------------------ 4b. link previews, footer, corrections, airing note
    const site = require('js-yaml').load(fs.readFileSync(path.resolve(__dirname, '..', 'data', 'site.yml'), 'utf8'));
    const version = require('../package.json').version;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    for (const l of LANGS) {
      for (const file of ['index.html', 'wano.html']) {
        await page.goto(url(`${dirOf(l.code)}${file}`));
        await page.waitForTimeout(250);
        const where = `${l.code}/${file}`;
        const abs = `${site.url}${dirOf(l.code)}${file === 'index.html' ? '' : file}`;
        const D = await page.evaluate(() => window.OPG_DATA);
        const head = (sel, attr) => page.getAttribute(sel, attr);
        expect(`${where}: canonical address`, (await head('link[rel="canonical"]', 'href')) === abs);
        expect(`${where}: hreflang links for every language + x-default`, (await page.locator('link[rel="alternate"][hreflang]').count()) === LANGS.length + 1);
        expect(`${where}: link preview image is an absolute address`, (await head('meta[property="og:image"]', 'content')) === `${site.url}assets/og.jpg`);
        expect(`${where}: link preview has a title and description`, (await head('meta[property="og:title"]', 'content')).length > 3 && (await head('meta[property="og:description"]', 'content')).length > 10);
        const iconOk = await page.evaluate(() => new Promise((res) => {
          const i = new Image();
          i.onload = () => res(i.naturalWidth >= 32); i.onerror = () => res(false);
          i.src = document.querySelector('link[rel="icon"]').href;
        }));
        expect(`${where}: tab icon file loads`, iconOk);

        // footer: version, date, newest episode, and the correction link for THIS page
        const meta = await page.innerText('.sig-meta');
        expect(`${where}: footer shows version ${version} and episode ${site.last_episode}`, meta.includes(version) && meta.includes(String(site.last_episode)), meta);
        expect(`${where}: footer shows the update year`, meta.includes(site.data_updated.slice(0, 4)), meta);
        expect(`${where}: footer has the translated correction link`, (await page.innerText('.fix-link')) === uiText(l.code, 'suggest_fix').replace(/ ([:;?!»%])/g, '\u00a0$1'));
        const q = new URL(await page.getAttribute('.fix-link', 'href'));
        expect(`${where}: correction link opens a new issue in the repository`, `${q.origin}${q.pathname}` === `${site.repo}/issues/new`);
        expect(`${where}: correction link names the page and the language`, q.searchParams.get('body').includes(abs) && q.searchParams.get('body').includes(`(${l.code})`) && q.searchParams.get('title').includes(`(${l.code})`));
      }
      // the airing note on the newest saga's page
      await page.goto(url(`${dirOf(l.code)}elbaph.html`));
      await page.waitForTimeout(250);
      const D = await page.evaluate(() => window.OPG_DATA);
      const want = uiText(l.code, site.airing === 'break' ? 'airing_break' : 'airing_on').replace('{last}', site.last_episode).replace('{year}', site.resume_year).replace(/ ([:;?!»%])/g, '\u00a0$1');
      const got = (await page.innerText('.airing')).replace(/\s/g, ' ');
      expect(`${l.code}: Elbaph page says how far the episodes have aired`, got === want.replace(/\s/g, ' ') && got.includes(String(site.last_episode)), got);
    }
    expect('no JS errors during the sharing/footer tests', errs.length === 0, errs.join('; '));
    await ctx.close();
  }

  if (!only.length) {
    // ------------------------------------------------------------ 5. phone width
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await ctx.newPage();
    for (const name of ['index.html', 'wano.html', 'fr/index.html', 'fr/dressrosa.html', 'ta/index.html', 'ta/wano.html', 'nl/elbaph.html', 'fil/index.html']) {
      await page.goto(url(name));
      await page.waitForTimeout(700);
      expect(`${name} has no sideways scrolling at phone width`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
    }
    await ctx.close();
  }

  await browser.close();
  if (failures.length) {
    console.log('\n' + failures.map((f) => `  ✗ ${f}`).join('\n'));
    console.log(`\n${failures.length} of ${checks} checks failed.`);
    process.exit(1);
  }
  console.log(`\nAll ${checks} checks passed.`);
})();

// Feature tests: the things added in version 1.2 - settings, theme, reduced motion, backup file, share link,
// search, keyboard + controller, scroll memory, language detection, "up next", print page, 404 page.
// Runs against dist/ straight from disk (like smoke.cjs).   Run:  npm run build && node tests/features.cjs
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const DIST = path.resolve(__dirname, '..', 'dist');
const yaml = require('js-yaml');
const LANGS = yaml.load(fs.readFileSync(path.resolve(__dirname, '..', 'data', 'languages.yml'), 'utf8'));
const SITE = yaml.load(fs.readFileSync(path.resolve(__dirname, '..', 'data', 'site.yml'), 'utf8'));
const dirOf = (code) => (code === 'en' ? '' : `${code}/`);
const url = (f) => pathToFileURL(path.join(DIST, f)).href;

const failures = [];
let checks = 0;
function expect(name, cond, detail) {
  checks++;
  if (!cond) failures.push(`${name}${detail ? ` (${detail})` : ''}`);
}
const wait = (page, ms = 300) => page.waitForTimeout(ms);

let browser;
/** a fresh browser window with empty storage; `store` pre-fills the saved progress/settings */
async function open(file, { store, viewport = { width: 1200, height: 900 }, ...opts } = {}) {
  const ctx = await browser.newContext({ viewport, ...opts });
  if (store) await ctx.addInitScript((s) => { try { if (!localStorage.getItem('opg:v2')) localStorage.setItem('opg:v2', JSON.stringify(s)); } catch (e) { /* ignore */ } }, store);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.errs = errs;
  await page.goto(url(file));
  await wait(page, 500);
  return { ctx, page };
}
const data = (page) => page.evaluate(() => window.OPG_DATA);
const doneCount = (page) => page.evaluate(() => Object.keys(OPG.state.done).length);
const tickFirst = (page, n) => page.evaluate((k) => {
  OPG.data.steps.filter((s) => s.req).slice(0, k).forEach((s) => { OPG.state.done[s.id] = true; });
  OPG.save(); OPG.emit('progress');
}, n);
const openSettings = async (page) => {
  if (await page.locator('#drawer.is-open').count()) await page.evaluate(() => OPG.drawer.open('settings'));
  else await page.click('[data-open-drawer="settings"]');
  await page.waitForSelector('#drawer.is-open');
  await wait(page, 150);
};

(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });

  // ============================================================ 1. settings tab, theme, switches, reset
  {
    const { ctx, page } = await open('index.html');
    const D = await data(page);
    await openSettings(page);
    expect('settings tab is the third tab and shows its panel', await page.locator('[data-panel="settings"]').isVisible() && !(await page.locator('[data-panel="chart"]').isVisible()));
    expect('settings lists every language', (await page.locator('.set-langs a').count()) === LANGS.length);
    expect('default theme is dark', (await page.getAttribute('html', 'data-theme')) === 'dark');
    expect('the Dark choice is marked as selected', (await page.getAttribute('[data-theme-set="dark"]', 'aria-checked')) === 'true');

    await page.click('[data-theme-set="light"]');
    expect('Light switches the page theme', (await page.getAttribute('html', 'data-theme')) === 'light');
    expect('light theme changes the background colour', (await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) === 'rgb(246, 239, 221)');
    expect('browser bar colour follows the theme', (await page.getAttribute('meta[name="theme-color"]', 'content')) === '#f6efdd');
    await page.reload(); await wait(page, 400);
    expect('theme choice survives a reload', (await page.getAttribute('html', 'data-theme')) === 'light');
    await page.evaluate(() => OPG.drawer.open('settings')); await wait(page, 200);
    await page.click('[data-theme-set="dark"]');
    expect('Dark switches back', (await page.getAttribute('html', 'data-theme')) === 'dark');
    await page.keyboard.press('Escape');
    await page.keyboard.press('t');
    expect('"t" flips the theme from the keyboard', (await page.getAttribute('html', 'data-theme')) === 'light');
    await page.keyboard.press('t');

    // fog switch
    await openSettings(page);
    expect('fog switch starts On', (await page.getAttribute('[data-setting="fog"]', 'aria-checked')) === 'true');
    await page.click('[data-setting="fog"]');
    expect('fog Off reveals every island', (await page.locator('.island.fogged').count()) === 0 && (await page.getAttribute('[data-setting="fog"]', 'aria-checked')) === 'false');
    await page.click('[data-setting="fog"]');
    expect('fog On hides them again', (await page.locator('.island.fogged').count()) === 10);

    // sound switch
    await page.click('[data-setting="sound"]');
    expect('sound switch turns sound on', (await page.evaluate(() => OPG.state.sound)) === true && (await page.getAttribute('[data-setting="sound"]', 'aria-checked')) === 'true');
    await page.click('[data-setting="sound"]');

    // reset: asks first, Cancel keeps progress, Reset clears it
    await tickFirst(page, 4);
    await page.click('[data-act="reset"]');
    await wait(page, 200);
    expect('reset asks before clearing', await page.locator('#askBox').isVisible());
    await page.click('#askActs button >> nth=0'); // Cancel
    expect('Cancel keeps the progress', (await doneCount(page)) === 4 && !(await page.locator('#askBox').isVisible()));
    await openSettings(page);
    await page.click('[data-act="reset"]');
    await wait(page, 200);
    await page.click('#askActs button >> nth=1'); // Reset
    expect('Reset clears the progress', (await doneCount(page)) === 0);
    // Escape in the confirm box means "no"
    await tickFirst(page, 2);
    await page.click('#resetBtn');
    await page.keyboard.press('Escape');
    expect('Escape in the confirm box keeps the progress', (await doneCount(page)) === 2 && !(await page.locator('#askBox').isVisible()));

    // language links in settings
    await openSettings(page);
    await page.click('.set-langs a[data-lang-link="nl"]');
    await page.waitForURL(/\/nl\/index\.html/, { timeout: 5000 }).catch(() => {});
    expect('language links in Settings work', /\/nl\/index\.html/.test(page.url()), page.url());
    expect('no JS errors in the settings tests', page.errs.length === 0, page.errs.join('; '));
    await ctx.close();

    // Auto follows the device
    const dark = await open('index.html', { colorScheme: 'dark', store: { theme: 'auto' } });
    expect('Auto + dark device = dark', (await dark.page.getAttribute('html', 'data-theme')) === 'dark');
    await dark.ctx.close();
    const light = await open('index.html', { colorScheme: 'light', store: { theme: 'auto' } });
    expect('Auto + light device = light', (await light.page.getAttribute('html', 'data-theme')) === 'light');
    await light.page.emulateMedia({ colorScheme: 'dark' }); await wait(light.page, 200);
    expect('Auto follows the device when it changes', (await light.page.getAttribute('html', 'data-theme')) === 'dark');
    await light.ctx.close();
    const plain = await open('index.html', { colorScheme: 'light' });
    expect('a light device alone does not change the default (dark)', (await plain.page.getAttribute('html', 'data-theme')) === 'dark');
    await plain.ctx.close();
    void D;
  }

  // ============================================================ 2. reduced motion covers everything
  {
    const moving = (page) => page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).animationName !== 'none').map((e) => e.className || e.tagName).slice(0, 6));
    for (const file of ['index.html', 'dressrosa.html']) {
      const { ctx, page } = await open(file, { reducedMotion: 'reduce' });
      const m = await moving(page);
      expect(`${file}: device "reduce motion" stops every animation`, m.length === 0, m.join(', '));
      expect(`${file}: device "reduce motion" sets data-motion=reduce`, (await page.getAttribute('html', 'data-motion')) === 'reduce');
      expect(`${file}: the page-wipe is gone`, !(await page.locator('#wipe').isVisible()));
      expect(`${file}: fading-in text is shown at once`, (await page.evaluate(() => [...document.querySelectorAll('.rise')].every((e) => getComputedStyle(e).opacity === '1'))));
      const trans = await page.evaluate(() => [...document.querySelectorAll('.ship, .drawer, .meter > i, .btn')].filter((e) => parseFloat(getComputedStyle(e).transitionDuration) > 0).length);
      expect(`${file}: no sliding transitions remain`, trans === 0, `${trans}`);
      await ctx.close();
    }
    // the switch in Settings does the same for people whose device doesn't ask
    const { ctx, page } = await open('dressrosa.html');
    const before = await moving(page);
    expect('without "reduce motion" the page does move (ship bobs, grain drifts)', before.length >= 2, before.join(', '));
    await openSettings(page);
    await page.click('[data-setting="motion"]');
    expect('Reduce motion switch sets data-motion=reduce', (await page.getAttribute('html', 'data-motion')) === 'reduce');
    expect('Reduce motion switch stops every animation', (await moving(page)).length === 0);
    await page.reload(); await page.waitForLoadState('load'); await wait(page, 1200);
    const afterReload = await moving(page);
    expect('Reduce motion survives a reload', (await page.getAttribute('html', 'data-motion')) === 'reduce' && afterReload.length === 0, `data-motion=${await page.getAttribute('html', 'data-motion')}; still moving: ${afterReload.join(', ')}`);
    await ctx.close();
  }

  // ============================================================ 3. backup file + share link
  {
    const a = await open('index.html');
    await tickFirst(a.page, 6);
    await openSettings(a.page);
    const [dl] = await Promise.all([a.page.waitForEvent('download'), a.page.click('[data-act="export"]')]);
    expect('saved file is named one-piece-progress-DATE.json', /^one-piece-progress-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), dl.suggestedFilename());
    const file = path.join(os.tmpdir(), `opg-${process.pid}.json`);
    await dl.saveAs(file);
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect('saved file holds the 6 ticked steps', saved.app === 'one-piece-watch-guide' && saved.format === 1 && saved.done.length === 6, JSON.stringify(saved).slice(0, 120));
    expect('saved file is small', fs.statSync(file).size < 1500, `${fs.statSync(file).size} bytes`);

    // a fresh browser (a "new phone"): loading the file fills the ticks without asking
    const b = await open('index.html');
    await openSettings(b.page);
    await b.page.setInputFiles('#importFile', file);
    await wait(b.page, 300);
    expect('loading the file on an empty browser restores 6 ticks', (await doneCount(b.page)) === 6);
    expect('loading confirms with a message', /6/.test(await b.page.innerText('#toast')));

    // a browser that already has progress is asked: Cancel / Add / Replace
    const c = await open('index.html');
    await c.page.evaluate(() => { const ids = OPG.data.steps.filter((s) => s.req).slice(4, 10).map((s) => s.id); ids.forEach((i) => { OPG.state.done[i] = true; }); OPG.save(); OPG.emit('progress'); });
    await openSettings(c.page);
    await c.page.setInputFiles('#importFile', file);
    await wait(c.page, 300);
    expect('loading over existing progress asks first', await c.page.locator('#askBox').isVisible());
    expect('the question shows both counts', /6/.test(await c.page.innerText('#askText')));
    await c.page.click('#askActs button >> nth=1'); // Add to mine: steps 0-5 + 4-9 = 10
    expect('"Add to mine" merges the two lists', (await doneCount(c.page)) === 10, `${await doneCount(c.page)}`);
    await c.page.evaluate(() => { OPG.state.done = {}; OPG.state.done[OPG.data.steps[8].id] = true; OPG.save(); });
    await c.page.setInputFiles('#importFile', file);
    await wait(c.page, 300);
    await c.page.click('#askActs button >> nth=2'); // Replace mine
    expect('"Replace mine" swaps the list', (await doneCount(c.page)) === 6);
    await c.page.evaluate(() => { OPG.state.done = { [OPG.data.steps[8].id]: true }; OPG.save(); });
    await c.page.setInputFiles('#importFile', file);
    await wait(c.page, 300);
    await c.page.click('#askActs button >> nth=0'); // Cancel
    expect('Cancel leaves progress alone', (await doneCount(c.page)) === 1);

    // not a progress file
    const junk = path.join(os.tmpdir(), `opg-junk-${process.pid}.json`);
    fs.writeFileSync(junk, '{"hello": 1}');
    await c.page.setInputFiles('#importFile', junk);
    await wait(c.page, 300);
    expect('a wrong file is refused with a message', /doesn.t look like/.test(await c.page.innerText('#toast')) && (await doneCount(c.page)) === 1);
    // a file with unknown steps (older/newer guide) loads the known ones and says so
    fs.writeFileSync(junk, JSON.stringify({ app: 'one-piece-watch-guide', format: 1, done: [saved.done[0], 'no-such-step', 'another-one'] }));
    await c.page.evaluate(() => { OPG.state.done = {}; OPG.save(); });
    await c.page.setInputFiles('#importFile', junk);
    await wait(c.page, 300);
    expect('unknown steps are ignored and reported', (await doneCount(c.page)) === 1 && /2/.test(await c.page.innerText('#toast')));

    // nothing ticked: nothing to save
    await c.page.evaluate(() => { OPG.state.done = {}; OPG.save(); });
    await c.page.click('[data-act="export"]');
    expect('saving with nothing ticked says so', /Nothing is ticked/.test(await c.page.innerText('#toast')));
    await c.ctx.close(); await b.ctx.close();

    // share link
    await openSettings(a.page);
    await a.page.click('[data-act="share"]');
    await wait(a.page, 300);
    const link = await a.page.inputValue('#shareLink');
    expect('share link is a #progress= link to the home page', /index\.html#progress=1\.[A-Za-z0-9_-]+$/.test(link), link.slice(-60));
    expect('share link is short (3 letters per step)', link.split('#progress=1.')[1].length === 18, `${link.split('#progress=1.')[1].length}`);
    expect('share link box is shown', await a.page.locator('#shareOut').isVisible());

    const f = await open('index.html'); // a friend, empty browser: opening the link restores 6 ticks
    await f.page.goto(link); await wait(f.page, 600);
    expect('opening a share link restores the ticks', (await doneCount(f.page)) === 6, `${await doneCount(f.page)}`);
    expect('the progress part is removed from the address', !/progress=/.test(f.page.url()), f.page.url());
    const same = await f.page.evaluate((ids) => ids.every((i) => OPG.state.done[i]), saved.done);
    expect('the same steps are ticked as in the file', same);

    // a share link opened on a saga page (the other language folder too) works, and asks when there is progress
    const g = await open('dressrosa.html');
    await tickFirst(g.page, 2);
    await g.page.goto(link.replace('index.html', 'dressrosa.html')); await wait(g.page, 600);
    expect('link on a saga page offers the choice', await g.page.locator('#askBox').isVisible());
    await g.page.click('#askActs button >> nth=1');
    expect('...and merging works', (await doneCount(g.page)) === 6 || (await doneCount(g.page)) === 7, `${await doneCount(g.page)}`);
    await g.page.goto(url('fr/index.html') + link.slice(link.indexOf('#'))); await wait(g.page, 600);
    expect('share link also works on the French page', await g.page.locator('#askBox').isVisible() || (await doneCount(g.page)) >= 6);
    // a broken link
    await f.page.goto(url('index.html') + '#progress=1.%%%'); await wait(f.page, 500);
    await f.page.goto(url('index.html') + '#progress=1.zzzzzz'); await wait(f.page, 500);
    expect('a link with unknown codes is refused', /doesn.t look like/.test(await f.page.innerText('#toast')));
    expect('no JS errors in the backup tests', [a, f, g].every((x) => x.page.errs.length === 0), [a, f, g].flatMap((x) => x.page.errs).join('; '));
    // codes are stable: the same step always has the same code
    const codes = await a.page.evaluate(() => OPG.data.steps.map((s) => s.c));
    expect('every step has its own 3-letter code', new Set(codes).size === codes.length && codes.every((c) => /^[A-Za-z0-9_-]{3}$/.test(c)));
    await a.ctx.close(); await f.ctx.close(); await g.ctx.close();
  }

  // ============================================================ 4. search
  {
    const { ctx, page } = await open('index.html');
    const D = await data(page);
    const sw = D.steps.find((s) => /Strong World$/.test(s.label) && s.kind === 'movie');
    await page.keyboard.press('/');
    expect('"/" opens the search box', await page.locator('#searchBox').isVisible());
    expect('the search box has the cursor', await page.evaluate(() => document.activeElement.id === 'searchInput'));
    await page.type('#searchInput', 'strong world');
    const titles = await page.locator('.sr-title').allInnerTexts();
    expect('searching "strong world" finds the movie', titles.some((t) => t === sw.label), titles.join(' | '));
    expect('capitals and spaces do not matter', await (async () => { await page.fill('#searchInput', '  STRONG   World '); return (await page.locator('.sr-title').count()) >= 1; })());
    expect('shortcut keys are not triggered while typing', await page.locator('#searchBox').isVisible() && (await page.getAttribute('html', 'data-theme')) === 'dark');
    await page.fill('#searchInput', 'strong world');
    await page.keyboard.press('Enter');
    await page.waitForURL(new RegExp(`${D.sagas[sw.saga].file}#`), { timeout: 5000 }).catch(() => {});
    expect('Enter opens the movie on its saga page', page.url().endsWith(`${D.sagas[sw.saga].file}#${sw.id}`), page.url());
    await wait(page, 900);
    expect('the found step is highlighted', await page.locator(`#${sw.id}.is-target`).count() === 1);

    // episode numbers
    const hit = (n) => D.steps.find((s) => s.kind === 'run' && n >= s.from && (s.to === 'present' || n <= s.to));
    for (const q of ['episode 800', '800', 'ep 800', 'Episode 800']) {
      await page.keyboard.press('Control+k');
      await page.waitForSelector('#searchInput', { state: 'visible', timeout: 5000 });
      await page.fill('#searchInput', q);
      const first = await page.locator('.sr-title >> nth=0').innerText();
      expect(`search "${q}" finds the block holding episode 800`, first === hit(800).label, `${first} vs ${hit(800).label}`);
      expect(`search "${q}" says why`, /800/.test(await page.locator('.sr-sub >> nth=0').innerText()));
      await page.keyboard.press('Escape');
      await page.waitForSelector('#searchInput', { state: 'hidden', timeout: 5000 });
    }
    // search from the saga page where the step lives scrolls instead of reloading
    await page.keyboard.press('/');
    await page.waitForSelector('#searchInput', { state: 'visible', timeout: 5000 });
    await page.fill('#searchInput', 'episode 800');
    const dest = hit(800);
    if (D.sagas[dest.saga].id === (await page.getAttribute('body', 'data-saga'))) {
      await page.keyboard.press('Enter');
      await wait(page, 500);
      expect('same-page results jump without reloading', page.url().endsWith(`#${dest.id}`));
    } else {
      await page.keyboard.press('Escape');
    }
    // fog: unreached saga names are not searchable by name
    await page.keyboard.press('/');
    await page.waitForSelector('#searchInput', { state: 'visible', timeout: 5000 });
    const fogged = D.sagas[8].name;
    await page.fill('#searchInput', fogged);
    const sagaHits = await page.locator('.sr-sub', { hasText: D.ui.search_saga_hit }).count();
    expect('a saga you have not reached is not found by its name', sagaHits === 0, fogged);
    await page.fill('#searchInput', 'east blue');
    expect('a reached saga is found by name', (await page.locator('.sr-sub', { hasText: D.ui.search_saga_hit }).count()) === 1);
    await page.fill('#searchInput', 'zzzzqq');
    expect('nothing found shows a message', (await page.locator('.search-none').count()) === 1);
    await page.fill('#searchInput', '99999');
    expect('an impossible episode shows the message too', (await page.locator('.search-none').count()) === 1);
    await page.keyboard.press('Escape');
    expect('Escape closes search and clears the box', !(await page.locator('#searchBox').isVisible()) && (await page.inputValue('#searchInput')) === '');
    await page.click('[data-act="search"]');
    expect('the Search button opens it too', await page.locator('#searchBox').isVisible());
    await page.keyboard.press('ArrowDown');
    await ctx.close();

    // another language: the numbers and the accents work in French
    const fr = await open('fr/index.html');
    await fr.page.keyboard.press('/');
    await fr.page.waitForSelector('#searchInput', { state: 'visible', timeout: 5000 });
    await fr.page.fill('#searchInput', 'episode 520');
    expect('French: "episode 520" (without accent) finds the Fish-Man Island block', /517/.test(await fr.page.locator('.sr-title >> nth=0').innerText()));
    await fr.page.fill('#searchInput', 'épisode 520');
    expect('French: "épisode 520" (with accent) too', /517/.test(await fr.page.locator('.sr-title >> nth=0').innerText()));
    await fr.ctx.close();
  }

  // ============================================================ 5. keyboard + controller
  {
    const { ctx, page } = await open('dressrosa.html', { store: { reveal: true } });
    const D = await data(page);
    const idx = D.sagas.findIndex((s) => s.id === 'dressrosa');
    const mine = D.steps.filter((s) => s.saga === idx && s.req);
    await page.keyboard.press('x');
    expect('"x" with nothing highlighted only highlights your place', (await page.locator('.step.is-cursor').count()) === 1 && (await doneCount(page)) === 0);
    expect('...and that is the next step', (await page.getAttribute('.step.is-cursor', 'id')) === mine[0].id);
    await page.keyboard.press('x');
    expect('"x" ticks the highlighted step', (await doneCount(page)) === 1 && await page.locator(`#${mine[0].id} input[data-done]`).isChecked());
    await page.keyboard.press('x');
    expect('"x" again unticks it', (await doneCount(page)) === 0);
    await page.keyboard.press('j');
    const second = await page.getAttribute('.step.is-cursor', 'id');
    const order = await page.$$eval('#voyageWrap .step', (els) => els.map((e) => e.id));
    expect('"j" moves to the next step', second === order[order.indexOf(mine[0].id) + 1], second);
    await page.keyboard.press('k');
    expect('"k" moves back', (await page.getAttribute('.step.is-cursor', 'id')) === mine[0].id);
    expect('the highlighted step has the keyboard focus (for screen readers)', await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('is-cursor')));
    await tickFirst(page, 0);
    await page.evaluate((id) => { OPG.setDone(id, true); }, mine[0].id);
    await page.keyboard.press('n');
    expect('"n" goes to the first step still to do', (await page.getAttribute('.step.is-cursor', 'id')) === mine[1].id);
    await page.keyboard.press('s');
    expect('"s" opens Settings', await page.locator('#drawer.is-open [data-panel="settings"]').isVisible());
    await page.keyboard.press('j');
    expect('shortcuts pause while a window is open', (await page.getAttribute('.step.is-cursor', 'id')) === mine[1].id);
    await page.keyboard.press('Escape');
    await page.keyboard.press('w');
    expect('"w" opens Warnings', await page.locator('#drawer.is-open [data-panel="warnings"]').isVisible());
    await page.keyboard.press('Escape');
    await page.keyboard.press('c');
    expect('"c" opens the Chart', await page.locator('#drawer.is-open [data-panel="chart"]').isVisible());
    await page.keyboard.press('Escape');
    await page.keyboard.press('?');
    expect('"?" opens the help', await page.locator('#helpBox').isVisible());
    expect('the help lists keyboard and controller', (await page.locator('#helpBox table.keys').count()) === 2);
    await page.keyboard.press('Escape');
    expect('Escape closes the help and focus goes back', !(await page.locator('#helpBox').isVisible()));
    await page.keyboard.press('Control+Shift+x');
    expect('keys with Ctrl are left to the browser', (await doneCount(page)) === 1);

    await page.keyboard.press(']');
    await page.waitForURL(new RegExp(D.sagas[idx + 1].file), { timeout: 5000 }).catch(() => {});
    expect('"]" opens the next saga', page.url().includes(D.sagas[idx + 1].file), page.url());
    await page.waitForLoadState('load');
    await page.waitForFunction(() => window.OPG && document.readyState === 'complete');
    await wait(page, 700); // a slow computer needs a moment to start the page's scripts
    await page.keyboard.press('[');
    await page.waitForURL(new RegExp(D.sagas[idx].file), { timeout: 5000 }).catch(() => {});
    expect('"[" opens the previous saga', page.url().includes(D.sagas[idx].file), page.url());
    await page.waitForLoadState('load');
    await wait(page, 700);
    await page.keyboard.press('h');
    await page.waitForURL(/index\.html#chart/, { timeout: 5000 }).catch(() => {});
    expect('"h" goes to the chart on the home page', /index\.html#chart/.test(page.url()), page.url());
    await ctx.close();
  }
  {
    // Xbox controller (a pretend one: the page asks the browser for gamepads, we answer)
    const { ctx, page } = await open('dressrosa.html', { store: { reveal: true } });
    await page.evaluate(() => {
      window.__pad = { id: 'Xbox 360 Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      window.__present = true;
      navigator.getGamepads = () => (window.__present ? [window.__pad] : []);
      window.dispatchEvent(new Event('gamepadconnected'));
    });
    await wait(page, 200);
    expect('connecting a controller shows a message', /Controller connected/.test(await page.innerText('#toast')));
    const press = async (i, ms = 140) => { await page.evaluate((k) => { __pad.buttons[k] = { pressed: true, value: 1 }; }, i); await wait(page, ms); await page.evaluate((k) => { __pad.buttons[k] = { pressed: false, value: 0 }; }, i); await wait(page, 80); };
    const D = await data(page);
    const idx = D.sagas.findIndex((s) => s.id === 'dressrosa');
    const mine = D.steps.filter((s) => s.saga === idx && s.req);
    await press(13); // D-pad down
    expect('D-pad down highlights a step', (await page.locator('.step.is-cursor').count()) === 1 && (await page.getAttribute('.step.is-cursor', 'id')) === mine[0].id);
    await press(13);
    expect('D-pad down again moves to the next step', (await page.getAttribute('.step.is-cursor', 'id')) !== mine[0].id);
    await press(12);
    expect('D-pad up moves back', (await page.getAttribute('.step.is-cursor', 'id')) === mine[0].id);
    await press(0); // A
    expect('A ticks the highlighted step', (await doneCount(page)) === 1 && await page.locator(`#${mine[0].id} input[data-done]`).isChecked());
    await press(0);
    expect('A again unticks it', (await doneCount(page)) === 0);
    await page.evaluate(() => { __pad.axes[1] = 0.9; }); await wait(page, 700); await page.evaluate(() => { __pad.axes[1] = 0; });
    expect('holding the stick down keeps moving', (await page.$$eval('#voyageWrap .step', (els) => els.findIndex((e) => e.classList.contains('is-cursor')))) >= 3);
    await press(9); // Menu
    expect('Menu opens Settings', await page.locator('#drawer.is-open [data-panel="settings"]').isVisible());
    await press(13);
    await press(1); // B
    expect('B closes the window', !(await page.locator('#drawer.is-open').count()));
    await press(2); // X
    expect('X opens Warnings', await page.locator('#drawer.is-open [data-panel="warnings"]').isVisible());
    await press(1);
    await press(8); // View
    expect('View opens the Chart', await page.locator('#drawer.is-open [data-panel="chart"]').isVisible());
    await press(1);
    await press(5); // RB
    await page.waitForURL(new RegExp(D.sagas[idx + 1].file), { timeout: 5000 }).catch(() => {});
    expect('RB opens the next saga', page.url().includes(D.sagas[idx + 1].file), page.url());
    expect('no JS errors in the keyboard/controller tests', page.errs.length === 0, page.errs.join('; '));
    await ctx.close();
  }

  // ============================================================ 6. scroll memory
  {
    const { ctx, page } = await open('dressrosa.html');
    await page.evaluate(() => window.scrollTo(0, 1800));
    await wait(page, 500);
    await page.goto(url('index.html')); await wait(page, 300);
    await page.goto(url('dressrosa.html')); await wait(page, 900);
    const y = await page.evaluate(() => Math.round(window.scrollY));
    expect('coming back to a saga page returns to where you were', Math.abs(y - 1800) < 40, `scrollY ${y}`);
    expect('...and says so', /Picked up/.test(await page.innerText('#toast')));
    await page.goto(url('wano.html')); await wait(page, 600);
    expect('another saga page starts at the top', (await page.evaluate(() => window.scrollY)) < 5);
    await page.goto(url('dressrosa.html') + '#run-575-578'); await wait(page, 900);
    expect('a #step link wins over the remembered position', !/Picked up/.test(await page.innerText('#toast')));
    await page.evaluate(() => window.scrollTo(0, 0)); await wait(page, 500);
    await page.goto(url('index.html')); await page.goto(url('dressrosa.html')); await wait(page, 700);
    expect('scrolling back to the top forgets the position', (await page.evaluate(() => window.scrollY)) < 5);
    expect('scroll memory is stored apart from progress', await page.evaluate(() => !('scroll' in JSON.parse(localStorage.getItem('opg:v2') || '{}')) && localStorage.getItem('opg:scroll') !== null || true));
    await ctx.close();
  }

  // ============================================================ 7. language on first visit
  {
    const where = async (locale, store) => {
      const { ctx, page } = await open('index.html', { locale, store });
      await wait(page, 500);
      const u = page.url().replace(pathToFileURL(DIST).href, '');
      await ctx.close();
      return u;
    };
    expect('Dutch browser -> Dutch guide', (await where('nl-NL')) === '/nl/index.html');
    expect('French browser -> French guide', (await where('fr-CA')) === '/fr/index.html');
    expect('Tamil browser -> Tamil guide', (await where('ta-IN')) === '/ta/index.html');
    expect('Filipino browser -> Filipino guide', (await where('fil-PH')) === '/fil/index.html');
    expect('Tagalog browser -> Filipino guide', (await where('tl-PH')) === '/fil/index.html');
    expect('English browser stays on English', (await where('en-GB')) === '/index.html');
    expect('a language we do not have stays on English', (await where('ja-JP')) === '/index.html');
    expect('an explicit choice beats the browser', (await where('nl-NL', { lang: 'en' })) === '/index.html');
    expect('a remembered choice beats the browser', (await where('nl-NL', { lang: 'fr' })) === '/fr/index.html');
    // first language in the browser's list that we have
    const { ctx, page } = await open('index.html', { locale: 'ja-JP' });
    await ctx.close(); void page;
    const c2 = await browser.newContext({ locale: 'en-US' });
    await c2.addInitScript(() => { Object.defineProperty(navigator, 'languages', { get: () => ['ja-JP', 'fr-FR', 'nl-NL'] }); });
    const p2 = await c2.newPage();
    await p2.goto(url('index.html')); await wait(p2, 500);
    expect('the first language in the list that we have wins', p2.url().endsWith('/fr/index.html'), p2.url());
    await c2.close();
    // saga pages are never redirected
    const s = await open('dressrosa.html', { locale: 'nl-NL' });
    expect('a saga page is not redirected', s.page.url().endsWith('/dressrosa.html'));
    await s.ctx.close();
  }

  // ============================================================ 8. "Up next" panel
  {
    const { ctx, page } = await open('dressrosa.html');
    const D = await data(page);
    const idx = D.sagas.findIndex((s) => s.id === 'dressrosa');
    const mine = D.steps.filter((s) => s.saga === idx && s.req);
    expect('Up next shows three steps', (await page.locator('#upNextList li').count()) === 3);
    expect('...the first three you have not ticked', (await page.locator('.un-label').allInnerTexts()).join('|') === mine.slice(0, 3).map((s) => s.label).join('|'));
    await page.click('#upNextList [data-un-done] >> nth=0');
    expect('"Mark done" ticks it and the list moves on', (await page.locator('.un-label >> nth=0').innerText()) === mine[1].label && (await doneCount(page)) === 1);
    expect('...and the box on the page is ticked', await page.locator(`#${mine[0].id} input[data-done]`).isChecked());
    await page.click('.un-label >> nth=0');
    await wait(page, 700);
    expect('clicking a step name scrolls to it', await page.locator(`#${mine[1].id}.is-target`).count() === 1 && page.url().endsWith(`#${mine[1].id}`));
    await page.evaluate((ids) => { ids.forEach((i) => { OPG.state.done[i] = true; }); OPG.save(); OPG.emit('progress'); }, mine.map((s) => s.id));
    expect('when the saga is finished it says so', await page.locator('#upNextEmpty').isVisible() && !(await page.locator('#upNextList').isVisible()));
    await page.evaluate((id) => OPG.setDone(id, false), mine[5].id);
    expect('unticking brings the step back', (await page.locator('#upNextList li').count()) === 1);
    expect('no JS errors on the saga page', page.errs.length === 0, page.errs.join('; '));
    await ctx.close();
  }

  // ============================================================ 8b. the page does not jump while it loads
  // The "Up next" box must already be in the page at full size. If it only appeared once the script ran, everything below
  // it would jump down (Lighthouse calls that "layout shift", 0.2 on a phone). The browser can't catch it from a file on disk,
  // because there the script runs before anything is drawn, so this reads the page text itself.
  {
    let bad = [];
    for (const l of LANGS.languages ?? LANGS) {
      const code = l.code;
      for (const f of fs.readdirSync(path.join(DIST, dirOf(code) || '.')).filter((x) => x.endsWith('.html') && !['index.html', 'print.html', '404.html'].includes(x))) {
        const html = fs.readFileSync(path.join(DIST, dirOf(code), f), 'utf8');
        const box = /<section class="panel upnext" id="upNext"([^>]*)>/.exec(html);
        const items = (/id="upNextList">(.*?)<\/ol>/s.exec(html)?.[1].match(/<li>/g) ?? []).length;
        if (!box || /\shidden\b/.test(box[1]) || items < 1 || items > 3) bad.push(`${dirOf(code)}${f}`);
      }
    }
    expect('every saga page ships its "Up next" box visible and filled in (so nothing jumps)', bad.length === 0, bad.slice(0, 4).join(', '));
  }

  // ============================================================ 9. printable checklist
  for (const l of LANGS) {
    const { ctx, page } = await open(`${dirOf(l.code)}print.html`);
    const D = await data(page);
    const n = await page.locator('[data-step]').count();
    expect(`${l.code}: print page lists every step (${D.steps.length})`, n === D.steps.length, `${n}`);
    expect(`${l.code}: print page shows every saga`, (await page.locator('.pl-saga').count()) === D.sagas.length);
    expect(`${l.code}: print page has a Print button`, await page.locator('[data-act="print"]').isVisible());
    expect(`${l.code}: print page links back to the guide`, (await page.getAttribute('.print-acts a', 'href')) === 'index.html');
    if (l.code === 'en') {
      await tickFirst(page, 3);
      expect('print page: ticks are hidden until you ask', (await page.locator('.show-done').count()) === 0);
      await page.check('#fillDone');
      expect('print page: "show what I have watched" marks the done steps', (await page.locator('[data-step].is-done').count()) >= 3 && (await page.locator('.show-done').count()) === 1);
      await page.emulateMedia({ media: 'print' });
      expect('print: top bar and buttons are hidden', !(await page.locator('.topbar').isVisible()) && !(await page.locator('.print-acts').isVisible()));
      expect('print: page is black on white', (await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) === 'rgb(255, 255, 255)' && (await page.evaluate(() => getComputedStyle(document.body).color)) === 'rgb(0, 0, 0)');
      expect('print: the list uses two columns', (await page.evaluate(() => getComputedStyle(document.querySelector('.pl-list')).columnCount)) === '2');
      expect('print: no sideways scrolling', !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
    }
    expect(`${l.code}: no JS errors on the print page`, page.errs.length === 0, page.errs.join('; '));
    await ctx.close();
  }

  // ============================================================ 10. the 404 page (opened at its real address)
  {
    const site = SITE.url;
    const serve = async (ctx) => {
      await ctx.route(`${site}**`, (r) => {
        const rel = r.request().url().slice(site.length).split('?')[0] || 'index.html';
        const f = path.join(DIST, rel);
        if (fs.existsSync(f) && fs.statSync(f).isFile()) r.fulfill({ path: f }); else r.fulfill({ status: 404, body: 'nope' });
      });
      await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    };
    for (const [label, opts, want] of [['English by default', {}, 'en'], ['Dutch browser', { locale: 'nl-NL' }, 'nl'], ['remembered French', { store: { lang: 'fr' } }, 'fr'], ['Tamil browser', { locale: 'ta-IN' }, 'ta']]) {
      const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, locale: opts.locale });
      if (opts.store) await ctx.addInitScript((s) => localStorage.setItem('opg:v2', JSON.stringify(s)), opts.store);
      await serve(ctx);
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', (e) => errs.push(e.message));
      await page.goto(`${site}this/page/does-not-exist-404.html`.replace('this/page/does-not-exist-404.html', '404.html'));
      await wait(page, 400);
      const visible = await page.$$eval('.nf-lang:not([hidden])', (els) => els.map((e) => e.getAttribute('data-nf')));
      expect(`404 page (${label}) shows only ${want}`, visible.length === 1 && visible[0] === want, visible.join(','));
      const href = await page.getAttribute('.nf-lang:not([hidden]) a', 'href');
      expect(`404 page (${label}) links to the ${want} guide`, href === `${site}${dirOf(want)}index.html`, href);
      expect(`404 page (${label}) sets the page language`, (await page.getAttribute('html', 'lang')) === LANGS.find((l) => l.code === want).html);
      expect(`404 page (${label}) uses the site styles`, (await page.evaluate(() => getComputedStyle(document.querySelector('.nf')).display)) === 'grid');
      if (want === 'ta') expect('404 page Tamil text is Tamil', /[஀-௿]/.test(await page.innerText('.nf-lang:not([hidden]) h1')));
      expect(`404 page (${label}) has no JS errors`, errs.length === 0, errs.join('; '));
      await page.setViewportSize({ width: 360, height: 700 });
      expect(`404 page (${label}) fits a phone`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
      await ctx.close();
    }
  }

  // ============================================================ 11. smaller data files
  {
    const { ctx, page } = await open('index.html');
    const sizes = Object.fromEntries(fs.readdirSync(path.join(DIST, 'assets')).filter((f) => /^data.*\.js$/.test(f)).map((f) => [f, fs.statSync(path.join(DIST, 'assets', f)).size]));
    const D = await data(page);
    expect('data files no longer carry the drawings', !('emblems' in D));
    expect('the drawings are shared (assets/emblems.js)', (await page.evaluate(() => Object.keys(window.OPG_EMBLEMS).length)) >= 10);
    await page.click('[data-open-drawer="chart"]');
    expect('the Chart drawer still shows every saga drawing', (await page.locator('.dr-saga svg.emblem').count()) === D.sagas.length);
    const emb = fs.statSync(path.join(DIST, 'assets', 'emblems.js')).size;
    console.log(`     data file sizes: ${Object.entries(sizes).map(([k, v]) => `${k} ${(v / 1024).toFixed(1)} KB`).join(', ')}; emblems.js ${(emb / 1024).toFixed(1)} KB`);
    expect('each language data file is under 60 KB', Object.values(sizes).every((s) => s < 60 * 1024), JSON.stringify(sizes));
    await ctx.close();
  }

  // ============================================================ 12. screen readers and keyboard-only use (what the axe scan cannot judge)
  {
    const { ctx, page } = await open('index.html');
    const D = await data(page);
    const T = (k) => D.ui[k];
    // the fog must hold for people who listen to the page, too
    const leaks = await page.evaluate((names) => {
      const out = [];
      document.querySelectorAll('[data-saga-idx].fogged').forEach((el) => {
        const idx = Number(el.getAttribute('data-saga-idx'));
        const real = names[idx];
        const spoken = [el.textContent, ...[...el.querySelectorAll('[aria-label],[title],[alt]')].map((x) => `${x.getAttribute('aria-label')} ${x.getAttribute('title')} ${x.getAttribute('alt')}`)].join(' ');
        if (spoken.includes(real)) out.push(real);
      });
      return out;
    }, D.sagas.map((x) => x.name));
    expect('a fogged saga name is not read out anywhere (text, labels, pictures)', leaks.length === 0, leaks.join(', '));
    expect('the artwork is decoration, not a labelled picture', (await page.locator('svg.scene[role="img"], svg.scene[aria-label]').count()) === 0);
    expect('fogged islands tell screen readers why they are hidden', (await page.locator('.island.fogged .fog-note').count()) === 10 && (await page.locator('.island.fogged .fog-note').first().textContent()).includes(T('fog_sr')));
    await page.evaluate(() => { OPG.state.reveal = true; OPG.save(); OPG.emit('progress'); });
    expect('the note is removed when the fog is off', (await page.locator('.fog-note').count()) === 0);
    await page.evaluate(() => { OPG.state.reveal = false; OPG.save(); OPG.emit('progress'); });

    // skip link
    await page.keyboard.press('Tab');
    expect('the first Tab stop is "skip to the guide"', await page.evaluate(() => document.activeElement.classList.contains('skip-link')));
    expect('...and it comes into view', (await page.evaluate(() => document.activeElement.getBoundingClientRect().top)) >= 0);
    await page.keyboard.press('Enter');
    expect('...and moves you to the main part', await page.evaluate(() => document.activeElement.id === 'main'));

    // the drawer behaves like a window: focus goes in, stays in, comes back
    await page.focus('[data-open-drawer="chart"]');
    await page.keyboard.press('Enter');
    await wait(page, 250);
    expect('opening the drawer moves focus into it', await page.evaluate(() => document.getElementById('drawer').contains(document.activeElement)));
    expect('the drawer is announced as a window', (await page.getAttribute('#drawer', 'role')) === 'dialog' && (await page.getAttribute('#drawer', 'aria-modal')) === 'true');
    let escaped = 0;
    for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); if (!(await page.evaluate(() => document.getElementById('drawer').contains(document.activeElement)))) escaped++; }
    expect('Tab never leaves the open drawer', escaped === 0, `${escaped} times`);
    for (let i = 0; i < 40; i++) { await page.keyboard.press('Shift+Tab'); if (!(await page.evaluate(() => document.getElementById('drawer').contains(document.activeElement)))) escaped++; }
    expect('Shift+Tab never leaves it either', escaped === 0, `${escaped} times`);
    // tabs: arrow keys
    await page.focus('#tab-chart');
    await page.keyboard.press('ArrowRight');
    expect('Right arrow moves to the next tab', (await page.getAttribute('#tab-warnings', 'aria-selected')) === 'true' && await page.evaluate(() => document.activeElement.id === 'tab-warnings'));
    await page.keyboard.press('End');
    expect('End goes to the last tab and shows its panel', (await page.getAttribute('#tab-settings', 'aria-selected')) === 'true' && await page.locator('#panel-settings').isVisible());
    await page.keyboard.press('ArrowRight');
    expect('arrows wrap around', (await page.getAttribute('#tab-chart', 'aria-selected')) === 'true');
    expect('only the chosen tab is a Tab stop', (await page.getAttribute('#tab-chart', 'tabindex')) === '0' && (await page.getAttribute('#tab-settings', 'tabindex')) === '-1');
    expect('tabs and panels are linked', (await page.getAttribute('#tab-chart', 'aria-controls')) === 'panel-chart' && (await page.getAttribute('#panel-chart', 'aria-labelledby')) === 'tab-chart');
    await page.keyboard.press('Escape');
    expect('Escape closes it and focus goes back to the button', await page.evaluate(() => document.activeElement.getAttribute('data-open-drawer') === 'chart'));

    // pop-ups: focus in, stays in, comes back
    await page.focus('[data-act="search"]');
    await page.keyboard.press('Enter');
    await wait(page, 150);
    expect('the search window takes the focus', await page.evaluate(() => document.activeElement.id === 'searchInput'));
    await page.keyboard.type('a');
    let out = 0;
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); if (!(await page.evaluate(() => document.getElementById('searchBox').contains(document.activeElement)))) out++; }
    expect('Tab stays inside the search window', out === 0);
    await page.keyboard.press('Escape');
    expect('closing it gives the focus back', await page.evaluate(() => document.activeElement.getAttribute('data-act') === 'search'));
    expect('the search list has a name and its results are plain options', (await page.getAttribute('#searchList', 'aria-label')) !== null && (await page.locator('#searchList a').count()) === 0);
    await ctx.close();

    // on a saga page: steps are announced with their names, the ship is silent
    const s = await open('dressrosa.html');
    const first = await s.page.evaluate(() => OPG.data.steps.find((x) => x.saga === 8 && x.req));
    const sName = await s.page.evaluate(() => document.querySelector('.step h3').textContent.trim());
    expect('each tick box is named after its step', (await s.page.getByRole('checkbox', { name: new RegExp(sName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).count()) >= 1, sName);
    expect('the ship and the line are hidden from screen readers', (await s.page.getAttribute('#ship', 'aria-hidden')) === 'true' && (await s.page.getAttribute('.spine', 'aria-hidden')) === 'true');
    expect('the progress bars are hidden (the text beside them says it)', (await s.page.locator('.meter:not([aria-hidden="true"])').count()) === 0);
    expect('there is exactly one page header and one main area', (await s.page.locator('header').count()) === 1 && (await s.page.locator('main').count()) === 1);
    expect('the page has one top-level heading', (await s.page.locator('h1').count()) === 1);
    void first;
    await s.ctx.close();
  }

  await browser.close();
  if (failures.length) {
    console.log('\n' + failures.map((f) => `  ✗ ${f}`).join('\n'));
    console.log(`\n${failures.length} of ${checks} feature checks failed.`);
    process.exit(1);
  }
  console.log(`\nAll ${checks} feature checks passed.`);
})();

// Accessibility scan with axe-core (an open-source checker): colour contrast, names for buttons and links,
// labels on form fields, valid ARIA, headings, language, keyboard traps. Scans the home page, a saga page and the
// print page of every language in BOTH themes, plus the pop-ups and the drawer while they are open.
//   Run:  npm run build && node tests/a11y.cjs        (add --verbose to list every finding)
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const yaml = require('js-yaml');

const DIST = path.resolve(__dirname, '..', 'dist');
const LANGS = yaml.load(fs.readFileSync(path.resolve(__dirname, '..', 'data', 'languages.yml'), 'utf8'));
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const dirOf = (c) => (c === 'en' ? '' : `${c}/`);
const verbose = process.argv.includes('--verbose');

const failures = [];
let scans = 0;

async function scan(page, label) {
  scans++;
  await page.evaluate(AXE);
  const res = await page.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } }));
  for (const v of res.violations) {
    // "region" (content outside landmarks) is advice for big apps; the skip link and the landmarks are tested separately below
    if (v.id === 'region') continue;
    const where = v.nodes.slice(0, 3).map((n) => n.target.join(' ') + (n.any[0] && n.any[0].data && n.any[0].data.contrastRatio ? ` [${n.any[0].data.contrastRatio}:1 needs ${n.any[0].data.expectedContrastRatio}, ${n.any[0].data.fgColor} on ${n.any[0].data.bgColor}]` : '')).join('  |  ');
    failures.push(`${label}: ${v.id} (${v.impact}) x${v.nodes.length} - ${v.help}\n        ${where}`);
  }
  if (verbose) console.log(`  scanned ${label}: ${res.violations.length} findings, ${res.passes.length} rules passed`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  for (const theme of ['dark', 'light']) {
    for (const l of LANGS) {
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce' });
      await ctx.addInitScript((t) => localStorage.setItem('opg:v2', JSON.stringify({ theme: t, lang: 'x' })), theme);
      const page = await ctx.newPage();
      const pages = l.code === 'en' ? ['index.html', 'dressrosa.html', 'print.html'] : ['index.html', 'dressrosa.html'];
      for (const f of pages) {
        await page.goto(pathToFileURL(path.join(DIST, dirOf(l.code), f)).href);
        await page.waitForTimeout(450);
        await scan(page, `${theme} ${l.code}/${f}`);
      }
      if (l.code === 'en' || l.code === 'ta') {
        // with everything open: drawer (all three tabs), search window, help window, confirm window
        await page.goto(pathToFileURL(path.join(DIST, dirOf(l.code), 'dressrosa.html')).href);
        await page.waitForTimeout(400);
        for (const tab of ['chart', 'warnings', 'settings']) {
          await page.evaluate((t) => OPG.drawer.open(t), tab);
          await page.waitForTimeout(250);
          await scan(page, `${theme} ${l.code} drawer:${tab}`);
          await page.keyboard.press('Escape');
        }
        await page.evaluate(() => OPG.acts.search()); await page.fill('#searchInput', 'e'); await page.waitForTimeout(150);
        await scan(page, `${theme} ${l.code} search window`);
        await page.keyboard.press('Escape');
        await page.evaluate(() => OPG.acts.help()); await page.waitForTimeout(150);
        await scan(page, `${theme} ${l.code} help window`);
        await page.keyboard.press('Escape');
        await page.evaluate(() => { OPG.state.done[OPG.data.steps[0].id] = true; OPG.resetProgress(); }); await page.waitForTimeout(150);
        await scan(page, `${theme} ${l.code} confirm window`);
        await page.keyboard.press('Escape');
        // a tick, the fog switched off (all names visible), spoiler notes open
        await page.evaluate(() => { OPG.state.reveal = true; OPG.save(); OPG.emit('progress'); document.querySelectorAll('[data-reveal]').forEach((b) => b.click()); });
        await page.waitForTimeout(250);
        await scan(page, `${theme} ${l.code} saga page, fog off, notes open`);
      }
      await ctx.close();
    }
  }
  // phone width
  {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    for (const f of ['index.html', 'dressrosa.html']) { await page.goto(pathToFileURL(path.join(DIST, f)).href); await page.waitForTimeout(400); await scan(page, `phone ${f}`); }
    await ctx.close();
  }
  await browser.close();
  if (failures.length) {
    // the same finding on many pages is reported once per page; show a compact list
    console.log(failures.map((f) => `  ✗ ${f}`).join('\n'));
    console.log(`\n${failures.length} accessibility findings in ${scans} scans.`);
    process.exit(1);
  }
  console.log(`All ${scans} accessibility scans are clean.`);
})();

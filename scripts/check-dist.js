// =========================================================================
// check-dist.js - looks for broken links and missing files in dist/ (like your portfolio's
// check_assets.py). Run it after a build:   npm run check:dist
//
// It checks, for every page of every language in dist/:
//   - every local href / src points at a file that exists (case-sensitive, like GitHub Pages)
//   - every "page.html#id" link points at an id that really exists on that page
//   - every external link is https (cover stories open in a new tab with rel="noopener")
//   - the language menu links to the same page in every language
//   - <html lang> and the data file match the language of the folder
//   - the tab icons exist, and every page has its link-preview tags, canonical address, the absolute
//     hreflang links for all languages, and a "Suggest a correction" link for that page
// and the links hidden inside each language's assets/data*.js (the drawer's saga and warning links),
// the shared emblems.js, the printable checklist (every step once), the 404 page and the offline helper (sw.js).
// =========================================================================
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadSite } from './lib.js';
import { loadLanguages } from './i18n.js';

const dist = path.join(ROOT, 'dist');
if (!fs.existsSync(dist)) { console.error('✗ dist/ not found. Run npm run build first.'); process.exit(1); }

const { meta: langs } = loadLanguages();
const dirOf = (code) => (code === 'en' ? '' : `${code}/`);
const dataOf = (code) => (code === 'en' ? 'data.js' : `data.${code}.js`);

const problems = [];
let checked = 0;
const site = loadSite();
const absUrl = (code, file) => `${site.url}${dirOf(code)}${file === 'index.html' ? '' : file}`;
const decode = (h) => h.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// every page, keyed by its path inside dist/ ("nl/wano.html")
const text = {};
const ids = {};
for (const l of langs) {
  const folder = path.join(dist, dirOf(l.code));
  if (!fs.existsSync(folder)) { problems.push(`language folder dist/${dirOf(l.code)} is missing`); continue; }
  for (const f of fs.readdirSync(folder).filter((n) => n.endsWith('.html') && n !== '404.html').sort()) {
    const key = `${dirOf(l.code)}${f}`;
    text[key] = fs.readFileSync(path.join(folder, f), 'utf8');
    ids[key] = new Set([...text[key].matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  }
}

/** Resolve a link found on page `from` (e.g. "nl/wano.html") and check that it works. */
function checkRef(from, ref) {
  checked++;
  if (/^(mailto:|tel:|data:)/i.test(ref)) return;
  if (/^http:\/\//i.test(ref)) { problems.push(`${from}: insecure link ${ref}`); return; }
  if (/^https:\/\//i.test(ref)) return; // external: not fetched
  const [file, hash] = ref.split('#');
  const target = file === '' ? from : path.posix.normalize(path.posix.join(path.posix.dirname(from), file));
  const abs = path.join(dist, target);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) { problems.push(`${from}: missing file ${target}`); return; }
  if (hash && target.endsWith('.html') && !ids[target]?.has(hash)) problems.push(`${from}: ${target} has no id "${hash}"`);
}

for (const [p, html] of Object.entries(text)) {
  for (const m of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) checkRef(p, m[1]);
  for (const m of html.matchAll(/<a\b[^>]*href="https?:[^"]*"[^>]*>/g)) {
    if (/target="_blank"/.test(m[0]) && !/rel="[^"]*noopener/.test(m[0])) problems.push(`${p}: external link without rel="noopener": ${m[0].slice(0, 80)}`);
  }

  // language checks: the right <html lang>, and a menu entry for every language that goes to the same page
  const code = langs.find((l) => p.startsWith(dirOf(l.code)) && (l.code === 'en' ? !p.includes('/') : true))?.code;
  const l = langs.find((x) => x.code === code);
  if (!new RegExp(`<html lang="${l.html}">`).test(html)) problems.push(`${p}: <html lang> should be "${l.html}"`);
  if (!new RegExp(`data-lang="${l.code}"`).test(html)) problems.push(`${p}: body is missing data-lang="${l.code}"`);
  if (!html.includes(`assets/${dataOf(l.code)}"`)) problems.push(`${p}: does not load assets/${dataOf(l.code)}`);
  const file = path.posix.basename(p);

  // search engines and link previews
  const meta = (attr, name) => decode(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`).exec(html)?.[1] ?? '');
  const here = absUrl(l.code, file);
  if (!html.includes(`<link rel="canonical" href="${here}">`)) problems.push(`${p}: canonical link should be ${here}`);
  for (const other of [...langs.map((x) => [x.html, x.code]), ['x-default', 'en']]) {
    if (!html.includes(`<link rel="alternate" hreflang="${other[0]}" href="${absUrl(other[1], file)}">`)) problems.push(`${p}: missing hreflang "${other[0]}" -> ${absUrl(other[1], file)}`);
  }
  if (meta('property', 'og:url') !== here) problems.push(`${p}: og:url should be ${here}`);
  for (const k of ['og:title', 'og:description', 'og:image', 'og:image:alt', 'og:locale']) if (!meta('property', k)) problems.push(`${p}: missing ${k}`);
  if (meta('name', 'twitter:card') !== 'summary_large_image') problems.push(`${p}: missing twitter:card summary_large_image`);
  const og = meta('property', 'og:image');
  if (!og.startsWith(site.url)) problems.push(`${p}: og:image must start with ${site.url}`);
  else if (!fs.existsSync(path.join(dist, og.slice(site.url.length)))) problems.push(`${p}: og:image file ${og.slice(site.url.length)} is missing`);
  const fix = /class="fix-link" href="([^"]+)"/.exec(html)?.[1];
  if (!fix) problems.push(`${p}: no "Suggest a correction" link`);
  else {
    const q = new URL(decode(fix));
    if (`${q.origin}${q.pathname}` !== `${site.repo}/issues/new`) problems.push(`${p}: correction link should open ${site.repo}/issues/new`);
    if (!(q.searchParams.get('body') ?? '').includes(here)) problems.push(`${p}: correction link does not mention this page (${here})`);
  }
  if (!html.includes(`${site.version}`) || !/class="sig-meta"/.test(html)) problems.push(`${p}: footer is missing the version line`);

  for (const other of langs) {
    const href = other.code === l.code ? file : `${l.code === 'en' ? '' : '../'}${dirOf(other.code)}${file}`;
    if (!html.includes(`href="${href}" lang="${other.html}"`)) problems.push(`${p}: language menu has no link "${href}" for ${other.code}`);
  }
}

// the link-preview picture must be small enough for WhatsApp (about 300 KB)
const ogFile = path.join(dist, 'assets', 'og.jpg');
if (fs.existsSync(ogFile) && fs.statSync(ogFile).size > 300 * 1024) problems.push(`assets/og.jpg is ${Math.round(fs.statSync(ogFile).size / 1024)} KB; keep it under 300 KB so WhatsApp shows it`);

// each language's data file: its links, and every step on exactly one saga page
let stepCount = 0;
for (const l of langs) {
  const dataPath = path.join(dist, 'assets', dataOf(l.code));
  if (!fs.existsSync(dataPath)) { problems.push(`assets/${dataOf(l.code)} is missing`); continue; }
  const src = fs.readFileSync(dataPath, 'utf8');
  const D = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
  const home = `${dirOf(l.code)}index.html`; // links in the data file are relative to the language's own pages
  if (D.lang !== l.code) problems.push(`${dataOf(l.code)}: says lang "${D.lang}", expected "${l.code}"`);
  if (D.langs.length !== langs.length) problems.push(`${dataOf(l.code)}: language list has ${D.langs.length} entries, expected ${langs.length}`);
  for (const s of D.sagas) checkRef(home, s.file);
  for (const o of D.openings) if (o.file && o.target) checkRef(home, `${o.file}#${o.target}`);
  for (const st of D.steps) checkRef(home, `${D.sagas[st.saga].file}#${st.id}`);

  const seen = {};
  for (const s of D.sagas) {
    for (const m of (text[`${dirOf(l.code)}${s.file}`] ?? '').matchAll(/<li id="([^"]+)" class="step /g)) seen[m[1]] = (seen[m[1]] ?? 0) + 1;
  }
  for (const st of D.steps) if (seen[st.id] !== 1) problems.push(`${l.code}: step "${st.id}" appears ${seen[st.id] ?? 0} times (expected 1)`);
  stepCount = D.steps.length;

  // share-link codes: three characters, all different
  const codes = new Set();
  for (const st of D.steps) {
    if (!/^[A-Za-z0-9_-]{3}$/.test(st.c ?? '')) problems.push(`${dataOf(l.code)}: step "${st.id}" has a bad share code "${st.c}"`);
    if (codes.has(st.c)) problems.push(`${dataOf(l.code)}: share code "${st.c}" is used twice`);
    codes.add(st.c);
  }
  if (D.emblems) problems.push(`${dataOf(l.code)}: still carries the emblem drawings (they belong in assets/emblems.js)`);

  // the printable checklist lists every step exactly once
  const printHtml = text[`${dirOf(l.code)}print.html`] ?? '';
  const printed = {};
  for (const m of printHtml.matchAll(/<li[^>]*\sdata-step="([^"]+)"/g)) printed[m[1]] = (printed[m[1]] ?? 0) + 1;
  for (const st of D.steps) if (printed[st.id] !== 1) problems.push(`${l.code}/print.html: step "${st.id}" appears ${printed[st.id] ?? 0} times (expected 1)`);
  if (/\sid="run-/.test(printHtml)) problems.push(`${l.code}/print.html: must not reuse step ids (use data-step)`);
}

// the shared emblems
const emblemFile = path.join(dist, 'assets', 'emblems.js');
if (!fs.existsSync(emblemFile)) problems.push('assets/emblems.js is missing');
else {
  const src = fs.readFileSync(emblemFile, 'utf8');
  const E = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
  if (Object.keys(E).length < 5) problems.push('assets/emblems.js has too few drawings');
}

// the 404 page: one file, absolute addresses (it is shown at any depth), a block per language
const nf = path.join(dist, '404.html');
if (!fs.existsSync(nf)) problems.push('404.html is missing');
else {
  const html = fs.readFileSync(nf, 'utf8');
  for (const m of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
    checked++;
    if (!m[1].startsWith(site.url)) { problems.push(`404.html: address "${m[1]}" must start with ${site.url} (the page is shown at any depth)`); continue; }
    const target = m[1].slice(site.url.length);
    if (!fs.existsSync(path.join(dist, target)) || !fs.statSync(path.join(dist, target)).isFile()) problems.push(`404.html: ${target} does not exist`);
  }
  for (const l of langs) {
    if (!html.includes(`data-nf="${l.code}"`)) problems.push(`404.html: no text block for ${l.code}`);
    if (!html.includes(`href="${site.url}${dirOf(l.code)}index.html"`)) problems.push(`404.html: no link back to the ${l.code} guide`);
  }
  if (!/<meta name="robots" content="noindex">/.test(html)) problems.push('404.html: should say noindex');
}

// the offline helper
const swFile = path.join(dist, 'sw.js');
if (!fs.existsSync(swFile)) problems.push('sw.js is missing');
else {
  const src = fs.readFileSync(swFile, 'utf8');
  if (/__BUILD__|__CORE__/.test(src)) problems.push('sw.js still has unfilled blanks');
  const core = JSON.parse(/var CORE = (\[[^\]]*\]);/.exec(src)?.[1] ?? '[]');
  if (core.length < 8) problems.push(`sw.js keeps only ${core.length} core files`);
  for (const f of core) if (!fs.existsSync(path.join(dist, f))) problems.push(`sw.js lists ${f}, which does not exist`);
}

if (problems.length) {
  console.error(`${problems.length} problem(s):`);
  problems.forEach((p) => console.error(`  ✗ ${p}`));
  process.exit(1);
}
console.log(`✓ dist OK - ${checked} links and files checked across ${Object.keys(text).length} pages in ${langs.length} languages, ${stepCount} steps each on exactly one page per language`);

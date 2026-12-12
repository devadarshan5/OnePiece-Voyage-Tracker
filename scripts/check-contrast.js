// =========================================================================
// check-contrast.js - is every text colour easy enough to read on the colour behind it?
//
// It reads the colours from src/css/01-base.css (both themes) and tests the pairs that really occur on the site
// against the WCAG "AA" rule (a contrast ratio of at least 4.5 for normal text; 3 for big text and for the outlines
// of buttons and switches). Run it with:   npm run check:contrast        (--list shows every ratio)
//
// The browser test (tests/a11y.cjs) checks the real pages as drawn; this one checks the colour CHOICES, including
// things that are hidden most of the time (the message pop-up, the faded "skip" tags, the red number on the Warnings button).
// =========================================================================
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.js';

const css = fs.readFileSync(path.join(ROOT, 'src', 'css', '01-base.css'), 'utf8');
const art = fs.readFileSync(path.join(ROOT, 'src', 'css', '04-saga.css'), 'utf8');

// ---- read the colour variables of each theme --------------------------------------------------
function block(re) { const m = re.exec(css); if (!m) throw new Error(`cannot find ${re}`); return m[1]; }
function vars(text) { return Object.fromEntries([...text.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].replace(/\/\*.*?\*\//g, '').trim()])); }
const base = vars(block(/:root\s*\{([\s\S]*?)\n\}/));
const lightOnly = vars(block(/:root\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/));
const themes = { dark: base, light: { ...base, ...lightOnly } };
// colours written directly in a rule (the step tags)
const literal = { tagOpt: /\.tag\.opt\s*\{\s*--c:\s*(#\w+)/.exec(art)?.[1], tagMinor: /\.tag\.sp-minor\s*\{\s*--c:\s*(#\w+)/.exec(art)?.[1], tagMajor: /\.tag\.sp-major\s*\{\s*--c:\s*(#\w+)/.exec(art)?.[1] };
for (const [k, v] of Object.entries(literal)) if (!v) throw new Error(`cannot find the colour of ${k} in 04-saga.css`);

// ---- colour maths ---------------------------------------------------------------------------
function parse(v, vs, seen = 0) {
  v = v.trim();
  // a variable written inside another colour, e.g. rgba(var(--fg-rgb), .08)
  if (!/^var\(--[\w-]+\)$/.test(v)) v = v.replace(/var\((--[\w-]+)\)/g, (_, k) => { if (!vs[k]) throw new Error(`unknown colour ${k}`); return vs[k]; });
  const ref = /^var\((--[\w-]+)\)$/.exec(v);
  if (ref) { if (seen > 5 || !vs[ref[1]]) throw new Error(`unknown colour ${v}`); return parse(vs[ref[1]], vs, seen + 1); }
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (m) { let h = m[1]; if (h.length === 3) h = [...h].map((c) => c + c).join(''); return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 }; }
  m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(v);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  throw new Error(`cannot read the colour "${v}"`);
}
/** stops of a background: a plain colour has one, a gradient has its two ends */
function stops(v, vs) {
  for (let i = 0; i < 5; i++) { const ref = /^var\((--[\w-]+)\)$/.exec(v.trim()); if (!ref) break; v = vs[ref[1]]; if (!v) throw new Error(`unknown colour ${ref[1]}`); }
  const g = /^linear-gradient\([^,]+,\s*(#\w+)[^,]*,\s*(#\w+)/.exec(v.trim());
  return g ? [parse(g[1], vs), parse(g[2], vs)] : [parse(v, vs)];
}
const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

// ---- the pairs that occur on the site ------------------------------------------------------
// [text colour, background, smallest ratio, where it is used]
const L = literal;
const PAIRS = [
  ['var(--text)', 'var(--bg)', 4.5, 'normal text on the page'],
  ['var(--text)', 'var(--bg-top)', 4.5, 'normal text at the top of the page'],
  ['var(--text)', 'var(--drawer-bg)', 4.5, 'text in the side menu'],
  ['var(--text)', 'var(--surface-solid)', 4.5, 'text on the island cards'],
  ['var(--h1)', 'var(--bg)', 4.5, 'the big title'],
  ['var(--muted)', 'var(--bg)', 4.5, 'secondary text on the page'],
  ['var(--muted)', 'var(--drawer-bg)', 4.5, 'secondary text in the side menu'],
  ['var(--muted)', 'var(--surface-solid)', 4.5, 'secondary text on island cards'],
  ['var(--faint)', 'var(--bg)', 4.5, 'the small signature / footer text'],
  ['var(--accent)', 'var(--bg)', 4.5, 'gold text on the page (links, headings, numbers)'],
  ['var(--accent)', 'var(--drawer-bg)', 4.5, 'gold text in the side menu'],
  ['var(--accent)', 'var(--surface-solid)', 4.5, 'gold text on island cards'],
  ['var(--sev-moderate)', 'var(--drawer-bg)', 4.5, '"Moderate" warning label'],
  ['var(--sev-major)', 'var(--drawer-bg)', 4.5, '"Major" warning label'],
  ['var(--sev-moderate)', 'var(--bg)', 4.5, '"Moderate" warning label on the page'],
  ['var(--sev-major)', 'var(--bg)', 4.5, '"Major" warning label on the page'],
  ['var(--skip-tag)', 'rgba(var(--fg-rgb),.08) over var(--bg)', 4.5, 'the faded "skip" tag'],
  ['var(--ink)', 'var(--card-1)', 4.5, 'text on a step card'],
  ['var(--ink)', 'var(--card-2)', 4.5, 'text on a step card (lower end)'],
  ['var(--ink-soft)', 'var(--card-1)', 4.5, 'notes on a step card'],
  ['var(--ink-soft)', 'var(--card-2)', 4.5, 'notes on a step card (lower end)'],
  ['var(--c-eps)', 'var(--card-2)', 4.5, 'the "Episodes" tag'],
  ['var(--c-movie)', 'var(--card-2)', 4.5, 'the "Movie" tag'],
  ['var(--c-spec)', 'var(--card-2)', 4.5, 'the "Special" tag'],
  ['var(--c-cover)', 'var(--card-2)', 4.5, 'the "Cover story" tag'],
  ['var(--c-extra)', 'var(--card-2)', 4.5, 'the "Extra" tag'],
  ['var(--c-rewatch)', 'var(--card-2)', 4.5, 'the "Rewatch" tag'],
  [L.tagOpt, 'var(--card-2)', 4.5, 'the "Optional" tag'],
  [L.tagMinor, 'var(--card-2)', 4.5, 'the "Minor spoilers" tag'],
  [L.tagMajor, 'var(--card-2)', 4.5, 'the "Major spoilers" tag'],
  ['var(--ink)', 'rgba(179,54,44,.1) over var(--card-2)', 4.5, 'the revealed spoiler text and warning notes'],
  ['var(--ink)', 'rgba(179,54,44,.17) over var(--card-2)', 4.5, 'a "major" warning note'],
  ['#7a3a00', 'var(--card-2)', 4.5, 'the "Show spoiler" link on a card'],
  ['var(--toast-fg)', 'var(--toast-bg)', 4.5, 'the pop-up message at the bottom'],
  ['#fff', 'var(--badge-bg)', 4.5, 'the red number on the Warnings button'],
  ['var(--night)', 'var(--brass-hi)', 4.5, 'text on the gold buttons'],
  ['var(--bg)', 'var(--accent)', 4.5, 'selected choice (Auto/Dark/Light), skip link, switch knob'],
  ['var(--parch)', 'rgb(4,10,18)', 4.5, 'text on the banner picture (darkest overlay)'],
  // outlines of controls need 3:1 against what is behind them
  ['rgba(var(--fg-rgb),.55) over var(--bg)', 'var(--bg)', 3, 'outline of the on/off switch'],
  ['var(--accent)', 'var(--bg)', 3, 'switch when on / focus ring'],
];

function colour(spec, vs) {
  const m = /^(.*) over (.*)$/.exec(spec);
  if (m) return stops(m[2], vs).map((bg) => over(parse(m[1], vs), bg)); // (list of possible results)
  return [parse(spec, vs)];
}

const showAll = process.argv.includes('--list');
let worst = 99, bad = 0, n = 0;
for (const [name, vs] of Object.entries(themes)) {
  for (const [fgSpec, bgSpec, need, where] of PAIRS) {
    const bgs = (/ over /.test(bgSpec)) ? colour(bgSpec, vs) : stops(bgSpec, vs).map((b) => over(b, parse(vs['--bg'], vs)));
    const fgs = colour(fgSpec, vs);
    for (const bg of bgs) for (const fg0 of fgs) {
      const fg = over(fg0, bg);
      const r = ratio(fg, bg);
      n++; worst = Math.min(worst, r);
      if (r < need) { bad++; console.error(`  ✗ ${name}: ${where}: ${r.toFixed(2)}:1 (needs ${need}:1)   [${fgSpec} on ${bgSpec}]`); }
      else if (showAll) console.log(`  ok ${name}: ${where}: ${r.toFixed(2)}:1`);
    }
  }
}
if (bad) { console.error(`\n${bad} colour pair(s) are too faint to read comfortably.`); process.exit(1); }
console.log(`✓ contrast OK: ${n} colour pairs in both themes (lowest ratio ${worst.toFixed(2)}:1; text needs 4.5:1, outlines 3:1).`);

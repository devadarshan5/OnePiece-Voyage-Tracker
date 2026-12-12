import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadData, loadSite, buildTimeline, compress, TYPES, SPOILER_LEVELS, GROUPS, MOTIFS } from './lib.js';
import { loadLanguages, openingKey } from './i18n.js';

const errors = [];
const notes = [];
const err = (m) => errors.push(m);
const note = (m) => notes.push(m);

const { order, openings, sagas } = loadData();
if (!Array.isArray(order) || !Array.isArray(openings)) {
  console.error('✗ order.yml and openings.yml must both be YAML lists');
  process.exit(1);
}


// ---- sagas ------------------------------------------------------------------
if (!Array.isArray(sagas) || !sagas.length) {
  console.error('✗ data/sagas.yml must be a non-empty YAML list');
  process.exit(1);
}
const sagaIds = new Set();
sagas.forEach((s, i) => {
  const at = `saga #${i + 1} ${s.id ?? '(no id)'}`;
  if (!s.id || !/^[a-z0-9-]+$/.test(s.id)) err(`${at}: id must be lowercase letters, digits and dashes`);
  if (sagaIds.has(s.id)) err(`${at}: duplicate id`);
  sagaIds.add(s.id);
  if (!s.name) err(`${at}: missing name`);
  if (!MOTIFS.includes(s.motif)) err(`${at}: motif must be one of ${MOTIFS.join('|')}`);
  for (const k of ['skyTop', 'skyBottom', 'seaTop', 'seaBottom', 'glow']) {
    if (!/^#[0-9a-fA-F]{6}$/.test(s.palette?.[k] ?? '')) err(`${at}: palette.${k} must be a #rrggbb colour`);
  }
  const last = i === sagas.length - 1;
  if (i === 0 && s.from !== 1) err(`${at}: the first saga must start at episode 1`);
  if (i > 0 && s.from !== (sagas[i - 1].to + 1)) err(`${at}: starts at ${s.from} but the previous saga ends at ${sagas[i - 1].to}`);
  if (last ? s.to !== 'present' : !(Number.isInteger(s.to) && s.to >= s.from)) {
    err(`${at}: ${last ? 'the last saga must end at "present"' : '"to" must be a whole number >= "from"'}`);
  }
});

// ---- site.yml (address, version, last episode) ------------------------------------
{
  const at = 'site.yml';
  let site = {};
  try { site = loadSite(); } catch (e) { err(`${at}: cannot be read (${e.message})`); }
  if (!/^https:\/\/[^\s/]+\/([^\s?#]*\/)?$/.test(site.url ?? '')) err(`${at}: url must be the full https address of the site and end with a slash, like https://name.github.io/Repo/`);
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(site.repo ?? '')) err(`${at}: repo must look like https://github.com/name/Repo (no slash at the end)`);
  if (!/^\d+\.\d+\.\d+$/.test(site.version ?? '')) err('package.json: "version" must look like 1.2.0');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(site.data_updated ?? '') || Number.isNaN(Date.parse(site.data_updated))) err(`${at}: data_updated must be a real date written YYYY-MM-DD, like 2026-12-10`);
  const finished = sagas.filter((s) => Number.isInteger(s.to));
  const lastFinished = finished.length ? finished[finished.length - 1].to : 0;
  if (!Number.isInteger(site.last_episode) || site.last_episode < lastFinished) err(`${at}: last_episode must be a whole number of at least ${lastFinished} (the last episode of the finished sagas)`);
  if (!['airing', 'break'].includes(site.airing)) err(`${at}: airing must be "airing" or "break"`);
  if (site.airing === 'break' && !(Number.isInteger(site.resume_year) && site.resume_year >= 2020 && site.resume_year <= 2100)) err(`${at}: airing is "break", so resume_year must be a year like 2027`);
  // every version should have a line in CHANGELOG.md (a heads-up only, so a forgotten line never blocks a publish)
  try {
    const log = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
    if (site.version && !new RegExp(`^## ${site.version.replace(/\./g, '\\.')}\\b`, 'm').test(log)) note(`CHANGELOG.md has no "## ${site.version}" heading yet (add a few lines about what changed)`);
  } catch { note('CHANGELOG.md is missing'); }
  if (site.data_updated && Date.parse(site.data_updated) > Date.now() + 36 * 3600 * 1000) note(`${at}: data_updated is in the future`);
  if (site.episode_sources !== undefined && !(Array.isArray(site.episode_sources) && site.episode_sources.length && site.episode_sources.every((u) => /^https:\/\/\S+$/.test(u)))) err(`${at}: episode_sources must be a list of https addresses (the pages with the episode lists)`);
}

// ---- per-entry checks ------------------------------------------------------
const byId = new Map();
const index = new Map();
order.forEach((e, i) => {
  const at = `#${i + 1} ${e.id ?? '(no id)'}`;
  if (!e.id || typeof e.id !== 'string') return err(`${at}: missing string id`);
  if (byId.has(e.id)) return err(`${at}: duplicate id`);
  byId.set(e.id, e);
  index.set(e.id, i);

  if (!TYPES.includes(e.type)) err(`${at}: unknown type "${e.type}"`);
  if (!e.title) err(`${at}: missing title`);
  if (e.spoiler && !SPOILER_LEVELS.includes(e.spoiler)) err(`${at}: spoiler must be one of ${SPOILER_LEVELS.join('|')}`);
  if (e.spoiler && e.spoiler !== 'none' && !e.spoiler_note) err(`${at}: spoiler "${e.spoiler}" needs a spoiler_note`);
  if (e.required != null && typeof e.required !== 'boolean') err(`${at}: required must be true/false`);
  if (e.group && !GROUPS[e.group]) note(`${at}: group "${e.group}" has no title in scripts/lib.js GROUPS`);

  if (e.type === 'cover_story') {
    if (!e.link) err(`${at}: cover_story needs a link`);
    else if (!/^https:\/\/imgur\.com\/a\/[A-Za-z0-9]+$/.test(e.link)) note(`${at}: link is not a standard imgur album URL`);
  }
  if (e.type === 'skip') {
    if (!Array.isArray(e.skip_episodes) || !e.skip_episodes.length) err(`${at}: skip needs skip_episodes`);
    if (!e.watch_later_at) err(`${at}: skip needs watch_later_at`);
  }
  if (e.type === 'rewatch') {
    if (!Array.isArray(e.episodes) || !e.episodes.length) err(`${at}: rewatch needs episodes`);
    if (!e.rewatch_of) err(`${at}: rewatch needs rewatch_of`);
  }
  if (e.type === 'episodes' && !Array.isArray(e.episodes) && e.episodes_to !== 'present') {
    err(`${at}: episodes entry needs episodes: [...] or episodes_to: present`);
  }
  if (e.alt_placement && !Number.isInteger(e.alt_placement.after_episode)) {
    err(`${at}: alt_placement.after_episode must be an integer`);
  }
});

// ---- skip ⇄ rewatch pairing -------------------------------------------------
const asList = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
for (const e of order) {
  if (e.type === 'skip' && e.watch_later_at) {
    const t = byId.get(e.watch_later_at);
    if (!t) err(`${e.id}: watch_later_at "${e.watch_later_at}" does not exist`);
    else {
      if (t.type !== 'rewatch') err(`${e.id}: watch_later_at must point at a rewatch entry`);
      if (index.get(t.id) < index.get(e.id)) err(`${e.id}: rewatch "${t.id}" comes before the skip`);
      if (!asList(t.rewatch_of).includes(e.id)) err(`${t.id}: rewatch_of does not list "${e.id}"`);
      const missing = (e.skip_episodes ?? []).filter((n) => !(t.episodes ?? []).includes(n));
      if (missing.length) err(`${e.id}: episodes ${compress(missing)} are skipped but not in rewatch "${t.id}"`);
    }
  }
  if (e.type === 'rewatch') {
    const skipped = new Set();
    for (const sid of asList(e.rewatch_of)) {
      const s = byId.get(sid);
      if (!s || s.type !== 'skip') err(`${e.id}: rewatch_of "${sid}" is not a skip entry`);
      else {
        if (s.watch_later_at !== e.id) err(`${e.id}: skip "${sid}" points at "${s.watch_later_at}" instead`);
        (s.skip_episodes ?? []).forEach((n) => skipped.add(n));
      }
    }
    const extra = (e.episodes ?? []).filter((n) => !skipped.has(n));
    if (extra.length) err(`${e.id}: episodes ${compress(extra)} are not covered by any skip it points to`);
  }
}

// ---- timeline + episode coverage -------------------------------------------
const { items, errors: tlErrors, openEnded } = buildTimeline(order, openings, sagas);
tlErrors.forEach(err);

const covered = new Map();
const add = (n, src) => covered.set(n, [...(covered.get(n) ?? []), src]);
for (const it of items) {
  if (it.kind === 'run') {
    if (it.to !== 'present') for (let n = it.from; n <= it.to; n++) add(n, it.id);
  } else if ((it.type === 'episodes' || it.type === 'rewatch') && Array.isArray(it.episodes)) {
    it.episodes.forEach((n) => add(n, it.id));
  }
}
const maxEp = Math.max(...covered.keys());
const gaps = [];
const dups = [];
for (let n = 1; n <= maxEp; n++) {
  const c = covered.get(n) ?? [];
  if (c.length === 0) gaps.push(n);
  if (c.length > 1) dups.push(n);
}
if (gaps.length) err(`episodes never watched (skipped without a rewatch?): ${compress(gaps)}`);
if (dups.length) err(`episodes watched more than once: ${compress(dups)}`);

const present = items.find((it) => it.kind === 'run' && it.to === 'present');
if (!openEnded || !present) note('no open-ended final run ("episodes_to: present")');
else if (present.from !== maxEp + 1) err(`open-ended run starts at ${present.from}, expected ${maxEp + 1}`);

for (const it of items) {
  if (it.kind === 'entry' && it.alt_placement) {
    const a = it.alt_placement.after_episode;
    if (Number.isInteger(a) && (a < it.after || a > maxEp)) err(`${it.id}: alt_placement after episode ${a} is outside ${it.after}–${maxEp}`);
  }
  if (it.kind === 'entry' && it.type === 'crossover' && it.ref_episode) {
    const c = covered.get(it.ref_episode) ?? [];
    if (c.some((id) => id.startsWith('run-'))) {
      note(`${it.id}: episode ${it.ref_episode} is also inside a normal episode block — confirm that's intended (streaming sites often omit the crossover episode)`);
    }
  }
}

// ---- groups must be contiguous ---------------------------------------------
const groupIdx = new Map();
order.forEach((e, i) => e.group && groupIdx.set(e.group, [...(groupIdx.get(e.group) ?? []), i]));
for (const [g, idxs] of groupIdx) {
  if (idxs[idxs.length - 1] - idxs[0] + 1 !== idxs.length) err(`group "${g}" is not contiguous in order.yml`);
}

// ---- openings ---------------------------------------------------------------
const seen = new Set();
for (const o of openings) {
  const key = `${o.opening}/${o.version ?? 1}`;
  if (seen.has(key)) err(`openings: duplicate entry for opening ${key}`);
  seen.add(key);
  if (!Number.isInteger(o.skip_from) || !Number.isInteger(o.skip_to) || o.skip_from > o.skip_to) {
    err(`openings: opening ${key} needs integer skip_from <= skip_to`);
  }
}

// ---- languages --------------------------------------------------------------
// data/languages.yml lists the languages; data/lang/<code>.yml holds each one's texts.
// Missing translations are only a note (the page falls back to English). Things that would
// BREAK a page are errors: unknown keys, blanks ({n}) or <b> tags that don't match English,
// and translations for steps that no longer exist.
const { meta: langMeta, data: langData } = loadLanguages();
const coverage = [];
{
  const codes = new Set();
  langMeta.forEach((l, i) => {
    const at = `languages.yml #${i + 1} ${l.code ?? '(no code)'}`;
    if (!/^[a-z]{2,3}$/.test(l.code ?? '')) err(`${at}: code must be 2-3 lowercase letters`);
    if (codes.has(l.code)) err(`${at}: duplicate code`);
    codes.add(l.code);
    if (!l.native) err(`${at}: missing native name`);
    if (!l.html) err(`${at}: missing html language code`);
    if (!/^[a-z]{2,3}_[A-Z]{2}$/.test(l.locale ?? '')) err(`${at}: locale must look like nl_NL (language, underscore, country)`);
    if (l.fonts != null && !/^[A-Za-z0-9+:;,.@]+$/.test(l.fonts)) err(`${at}: fonts must look like "Noto+Serif+Tamil:wght@400;700"`);
    if (!fs.existsSync(path.join(ROOT, 'data', 'lang', `${l.code}.yml`))) err(`${at}: data/lang/${l.code}.yml does not exist`);
  });
  if (langMeta[0]?.code !== 'en') err('languages.yml: English (code: en) must be the first language');

  const en = langData.en ?? {};
  const enKeys = Object.keys(en.ui ?? {});
  const placeholders = (v) => [...new Set([...String(v).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(',');
  const tags = (v) => [...String(v).matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)[^>]*>/g)].map((m) => m[0]).join('');
  const stepsById = new Map(items.map((it) => [it.id, it]));

  // keys that the code asks for must exist in en.yml
  const sources = [
    path.join(ROOT, 'scripts', 'render.js'), path.join(ROOT, 'scripts', 'render-extra.js'), path.join(ROOT, 'scripts', 'i18n.js'),
    ...fs.readdirSync(path.join(ROOT, 'src', 'js')).filter((f) => f.endsWith('.js')).map((f) => path.join(ROOT, 'src', 'js', f)),
  ];
  const usedLiterals = new Set(); // every quoted word in the code (to spot keys nobody uses)
  const usedPrefixes = new Set(); // `type_${x}` style keys
  const asked = []; // [file, key, how] the code passes to t() / h() / tn()
  for (const f of sources) {
    const code = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1'); // without comments
    for (const m of code.matchAll(/['`]([a-z][a-z0-9_]*)['`]/g)) usedLiterals.add(m[1]);
    for (const m of code.matchAll(/`([a-z][a-z0-9_]*_)\$\{/g)) usedPrefixes.add(m[1]);
    for (const m of code.matchAll(/(?:\bI\.|OPG\.|(?<![\w.]))(t|h|tn)\(/g)) {
      // the first argument: everything up to the first comma outside brackets
      const from = m.index + m[0].length;
      let depth = 0, end = from;
      for (; end < code.length; end++) {
        const c = code[end];
        if (c === '(' || c === '{' || c === '[') depth++;
        else if (c === ')' || c === '}' || c === ']') { if (depth === 0) break; depth--; }
        else if (c === ',' && depth === 0) break;
      }
      const arg = code.slice(from, end).trim();
      const name = path.basename(f);
      let w;
      if ((w = /^['`]([a-z][a-z0-9_]*)['`]$/.exec(arg))) asked.push([name, w[1], m[1]]);                  // t('key')
      else if ((w = /^['`]([a-z][a-z0-9_]*_)['`]\s*\+/.exec(arg))) asked.push([name, w[1], 'prefix']);     // t('level_' + x)
      else if ((w = /^`([a-z][a-z0-9_]*_)\$\{[^}]*\}`$/.exec(arg))) asked.push([name, w[1], 'prefix']);    // t(`type_${x}`)
      else if (!arg.startsWith('`')) for (const k of arg.matchAll(/[?:]\s*['`]([a-z][a-z0-9_]*)['`]/g)) asked.push([name, k[1], m[1]]); // t(a ? 'x' : 'y')
    }
  }
  for (const [file, key, fn] of asked) {
    if (fn === 'prefix') { if (!enKeys.some((k) => k.startsWith(key))) err(`${file}: no text keys start with "${key}" in en.yml`); }
    else if (fn === 'tn') { for (const q of ['one', 'other']) if (!enKeys.includes(`${key}_${q}`)) err(`${file}: en.yml has no "${key}_${q}"`); }
    else if (!enKeys.includes(key)) err(`${file}: asks for the text "${key}" but en.yml has no such key`);
  }
  const unused = enKeys.filter((k) => !usedLiterals.has(k) && !usedLiterals.has(k.replace(/_(one|other)$/, '')) && ![...usedPrefixes].some((p) => k.startsWith(p)));
  if (unused.length) note(`en.yml has texts nothing uses: ${unused.join(', ')}`);

  for (const l of langMeta) {
    if (l.code === 'en') continue;
    const d = langData[l.code] ?? {};
    const at = `lang/${l.code}.yml`;

    // ui texts
    const ui = d.ui ?? {};
    for (const [k, v] of Object.entries(ui)) {
      if (!enKeys.includes(k)) { err(`${at}: unknown text key "${k}" (not in en.yml)`); continue; }
      if (typeof v !== 'string' || !v.trim()) { err(`${at}: "${k}" is empty`); continue; }
      if (placeholders(v) !== placeholders(en.ui[k])) err(`${at}: "${k}" must contain the blanks {${placeholders(en.ui[k]).split(',').filter(Boolean).join('} {')}} exactly like English, found {${placeholders(v).split(',').filter(Boolean).join('} {')}}`);
      if (tags(v) !== tags(en.ui[k])) err(`${at}: "${k}" must keep the same <b> tags as English`);
    }
    const missingUi = enKeys.filter((k) => !(k in ui));

    // groups
    for (const [g, v] of Object.entries(d.groups ?? {})) {
      if (!GROUPS[g]) err(`${at}: groups.${g} is not a group in lib.js GROUPS`);
      else for (const f of Object.keys(v ?? {})) if (!['title', 'note'].includes(f)) err(`${at}: groups.${g}.${f} is not title or note`);
    }

    // steps: only titles/notes/spoiler notes/alt notes that exist in English
    let stepWanted = 0, stepDone = 0;
    for (const [id, v] of Object.entries(d.steps ?? {})) {
      const it = stepsById.get(id);
      if (!it) { err(`${at}: steps.${id} is not a step of the guide`); continue; }
      for (const [f, text] of Object.entries(v ?? {})) {
        if (!['title', 'notes', 'spoiler_note', 'alt_note'].includes(f)) { err(`${at}: steps.${id}.${f} is not title, notes, spoiler_note or alt_note`); continue; }
        if (typeof text !== 'string' || !text.trim()) { err(`${at}: steps.${id}.${f} is empty`); continue; }
        if (tags(text)) err(`${at}: steps.${id}.${f} must be plain text (no <tags>)`);
        const has = f === 'alt_note' ? it.alt_placement?.note : it[f === 'title' ? 'title' : f];
        if (!has && f !== 'title') err(`${at}: steps.${id}.${f} has no English text to translate`);
      }
    }
    for (const it of items) {
      if (it.kind !== 'entry') { if (it.notes) { stepWanted++; if (d.steps?.[it.id]?.notes) stepDone++; } continue; }
      for (const [f, en_] of [['notes', it.notes], ['spoiler_note', it.spoiler_note], ['alt_note', it.alt_placement?.note]]) {
        if (!en_) continue;
        stepWanted++;
        if (d.steps?.[it.id]?.[f]) stepDone++;
      }
      // generic titles ("Skip episodes 291 & 292") carry a number, so they need a translation too
      if (['skip', 'rewatch'].includes(it.type) || it.type === 'episodes') {
        stepWanted++;
        if (d.steps?.[it.id]?.title) stepDone++;
      }
    }

    // opening notes
    let openWanted = 0, openDone = 0;
    const openKeys = new Set(openings.map((o) => openingKey(o)));
    for (const [k, v] of Object.entries(d.openings ?? {})) {
      if (!openKeys.has(String(k))) err(`${at}: openings.${k} is not an opening in openings.yml (use "3" or "23v2")`);
      if (typeof v !== 'string' || !v.trim()) err(`${at}: openings.${k} is empty`);
    }
    for (const o of openings) { openWanted++; if (d.openings?.[openingKey(o)]) openDone++; }

    coverage.push(`${l.code}: ${enKeys.length - missingUi.length}/${enKeys.length} interface texts, ${stepDone}/${stepWanted} step texts, ${openDone}/${openWanted} opening notes`);
    if (missingUi.length) note(`lang/${l.code}.yml is missing ${missingUi.length} interface text(s), English is used instead: ${missingUi.slice(0, 6).join(', ')}${missingUi.length > 6 ? ', ...' : ''}`);
  }
}

// ---- report -----------------------------------------------------------------
const counts = {};
for (const e of order) counts[e.type] = (counts[e.type] ?? 0) + 1;
const runs = items.filter((i) => i.kind === 'run').length;

notes.forEach((m) => console.log(`note: ${m}`));
if (errors.length) {
  errors.forEach((m) => console.error(`✗ ${m}`));
  console.error(`\n${errors.length} problem(s) found.`);
  process.exit(1);
}
console.log(`✓ ${order.length} entries + ${runs} generated episode blocks = ${items.length} steps`);
console.log(`  episodes 1–${maxEp} each watched exactly once${openEnded ? `, then ${maxEp + 1} – present` : ''}`);
console.log(`  ${Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(', ')}`);
console.log(`  languages: ${langMeta.map((l) => l.code).join(', ')}`);
coverage.forEach((c) => console.log(`    ${c}`));

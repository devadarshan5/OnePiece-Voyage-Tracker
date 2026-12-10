// =========================================================================
// i18n.js - languages. Reads data/languages.yml and data/lang/<code>.yml and gives the page
// builder everything it needs to write a page in one language:
//
//   t('key', {vars})       plain text            (blank {name} spots are filled in)
//   h('key', {vars})       text that may contain <b>..</b>; the filled-in values are made HTML-safe
//   tn('key', n, {vars})   picks key_one / key_other by the number n
//   rangeText(from, to)    "9–18"  or  "1156 – present" (with "present" in the language)
//   title(step) notes(step) spoilerNote(step) altNote(step) openingNote(o) group(key)
//
// Anything a language file does not have falls back to English, so a half-finished
// translation still works.
// =========================================================================
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { ROOT, GROUPS, stepTitle } from './lib.js';

export function loadLanguages() {
  const meta = yaml.load(fs.readFileSync(path.join(ROOT, 'data', 'languages.yml'), 'utf8'));
  const data = {};
  for (const l of meta) {
    const file = path.join(ROOT, 'data', 'lang', `${l.code}.yml`);
    data[l.code] = fs.existsSync(file) ? yaml.load(fs.readFileSync(file, 'utf8')) ?? {} : {};
  }
  return { meta, data };
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// {name} blanks are filled in; with `safe` the values are made HTML-safe, except blanks whose
// name ends in _html ({link_html}) - those hold ready-made HTML (a link) and go in as they are.
const fill = (text, vars, safe) =>
  String(text).replace(/\{(\w+)\}/g, (m, k) => {
    if (!vars || vars[k] == null) return m;
    return safe && !k.endsWith('_html') ? escapeHtml(vars[k]) : String(vars[k]);
  });

// French puts a no-break space before : ; ? ! % and inside « ». Translators type normal spaces;
// this fixes them when the page is built, so a colon never starts a new line.
const NBSP = '\xa0';
const frenchSpaces = (s) => (typeof s === 'string' ? s.replace(/ ([:;?!»%])/g, `${NBSP}$1`).replace(/« /g, `«${NBSP}`) : s);

/** The key an opening's translated note is stored under: "3" or "23v2". */
export const openingKey = (o) => (o.version ? `${o.opening}v${o.version}` : `${o.opening}`);

export function makeI18n(code, langs) {
  const en = langs.data.en;
  const cur = langs.data[code] ?? {};
  const isEnglish = code === 'en';
  const tidy = code === 'fr' ? frenchSpaces : (x) => x;
  const ui = Object.fromEntries(Object.entries({ ...en.ui, ...(cur.ui ?? {}) }).map(([k, v]) => [k, tidy(v)]));
  // French counts 0 and 1 as singular; the other languages here only treat 1 as singular.
  const isOne = (n) => (code === 'fr' ? n < 2 : n === 1);

  const t = (key, vars) => fill(ui[key] ?? key, vars, false);
  const h = (key, vars) => fill(ui[key] ?? key, vars, true);
  const tn = (key, n, vars = {}) => t(`${key}_${isOne(n) ? 'one' : 'other'}`, { ...vars, n });

  const rangeText = (from, to) => (to === 'present' ? `${from} – ${t('present')}` : from === to ? `${from}` : `${from}–${to}`);
  const epLabel = (from, to) => tn('episode_label', from === to ? 1 : 2, { range: rangeText(from, to) });

  const tr = (it) => cur.steps?.[it.id] ?? {};
  const meta = langs.meta.find((l) => l.code === code);

  return {
    code, ui, t, h, tn, rangeText, epLabel, isEnglish, meta,

    /** The heading of a step. Official titles (movies, specials...) stay as they are. */
    title(it) {
      if (!isEnglish && tr(it).title) return tidy(tr(it).title);
      if (it.kind === 'run') return it.title ?? epLabel(it.from, it.to);
      if (!isEnglish && it.type === 'cover_story') {
        const m = /^(.+) Cover Story(?: \(Part \d+\))?$/.exec(it.title);
        if (m) return t('cover_title', { name: m[1] }) + (it.part ? ` (${t('tag_part', { n: it.part })})` : '');
      }
      return stepTitle(it);
    },
    notes: (it) => (isEnglish ? it.notes : tidy(tr(it).notes ?? it.notes)),
    spoilerNote: (it) => (isEnglish ? it.spoiler_note : tidy(tr(it).spoiler_note ?? it.spoiler_note)),
    altNote: (it) => (isEnglish ? it.alt_placement?.note : tidy(tr(it).alt_note ?? it.alt_placement?.note)),
    openingNote: (o) => (isEnglish ? o.note : tidy(cur.openings?.[openingKey(o)] ?? o.note)),
    group(key) {
      const base = GROUPS[key] ?? { title: key, note: '' };
      const g = isEnglish ? base : { ...base, ...(cur.groups?.[key] ?? {}) };
      return { title: tidy(g.title), note: tidy(g.note) };
    },
  };
}

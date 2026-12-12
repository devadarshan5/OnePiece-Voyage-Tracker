// =========================================================================
// lib.js - shared by every script.
//   1. loading the data files
//   2. small formatting helpers
//   3. buildTimeline(): turns data/order.yml into the full list of steps
//   4. buildModel():    groups the steps into saga pages + builds the data the site needs
// =========================================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// -------------------------------------------------------------------------
// 1. CONSTANTS + DATA LOADING
// -------------------------------------------------------------------------
export const TYPES = [
  'ova', 'movie', 'special', 'short', 'cover_story',
  'light_novel', 'crossover', 'skip', 'rewatch', 'episodes',
];
export const SPOILER_LEVELS = ['none', 'minor', 'major'];
export const MOTIFS = ['waves', 'sun', 'cloud', 'bridge', 'moon', 'anchor', 'bubble', 'flower', 'cake', 'gate', 'egg', 'tree'];

export const TYPE_LABEL = {
  ova: 'OVA', movie: 'Movie', special: 'TV special', short: 'Short', cover_story: 'Cover story',
  light_novel: 'Light novel', crossover: 'Crossover', skip: 'Skip', rewatch: 'Rewatch', episodes: 'Episode',
};

// Which filter chip a step belongs to (used by the site's "Show" chips).
export const CATEGORY = {
  movie: 'movie', special: 'spec', ova: 'spec', short: 'spec', cover_story: 'cover',
  crossover: 'extra', light_novel: 'extra', skip: 'eps', rewatch: 'eps', episodes: 'eps',
};

// Titles for the collapsible blocks. The key is the `group:` value in order.yml.
export const GROUPS = {
  'out-of-continuity-break': {
    title: 'Out-of-continuity break',
    note: 'Specials, recap movies, and the episodes you skipped earlier.',
  },
};

export function loadData() {
  const read = (f) => yaml.load(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
  return { order: read('order.yml'), openings: read('openings.yml'), sagas: read('sagas.yml') };
}

/**
 * The short code of a step, used inside "share my progress" links (#progress=...).
 * 3 letters taken from a fingerprint of the step's id: it stays the same as long as the id stays the same,
 * so a link made today still works after the guide is updated. validate.js makes sure no two steps share a code.
 */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function stepCode(id) {
  let h = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  const v = (h ^ (h >>> 18)) & 0x3ffff; // 18 bits = 3 letters
  return B64[(v >> 12) & 63] + B64[(v >> 6) & 63] + B64[v & 63];
}

/** data/site.yml (address, repository, last episode, ...) plus the version number from package.json. */
export function loadSite() {
  const site = yaml.load(fs.readFileSync(path.join(ROOT, 'data', 'site.yml'), 'utf8')) ?? {};
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  // an unquoted date in YAML (2026-12-10) is read as a real date; keep it as plain text
  if (site.data_updated instanceof Date) site.data_updated = site.data_updated.toISOString().slice(0, 10);
  return { ...site, version: pkg.version };
}

// -------------------------------------------------------------------------
// 2. SMALL HELPERS
// -------------------------------------------------------------------------
/** [291,292,303] -> "291–292, 303" */
export function compress(nums) {
  const s = [...new Set(nums)].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(i === j ? `${s[i]}` : `${s[i]}–${s[j]}`);
    i = j + 1;
  }
  return out.join(', ');
}

/** (9, 18) -> "9–18"   (5, 5) -> "5"   (1087, 'present') -> "1087 – present" */
export function rng(from, to) {
  if (to === 'present') return `${from} – present`;
  return from === to ? `${from}` : `${from}–${to}`;
}

/** "Episode 5" / "Episodes 9–18" */
export function epsLabel(from, to) {
  return `${from === to ? 'Episode' : 'Episodes'} ${rng(from, to)}`;
}

const sagaEnd = (s) => (s.to === 'present' ? Infinity : s.to);

/** The saga that contains episode n (anything past the end belongs to the last saga). */
export function sagaIndexOf(sagas, n) {
  const ep = Math.max(1, n);
  const i = sagas.findIndex((s) => ep >= s.from && ep <= sagaEnd(s));
  return i === -1 ? sagas.length - 1 : i;
}

// -------------------------------------------------------------------------
// 3. TIMELINE
//    Expands order.yml into a flat list of steps:
//      { kind: 'run',   from, to, count, saga, openings[] }   a block of episodes (generated)
//      { kind: 'entry', ...fields from order.yml, after, saga }
//    `after` = the last episode watched before the entry.
//    An episode block that crosses a saga border is split in two, one piece per saga page.
// -------------------------------------------------------------------------
export function buildTimeline(order, openings = [], sagas = []) {
  const items = [];
  const errors = [];
  let cursor = 0;
  let openEnded = false;

  const openingsFor = (from, to) =>
    openings
      .filter((o) => o.skip_from <= to && o.skip_to >= from)
      .map((o) => ({
        opening: o.opening,
        version: o.version ?? null,
        from: Math.max(from, o.skip_from),
        to: Math.min(to, o.skip_to),
        severity: o.severity ?? 'minor',
        note: o.note ?? '',
      }));

  const pushRun = (from, to) => {
    for (const s of sagas) {
      const a = Math.max(from, s.from);
      const b = Math.min(to, sagaEnd(s));
      if (a > b) continue;
      items.push({
        kind: 'run', id: `run-${a}-${b}`, from: a, to: b, count: b - a + 1,
        saga: s.id, openings: openingsFor(a, b),
      });
    }
  };
  const sagaAt = (ep) => sagas[sagaIndexOf(sagas, ep)].id;

  for (const e of order) {
    if (e.after_episode != null) {
      if (!Number.isInteger(e.after_episode)) {
        errors.push(`${e.id}: after_episode must be an integer`);
      } else if (e.after_episode > cursor) {
        pushRun(cursor + 1, e.after_episode);
        cursor = e.after_episode;
      } else if (e.after_episode < cursor) {
        errors.push(
          `${e.id}: after_episode ${e.after_episode} is behind episode ${cursor}, which earlier entries already moved past`,
        );
      }
    }

    if (e.type === 'episodes' && e.episodes_to === 'present') {
      // "from here to the latest episode": cut it at every saga border, so each saga page
      // gets its own block. Only the last piece (the newest saga) stays open-ended.
      const start = cursor + 1;
      for (const s of sagas) {
        const a = Math.max(start, s.from);
        if (a > sagaEnd(s)) continue;
        if (s.to === 'present') {
          items.push({
            kind: 'run', id: e.id, from: a, to: 'present', count: null,
            title: a === start ? e.title : undefined, // a cut piece gets an automatic label
            notes: e.notes ?? null, openings: [], saga: s.id,
          });
        } else {
          items.push({
            kind: 'run', id: `run-${a}-${s.to}`, from: a, to: s.to, count: s.to - a + 1,
            saga: s.id, openings: openingsFor(a, s.to),
          });
        }
      }
      openEnded = true;
      continue;
    }

    items.push({ kind: 'entry', ...e, after: cursor, saga: sagaAt(cursor || 1) });

    const eps = e.type === 'skip' ? e.skip_episodes : e.type === 'episodes' ? e.episodes : null;
    if (Array.isArray(eps) && eps.length) {
      if (Math.min(...eps) !== cursor + 1) {
        errors.push(
          `${e.id}: starts at episode ${Math.min(...eps)} but the next unwatched episode is ${cursor + 1}`,
        );
      }
      cursor = Math.max(cursor, ...eps);
    }
  }
  return { items, errors, cursor, openEnded };
}

// -------------------------------------------------------------------------
// 4. MODEL
//    Everything the page builder needs, in one object.
// -------------------------------------------------------------------------
export const isSkip = (it) => it.kind === 'entry' && it.type === 'skip';
export const isOptional = (it) => it.kind === 'entry' && it.required === false;
/** Does this step count toward progress? (skips and optional items don't) */
export const counts = (it) => !isSkip(it) && !isOptional(it);
export const categoryOf = (it) => (it.kind === 'run' ? 'eps' : CATEGORY[it.type]);

export function stepTitle(it) {
  if (it.kind === 'run') return it.title ?? epsLabel(it.from, it.to);
  return it.title;
}

export function buildModel() {
  const { order, openings, sagas } = loadData();
  const { items, errors } = buildTimeline(order, openings, sagas);
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const sagaIdx = Object.fromEntries(sagas.map((s, i) => [s.id, i]));

  const pages = sagas.map((s, i) => {
    const steps = items.filter((it) => it.saga === s.id);
    const tally = {};
    for (const it of steps) {
      if (it.kind === 'entry') tally[it.type] = (tally[it.type] ?? 0) + 1;
    }
    return {
      ...s, index: i, file: `${s.id}.html`, steps,
      tally, total: steps.filter(counts).length,
      range: rng(s.from, s.to),
    };
  });

  // Each opening warning jumps to the first episode block that contains it.
  const warnings = openings.map((o) => {
    const run = items.find((it) => it.kind === 'run' && it.from <= o.skip_from && (it.to === 'present' || it.to >= o.skip_from));
    return { ...o, saga: run ? run.saga : null, target: run ? run.id : null };
  });

  /** Link to a step from a page in `fromSagaId` (same page -> just "#id"). */
  const hrefTo = (fromSagaId, targetId) => {
    const t = byId[targetId];
    if (!t) return '#';
    return t.saga === fromSagaId ? `#${targetId}` : `${t.saga}.html#${targetId}`;
  };
  /** The episode block that contains episode n (used for "alternative placement" links). */
  const runContaining = (n) =>
    items.find((it) => it.kind === 'run' && it.from <= n && (it.to === 'present' || it.to >= n));

  return { order, openings, sagas, site: loadSite(), items, errors, byId, sagaIdx, pages, warnings, hrefTo, runContaining };
}

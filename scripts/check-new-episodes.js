// =========================================================================
// check-new-episodes.js - the weekly "has a new episode aired?" check.
//
// What it does (all it ever does is NOTIFY you - it never changes the guide):
//   1. reads the episode lists named in data/site.yml (episode_sources: Wikipedia's "One Piece season NN" pages)
//   2. finds the newest episode whose air date is today or earlier
//   3. if that is newer than `last_episode` in data/site.yml, opens a GitHub issue:
//        "Episode 1181 aired, update the guide?"
//      (one open issue at a time: if one is already open it is renamed to the newest episode instead)
//   4. if it cannot read ANY episode list (the page was renamed or its layout changed) it FAILS, so the run
//      shows up red in the Actions tab and GitHub emails you, instead of silently saying "nothing new" forever.
//
// Run by hand to try it (changes nothing):   npm run check:episodes
// The GitHub Action (.github/workflows/new-episodes.yml) runs it with --issue every Monday.
// =========================================================================
import { pathToFileURL } from 'node:url';
import { loadSite } from './lib.js';

const DEFAULT_SOURCES = ['https://en.wikipedia.org/wiki/One_Piece_season_22'];
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }; // by the first three letters: January, Jan., Sept ...
export const LABEL = 'new-episode';

const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/**
 * Reads a Wikipedia episode-list page (as HTML text) and returns [{ n, date }] - the episodes it lists and when they air.
 * Wikipedia marks each episode row with id="ep1156" and writes the air date either as 2026-09-27 (hidden machine-readable
 * date) or as "September 27, 2026". Both are understood. Rows without a readable date are left out.
 */
export function parseEpisodes(html) {
  const out = new Map();
  const marks = [...html.matchAll(/\bid="ep(\d{1,5})"/g)];
  marks.forEach((m, i) => {
    const n = Number(m[1]);
    const end = i + 1 < marks.length ? marks[i + 1].index : m.index + 6000;
    // the same id can appear on the row and on its number cell: look from the first mark to the next different episode
    const next = marks.slice(i + 1).find((x) => Number(x[1]) !== n);
    const segment = html.slice(m.index, next ? Math.min(next.index, m.index + 6000) : Math.min(end, m.index + 6000));
    const text = segment.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ');
    let date = /(\d{4})-(\d{2})-(\d{2})/.exec(segment);
    if (date) date = iso(date[1], Number(date[2]), Number(date[3]));
    else {
      const w = /\b([A-Z][a-z]+)\s+(\d{1,2}),\s*(\d{4})\b/.exec(text);
      const month = w && MONTHS[w[1].slice(0, 3).toLowerCase()];
      date = month ? iso(w[3], month, Number(w[2])) : null;
    }
    if (date && !out.has(n)) out.set(n, date);
  });
  return [...out].map(([n, date]) => ({ n, date })).sort((a, b) => a.n - b.n);
}

/** Of the parsed episodes, the ones that have aired by `today` (YYYY-MM-DD). */
export const aired = (episodes, today) => episodes.filter((e) => e.date <= today);

export const issueTitle = (n) => `Episode ${n} aired, update the guide?`;

export function issueBody({ newest, last, first, sources }) {
  const range = newest > last + 1 ? `Episodes ${last + 1}–${newest} have` : `Episode ${newest} has`;
  return [
    `${range} aired (read from ${sources.join(', ')}). The guide says it covers episodes up to ${last}.`,
    '',
    '**To update the guide** (about two minutes, see `docs/UPDATING.md`):',
    '',
    `1. In \`data/site.yml\` change \`last_episode\` to **${newest}** and \`data_updated\` to today's date.`,
    '2. If the studio is back on a regular schedule, also set `airing: airing` there (and remove `resume_year`).',
    '3. If the new episodes start a new saga or change a skip, edit `data/order.yml` too.',
    '4. Commit. The checks run, the site rebuilds and publishes by itself.',
    '',
    '_Opened automatically by the weekly episode check. It only notifies you: nothing was changed._',
    first ? `\n_First episode that was new this week: ${first}._` : '',
  ].join('\n').trim();
}

async function readSource(url, fetchImpl) {
  const res = await fetchImpl(url, { headers: { 'User-Agent': 'one-piece-watch-guide-episode-check (https://github.com/; weekly, notify-only)', Accept: 'text/html' } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.text();
}

/** Looks at every source. Returns { episodes (all that have aired), problems }. Throws only when NOTHING could be read. */
export async function findAired({ sources, today, fetchImpl = fetch }) {
  const all = new Map();
  const problems = [];
  const worked = [];
  for (const url of sources) {
    try {
      const eps = parseEpisodes(await readSource(url, fetchImpl));
      if (!eps.length) { problems.push(`${url}: no episodes found in the page (its layout may have changed)`); continue; }
      worked.push(url);
      for (const e of eps) all.set(e.n, e.date);
    } catch (e) { problems.push(`${url}: ${e.message}`); }
  }
  if (!worked.length) {
    const err = new Error(`Could not read any episode list.\n  ${problems.join('\n  ')}\nThe pages may have been renamed or rebuilt. Update episode_sources in data/site.yml (see docs/UPDATING.md).`);
    err.problems = problems;
    throw err;
  }
  const episodes = aired([...all].map(([n, date]) => ({ n, date })), today).sort((a, b) => a.n - b.n);
  return { episodes, problems, worked };
}

// ---- GitHub: one open "new-episode" issue at a time ------------------------------------------------
async function gh(method, pathPart, body, { repo, token, fetchImpl }) {
  const res = await fetchImpl(`https://api.github.com/repos/${repo}${pathPart}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', 'User-Agent': 'one-piece-watch-guide-episode-check' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok && res.status !== 422) throw new Error(`GitHub ${method} ${pathPart} answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.status === 204 ? null : res.json();
}

/** Opens (or renames) the issue. Returns a sentence saying what happened. */
export async function notify({ newest, last, first, sources, repo, token, fetchImpl = fetch }) {
  const ctx = { repo, token, fetchImpl };
  const title = issueTitle(newest), body = issueBody({ newest, last, first, sources });
  const open = await gh('GET', `/issues?state=open&labels=${LABEL}&per_page=20`, null, ctx);
  const mine = (Array.isArray(open) ? open : []).filter((i) => !i.pull_request);
  const same = mine.find((i) => i.title === title);
  if (same) return `An issue for episode ${newest} is already open (#${same.number}). Nothing to do.`;
  if (mine.length) { // an older notice is still open: bring it up to date instead of opening a second one
    await gh('PATCH', `/issues/${mine[0].number}`, { title, body }, ctx);
    return `Updated the open issue #${mine[0].number} to episode ${newest}.`;
  }
  await gh('POST', '/labels', { name: LABEL, color: 'f4c860', description: 'A new episode has aired' }, ctx); // 422 = exists already: fine
  const made = await gh('POST', '/issues', { title, body, labels: [LABEL] }, ctx);
  return `Opened issue #${made.number}: ${title}`;
}

async function main() {
  const args = process.argv.slice(2);
  const wantIssue = args.includes('--issue');
  const site = loadSite();
  const sources = Array.isArray(site.episode_sources) && site.episode_sources.length ? site.episode_sources : DEFAULT_SOURCES;
  const today = new Date().toISOString().slice(0, 10);
  const last = site.last_episode;

  const { episodes, problems } = await findAired({ sources, today });
  problems.forEach((p) => console.warn(`note: ${p}`));
  const newest = episodes.length ? episodes[episodes.length - 1].n : 0;
  console.log(`The guide covers episodes up to ${last}. The newest aired episode I can see is ${newest || '(none)'} (checked ${today}).`);

  const out = process.env.GITHUB_OUTPUT;
  const write = (k, v) => { if (out) import('node:fs').then((fs) => fs.appendFileSync(out, `${k}=${v}\n`)); };

  if (newest <= last) { console.log('Nothing new. The guide is up to date.'); write('new', 'false'); return; }
  write('new', 'true'); write('newest', String(newest));
  const first = episodes.find((e) => e.n > last)?.n;
  if (!wantIssue) { console.log(`New episodes: ${last + 1}–${newest}. (Dry run: no issue opened. Add --issue to open one.)`); console.log('\n' + issueTitle(newest) + '\n\n' + issueBody({ newest, last, first, sources })); return; }

  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY || site.repo.replace('https://github.com/', '');
  if (!token) throw new Error('GITHUB_TOKEN is missing, so no issue can be opened.');
  console.log(await notify({ newest, last, first, sources, repo, token }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`✗ ${e.message}`); process.exit(1); });
}

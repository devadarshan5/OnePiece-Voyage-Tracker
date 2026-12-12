// Tests for the weekly episode check, using made-up pages shaped like Wikipedia's episode lists.
// (The real Wikipedia page cannot be opened from the build machine, so this is what proves the reader works.)
//   Run:  node tests/check-new-episodes.test.mjs
import { parseEpisodes, aired, findAired, notify, issueTitle, issueBody, LABEL } from '../scripts/check-new-episodes.js';

const failures = [];
let checks = 0;
const expect = (name, cond, detail) => { checks++; if (!cond) failures.push(`${name}${detail ? ` (${detail})` : ''}`); };

// 1. layout with the hidden machine-readable date (what Wikipedia's episode tables contain)
const isoPage = `
<table class="wikitable plainrowheaders wikiepisodetable">
<tr class="vevent module-episode-list-row"><th id="ep1178" scope="row" style="text-align:center;">1178</th><td style="text-align:center;">23</td>
<td class="summary" style="text-align:left;">"A Title"</td><td>Kanji</td><td>September 13, 2026<span style="display:none">(<span class="bday dtstart published updated itvstart">2026-09-13</span>)</span></td><td>1.2</td></tr>
<tr class="vevent module-episode-list-row"><th id="ep1179" scope="row">1179</th><td>24</td><td class="summary">"Gaban vs. the Knights of God"</td><td>x</td><td>September 20, 2026<span style="display:none">(<span class="bday dtstart published updated itvstart">2026-09-20</span>)</span></td><td>TBD</td></tr>
<tr class="vevent module-episode-list-row" id="ep1180"><th id="ep1180" scope="row">1180</th><td>25</td><td class="summary">"Elbaph in Despair"</td><td>x</td><td><span class="bday dtstart published updated itvstart">2026-09-27</span></td><td>TBD</td></tr>
<tr class="vevent module-episode-list-row"><th id="ep1181" scope="row">1181</th><td>26</td><td class="summary">"Next one"</td><td>x</td><td><span class="bday dtstart published updated itvstart">2027-04-05</span></td><td>TBD</td></tr>
</table>`;
const eps = parseEpisodes(isoPage);
expect('reads every episode row', eps.map((e) => e.n).join() === '1178,1179,1180,1181', eps.map((e) => e.n).join());
expect('reads the dates', eps[0].date === '2026-09-13' && eps[2].date === '2026-09-27' && eps[3].date === '2027-04-05');
expect('the same id on the row and the number cell counts once', eps.filter((e) => e.n === 1180).length === 1);
expect('only episodes that have aired count', aired(eps, '2026-12-11').map((e) => e.n).join() === '1178,1179,1180');
expect('an episode airing today counts', aired(eps, '2027-04-05').map((e) => e.n).join() === '1178,1179,1180,1181');
expect('an episode airing tomorrow does not', aired(eps, '2027-04-04').length === 3);

// 2. layout with only written dates
const textPage = `<tr id="ep1200"><th>1200</th><td>"x"</td><td>January 4, 2027</td></tr><tr id="ep1201"><th>1201</th><td>"y"</td><td>Jan&nbsp;11, 2027 and December 1, 2026</td></tr><tr id="ep1202"><th>1202</th><td>"z"</td><td>no date yet</td></tr>`;
const t = parseEpisodes(textPage);
expect('written dates are understood', t.length === 2 && t[0].n === 1200 && t[0].date === '2027-01-04', JSON.stringify(t));
expect('rows without a date are left out', !t.some((e) => e.n === 1202));
expect('a page with no episode rows gives nothing', parseEpisodes('<html><body><h1>Not found</h1></body></html>').length === 0);
expect('a huge page with 1500 rows is fine', parseEpisodes(Array.from({ length: 1500 }, (_, i) => `<tr id="ep${i + 1}"><td>2020-01-01</td></tr>`).join('')).length === 1500);

// 3. several sources, one missing: still works. All missing: fails loudly.
const fakeFetch = (map) => async (u) => (map[u] === undefined ? { ok: false, status: 404, text: async () => '' } : { ok: true, status: 200, text: async () => map[u] });
const ok = await findAired({ sources: ['https://a/s22', 'https://a/s23'], today: '2026-12-11', fetchImpl: fakeFetch({ 'https://a/s22': isoPage }) });
expect('a source that does not exist (yet) is skipped with a note', ok.episodes.length === 3 && ok.problems.length === 1 && /404/.test(ok.problems[0]));
let failed = null;
try { await findAired({ sources: ['https://a/s22'], today: '2026-12-11', fetchImpl: fakeFetch({ 'https://a/s22': '<html>redesigned</html>' }) }); } catch (e) { failed = e; }
expect('a page with no readable episodes makes the check fail loudly', failed && /Could not read any episode list/.test(failed.message), failed && failed.message);
failed = null;
try { await findAired({ sources: ['https://a/s22'], today: '2026-12-11', fetchImpl: fakeFetch({}) }); } catch (e) { failed = e; }
expect('an unreachable page makes the check fail loudly', failed && /404/.test(failed.message));

// 4. the issue: title, text, no duplicates
expect('issue title is the one asked for', issueTitle(1181) === 'Episode 1181 aired, update the guide?');
expect('issue text names the file to change and the episode', /last_episode/.test(issueBody({ newest: 1181, last: 1180, sources: ['x'] })) && /\*\*1181\*\*/.test(issueBody({ newest: 1181, last: 1180, sources: ['x'] })));
expect('issue text says "Episodes a–b" for several', /Episodes 1181–1183 have/.test(issueBody({ newest: 1183, last: 1180, sources: ['x'] })));

function fakeGitHub(existing = []) {
  const calls = [];
  const f = async (url, opt = {}) => {
    const method = opt.method || 'GET';
    calls.push(`${method} ${url.replace('https://api.github.com/repos/o/r', '')}`);
    if (opt.body) f.bodies.push(JSON.parse(opt.body));
    const json = (code, data) => ({ ok: code < 300, status: code, json: async () => data, text: async () => JSON.stringify(data) });
    if (method === 'GET') return json(200, existing);
    if (url.endsWith('/labels')) return json(422, { message: 'already exists' });
    if (method === 'POST') return json(201, { number: 7 });
    return json(200, {});
  };
  f.calls = calls;
  f.bodies = [];
  return f;
}
let gh = fakeGitHub();
let msg = await notify({ newest: 1181, last: 1180, sources: ['x'], repo: 'o/r', token: 't', fetchImpl: gh });
expect('opens an issue when none is open', /Opened issue #7/.test(msg) && gh.calls.some((c) => c.startsWith('POST') && c.endsWith('/issues')), gh.calls.join(' | '));
expect('the issue is labelled', gh.bodies.some((b) => Array.isArray(b.labels) && b.labels.includes(LABEL) && b.title === issueTitle(1181)), JSON.stringify(gh.bodies));
gh = fakeGitHub([{ number: 3, title: issueTitle(1181) }]);
msg = await notify({ newest: 1181, last: 1180, sources: ['x'], repo: 'o/r', token: 't', fetchImpl: gh });
expect('does not open a second issue for the same episode', /already open/.test(msg) && !gh.calls.some((c) => c.startsWith('POST')));
gh = fakeGitHub([{ number: 3, title: issueTitle(1181) }]);
msg = await notify({ newest: 1182, last: 1180, sources: ['x'], repo: 'o/r', token: 't', fetchImpl: gh });
expect('renames the open issue when a newer episode airs', /Updated the open issue #3/.test(msg) && gh.calls.some((c) => c.startsWith('PATCH')) && !gh.calls.some((c) => c.startsWith('POST')), gh.calls.join(' | '));
gh = fakeGitHub([{ number: 5, title: 'a pull request', pull_request: {} }]);
msg = await notify({ newest: 1181, last: 1180, sources: ['x'], repo: 'o/r', token: 't', fetchImpl: gh });
expect('pull requests are not mistaken for the notice', /Opened issue/.test(msg));
expect('the label name is stable', LABEL === 'new-episode');

if (failures.length) { console.log(failures.map((f) => `  ✗ ${f}`).join('\n')); console.log(`\n${failures.length} of ${checks} episode-check tests failed.`); process.exit(1); }
console.log(`All ${checks} episode-check tests passed.`);

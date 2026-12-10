// build-readme.js - writes ORDER.md, a plain-text version of the whole guide (handy on GitHub).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, buildModel, rng, epsLabel, GROUPS, isSkip } from './lib.js';

const model = buildModel();
const { items, byId, pages, warnings, sagaIdx } = model;
const out = [];

out.push(
  '# One Piece Watch Order',
  '',
  '> Generated from [`data/order.yml`](data/order.yml) by `npm run build:readme`. Edit the data files, not this page.',
  '> For the interactive version with progress tracking, run `npm run build` and open `dist/index.html`.',
  '',
  '**Skip** lines tell you what to leave out for now and where you pick it up again. Anything marked *optional* can be skipped.',
  '',
  '<details><summary><b>Spoiler warnings: openings to skip on a first watch</b></summary>',
  '',
  '| Opening | Skip on episodes | Safe again from | Why |',
  '|---|---|---|---|',
  ...warnings.map((o) => `| ${o.opening}${o.version ? ` (v${o.version})` : ''} | ${o.skip_from}–${o.skip_to} | ${o.skip_to + 1} | ${o.note} |`),
  '',
  '</details>',
  '',
);

function lines(it, fromSaga) {
  const l = [];
  const link = (id) => {
    const t = byId[id];
    return t ? `*${t.title ?? epsLabel(t.from, t.to)}*` : id;
  };
  if (it.kind === 'run') {
    const label = it.title ?? epsLabel(it.from, it.to);
    l.push(`- [ ] **${label}**${it.count ? ` (${it.count} episode${it.count === 1 ? '' : 's'})` : ''}`);
    for (const o of it.openings ?? []) l.push(`  - ⚠ Skip opening ${o.opening}${o.version ? ` (version ${o.version})` : ''} on episodes ${rng(o.from, o.to)}: ${o.note}`);
    if (it.notes) l.push(`  - ${it.notes}`);
    return l;
  }
  if (isSkip(it)) l.push(`- **Skip:** ${it.title.replace(/^Skip /, '')} → watch later: ${link(it.watch_later_at)}`);
  else if (it.type === 'cover_story') l.push(`- [ ] **${it.title}** · [read ↗](${it.link})`);
  else l.push(`- [ ] **${it.title}**${it.required === false ? ' *(optional)*' : ''}`);
  if (it.notes) l.push(`  - ${it.notes}`);
  if (it.spoiler_note) l.push(`  - <details><summary>⚠ Spoiler note (${it.spoiler})</summary>${it.spoiler_note}</details>`);
  if (it.alt_placement) l.push(`  - Alternative placement: after episode ${it.alt_placement.after_episode}. ${it.alt_placement.note ?? ''}`.trimEnd());
  return l;
}

for (const page of pages) {
  out.push(`## ${page.index + 1}. ${page.name} (episodes ${page.range})`, '');
  const steps = page.steps;
  for (let i = 0; i < steps.length; ) {
    const it = steps[i];
    if (it.kind === 'entry' && it.group) {
      const grp = [];
      let j = i;
      while (j < steps.length && steps[j].kind === 'entry' && steps[j].group === it.group) grp.push(steps[j++]);
      const meta = GROUPS[it.group] ?? { title: it.group, note: '' };
      out.push('<details>', `<summary><b>${meta.title}</b> (${grp.length} steps)${meta.note ? ` — ${meta.note}` : ''}</summary>`, '', ...grp.flatMap((g) => lines(g)), '', '</details>', '');
      i = j;
    } else {
      out.push(...lines(it));
      i++;
    }
  }
  out.push('');
}

fs.writeFileSync(path.join(ROOT, 'ORDER.md'), out.join('\n'));
console.log(`✓ ORDER.md written (${items.length} steps in ${pages.length} sagas)`);

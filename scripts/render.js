// =========================================================================
// render.js - turns the model (from lib.js) into HTML text.
//   renderIndex(model, I, langs)         the home page: hero, "where am I?", the grand chart
//   renderSaga(model, page, I, langs)    one page per saga: banner, filters, the voyage of steps
//   buildDataJs(model, I, langs)         assets/data*.js - the small data file the page scripts read
// `I` is the language helper from i18n.js (I.t('key') gives a text in the page's language);
// `langs` is the list from data/languages.yml (for the language menu).
// Everything here is plain string-building so you can follow it top to bottom.
// =========================================================================
import { counts, isSkip, isOptional, categoryOf } from './lib.js';
import { scene, emblem, allEmblems, compass, shipIcon } from './art.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Where a language's pages live: English at the top of dist/, the others in dist/<code>/. */
export const dirOf = (code) => (code === 'en' ? '' : `${code}/`);
export const dataFile = (code) => (code === 'en' ? 'data.js' : `data.${code}.js`);

// -------------------------------------------------------------------------
// 1. THE FRAME SHARED BY EVERY PAGE (head, top bar, drawer, scripts)
// -------------------------------------------------------------------------
const ICON = {
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 0 1 0 6"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.4 3.6 3.4 14.4 0 18M12 3c-3.4 3.6-3.4 14.4 0 18"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  brand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 4.5l2.6 7.5L12 19.5 9.4 12z" fill="currentColor" fill-opacity=".25"/></svg>',
};

/** The globe button + dropdown that links to this same page in every language. */
function langMenu(I, langs, file) {
  const base = I.isEnglish ? '' : '../';
  const items = langs.map((l) => {
    const here = l.code === I.code;
    const href = here ? file : `${base}${dirOf(l.code)}${file}`;
    return `<li><a href="${href}" lang="${esc(l.html)}" hreflang="${esc(l.html)}" data-lang-link="${esc(l.code)}"${here ? ' aria-current="true"' : ''}>${esc(l.native)}</a></li>`;
  }).join('');
  return `<details class="lang" id="langMenu"><summary class="tb-btn" aria-label="${esc(I.t('lang_menu_title'))}" title="${esc(I.t('nav_language'))}">${ICON.globe}<span class="lbl">${esc(I.meta.native)}</span></summary><ul class="lang-menu">${items}</ul></details>`;
}

function layout({ I, langs, file, title, description, bodyAttrs, main, model }) {
  const base = I.isEnglish ? '' : '../';
  const extraFont = I.meta.fonts ? `&family=${I.meta.fonts}` : ''; // e.g. Tamil needs its own font
  return `<!doctype html>
<html lang="${esc(I.meta.html)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#07131f">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Crimson+Pro:ital,wght@0,400;0,600;0,700;1,400&family=Pirata+One${extraFont}&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${base}assets/style.css">
</head>
<body ${bodyAttrs} data-lang="${esc(I.code)}">
<div class="grain" aria-hidden="true"></div>
<div class="wipe" id="wipe" aria-hidden="true"></div>

<header class="topbar">
  <a class="brand" href="index.html">${ICON.brand}<span>${esc(I.t('brand_a'))} <b>${esc(I.t('brand_b'))}</b></span></a>
  <nav class="top-actions" aria-label="${esc(I.t('nav_label'))}">
    <button type="button" class="tb-btn" data-open-drawer="chart">${ICON.chart}<span class="lbl">${esc(I.t('nav_chart'))}</span></button>
    <button type="button" class="tb-btn" data-open-drawer="warnings">${ICON.warn}<span class="lbl">${esc(I.t('nav_warnings'))}</span><span class="count">${model.warnings.length}</span></button>
    <button type="button" class="tb-btn" id="soundToggle" aria-pressed="false">${ICON.sound}<span class="lbl">${esc(I.t('sound_off'))}</span></button>
    ${langMenu(I, langs, file)}
  </nav>
</header>

${main}

<footer class="signature">${esc(I.t('footer'))}</footer>

<div class="drawer-scrim" id="drawerScrim" hidden></div>
<aside class="drawer" id="drawer" aria-hidden="true" aria-label="${esc(I.t('nav_label'))}" tabindex="-1">
  <div class="drawer-head">
    <div class="tabs" role="tablist">
      <button type="button" class="tab" role="tab" data-tab="chart" aria-selected="true">${esc(I.t('nav_chart'))}</button>
      <button type="button" class="tab" role="tab" data-tab="warnings" aria-selected="false">${esc(I.t('nav_warnings'))}</button>
    </div>
    <button type="button" class="drawer-close" aria-label="${esc(I.t('drawer_close'))}">&times;</button>
  </div>
  <div class="drawer-body" data-panel="chart"></div>
  <div class="drawer-body" data-panel="warnings" hidden></div>
</aside>
<div class="toast" id="toast" role="status" aria-live="polite"></div>

<script src="${base}assets/${dataFile(I.code)}"></script>
<script src="${base}assets/app.js"></script>
</body>
</html>
`;
}

// -------------------------------------------------------------------------
// 2. HOME PAGE
// -------------------------------------------------------------------------
export function renderIndex(model, I, langs) {
  const first = model.pages[0];
  const islands = model.pages.map((p, i) => {
    const range = I.t('episodes_range', { range: I.rangeText(p.from, p.to) });
    return `
      <li>
        <a class="island" href="${p.file}" data-saga-idx="${i}">
          <div class="island-art">${scene(p, { W: 720, H: 300 })}</div>
          <div class="island-body">
            ${emblem(p.motif)}
            <div class="island-num">${esc(I.t('saga_n_of', { n: i + 1, total: model.pages.length }))}</div>
            <h3 data-fog-label data-real="${esc(p.name)}">${esc(p.name)}</h3>
            <div class="range" data-fog-label data-real="${esc(range)}">${esc(range)}</div>
            <div class="meter" data-saga-progress="${i}"><i></i></div>
            <div class="count" data-saga-count="${i}">${esc(I.t('steps_count', { done: 0, total: p.total }))}</div>
          </div>
        </a>
      </li>`;
  }).join('');

  const main = `
<main class="wrap">
  <section class="hero">
    <div>
      <p class="eyebrow rise" style="--i:0">${esc(I.t('home_eyebrow'))}</p>
      <h1 class="rise" style="--i:1">${esc(I.t('brand_a'))}<br><span>${esc(I.t('brand_b'))}</span></h1>
      <p class="lede rise" style="--i:2">${esc(I.t('home_lede'))}</p>
      <div class="cta-row rise" style="--i:3">
        <a class="btn btn-primary" id="continueBtn" href="${first.file}"><span class="lbl">${esc(I.t('cta_start'))}</span>${ICON.arrow}</a>
        <a class="btn btn-ghost" href="#chart">${esc(I.t('cta_chart'))}</a>
      </div>
      <p class="where-hint rise" style="--i:4" id="continueNote"></p>
    </div>
    <div class="hero-compass rise" style="--i:2">${compass()}</div>
  </section>

  <section class="panel where" aria-labelledby="whereH">
    <h2 id="whereH">${esc(I.t('where_title'))}</h2>
    <form id="whereForm">
      <label for="ep">${esc(I.t('where_label'))}</label>
      <input id="ep" type="number" min="1" inputmode="numeric" placeholder="${esc(I.t('where_placeholder'))}">
      <button type="submit" class="btn btn-primary btn-sm">${esc(I.t('where_button'))}</button>
    </form>
    <div class="where-out" id="whereOut" hidden aria-live="polite"></div>
  </section>

  <section class="how" aria-label="${esc(I.t('nav_label'))}">
    ${[1, 2, 3].map((n) => `<div class="panel"><h3>${esc(I.t(`how_${n}_title`))}</h3><p>${esc(I.t(`how_${n}_text`))}</p></div>`).join('\n    ')}
  </section>

  <section class="chart" id="chart" aria-labelledby="chartH">
    <div class="chart-head">
      <h2 id="chartH">${esc(I.t('chart_title'))}</h2>
      <p>${esc(I.t('chart_intro'))} <button type="button" class="linkbtn" id="revealBtn">${esc(I.t('chart_reveal'))}</button></p>
      <div class="meter" data-total-progress style="margin-top:12px;max-width:420px"><i></i></div>
      <p style="font-size:16px;margin-top:4px"><span data-total-count></span> · <button type="button" class="linkbtn" id="resetBtn">${esc(I.t('chart_reset'))}</button></p>
    </div>
    <div class="route-wrap" id="routeWrap">
      <svg class="route" id="routeSvg" aria-hidden="true"><path class="route-base" id="routeBase"/><path class="route-done" id="routeDone"/></svg>
      <ol class="islands">${islands}
      </ol>
    </div>
  </section>
</main>`;

  return layout({
    I, langs, file: 'index.html',
    title: I.t('title_home'),
    description: I.t('meta_home'),
    bodyAttrs: 'class="page-home" data-page="home"',
    main, model,
  });
}

// -------------------------------------------------------------------------
// 3. SAGA PAGE
// -------------------------------------------------------------------------
function warnBanner(I, o) {
  const line = I.h(o.version ? 'warn_line_v' : 'warn_line', { opening: o.opening, version: o.version, range: I.rangeText(o.from, o.to) });
  return `<div class="warn sev-${esc(o.severity)}"><span class="warn-flag">${esc(I.t('warn_flag'))}</span> ${line} <span class="warn-note">${esc(I.openingNote(o))}</span> <button type="button" class="linkbtn" data-open-warnings>${esc(I.t('warn_all'))}</button></div>`;
}

function link(model, I, page, id) {
  const t = model.byId[id];
  return t ? `<a href="${model.hrefTo(page.id, id)}">${esc(I.title(t))}</a>` : '';
}

function stepHTML(model, I, page, it) {
  const cat = categoryOf(it);
  const kind = it.kind === 'run' ? 'run' : it.type;
  const opt = isOptional(it);
  const attrs = `id="${esc(it.id)}" class="step k-${kind}" data-kind="${kind}" data-cat="${cat}" data-optional="${opt ? 1 : 0}"`;
  const notes = I.notes(it);
  let body;

  if (it.kind === 'run') {
    body = `<div class="top"><div><div class="tags"><span class="tag">${esc(I.t('tag_episodes'))}</span></div><h3>${esc(I.title(it))}</h3>${it.count ? `<div class="sub">${esc(I.tn('count_episodes', it.count))}</div>` : ''}</div>
      <label class="chk"><input type="checkbox" data-done="${esc(it.id)}"> ${esc(it.to === 'present' ? I.t('caught_up') : I.t('watched_through', { n: it.to }))}</label></div>
      ${notes ? `<p class="n">${esc(notes)}</p>` : ''}
      ${(it.openings ?? []).map((o) => warnBanner(I, o)).join('')}`;
  } else if (isSkip(it)) {
    body = `<div class="tags"><span class="tag">${esc(I.t('tag_skip'))}</span></div><h3>${esc(I.title(it))}</h3>
      ${notes ? `<p class="n">${esc(notes)}</p>` : ''}
      <p class="n">${I.h('pick_up', { link_html: link(model, I, page, it.watch_later_at) })}</p>`;
  } else {
    const tags = [`<span class="tag">${esc(I.t(`type_${it.type}`))}</span>`];
    if (it.part) tags.push(`<span class="tag opt">${esc(I.t('tag_part', { n: it.part }))}</span>`);
    if (opt) tags.push(`<span class="tag opt">${esc(I.t('tag_optional'))}</span>`);
    if (it.spoiler && it.spoiler !== 'none') tags.push(`<span class="tag sp-${esc(it.spoiler)}">${esc(I.t('tag_spoiler', { level: I.t(`level_${it.spoiler}`) }))}</span>`);
    const verb = it.type === 'cover_story' || it.type === 'light_novel' ? 'verb_read' : 'verb_watched';
    const rewatchOf = it.rewatch_of ? [].concat(it.rewatch_of) : [];
    const spoiler = I.spoilerNote(it);
    let alt = '';
    if (it.alt_placement) {
      const n = it.alt_placement.after_episode;
      const run = model.runContaining(n);
      const text = esc(I.t('alt_after', { n }));
      const where = run ? `<a href="${model.hrefTo(page.id, run.id)}">${text}</a>` : text;
      alt = `<p class="alt">${I.h('alt_line', { where_html: where, note: I.altNote(it) ?? '' })}</p>`;
    }
    body = `<div class="top"><div><div class="tags">${tags.join('')}</div><h3>${esc(I.title(it))}</h3></div>
      <label class="chk"><input type="checkbox" data-done="${esc(it.id)}"> ${esc(I.t(verb))}</label></div>
      ${notes ? `<p class="n">${esc(notes)}</p>` : ''}
      ${spoiler ? `<div class="spoiler"><button type="button" class="linkbtn" data-reveal>${esc(I.t('spoiler_show'))}</button><p class="sp-body" hidden>${esc(spoiler)}</p></div>` : ''}
      ${it.link ? `<a class="cta" href="${esc(it.link)}" target="_blank" rel="noopener noreferrer">${esc(I.t('open_cover'))}</a>` : ''}
      ${rewatchOf.length ? `<p class="n">${I.h('pays_off', { links_html: rewatchOf.map((id) => link(model, I, page, id)).join(' · ') })}</p>` : ''}
      ${alt}`;
  }
  return `<li ${attrs}><div class="card">${body}</div></li>`;
}

function voyageHTML(model, I, page) {
  const out = [];
  const steps = page.steps;
  for (let i = 0; i < steps.length; ) {
    const it = steps[i];
    if (it.kind === 'entry' && it.group) {
      const grp = [];
      let j = i;
      while (j < steps.length && steps[j].kind === 'entry' && steps[j].group === it.group) grp.push(steps[j++]);
      const meta = I.group(it.group);
      out.push(`<li class="step-group"><details class="group" data-group="${esc(it.group)}"><summary>${esc(meta.title)} · ${esc(I.tn('group_steps', grp.length))}${meta.note ? `<span class="g-note">${esc(meta.note)}</span>` : ''}</summary><ol class="voyage">${grp.map((g) => stepHTML(model, I, page, g)).join('')}</ol></details></li>`);
      i = j;
    } else {
      out.push(stepHTML(model, I, page, it));
      i++;
    }
  }
  return out.join('\n');
}

export function renderSaga(model, page, I, langs) {
  const n = model.pages.length;
  const prev = model.pages[page.index - 1];
  const next = model.pages[page.index + 1];

  // little summary pills under the saga name
  const t = page.tally;
  const pills = [I.t('episodes_range', { range: I.rangeText(page.from, page.to) })];
  if (t.movie) pills.push(I.tn('pill_movies', t.movie));
  const sp = (t.special ?? 0) + (t.ova ?? 0) + (t.short ?? 0);
  if (sp) pills.push(I.tn('pill_specials', sp));
  if (t.cover_story) pills.push(I.tn('pill_covers', t.cover_story));

  // spoiler warnings that fall on this page
  const warns = page.steps.filter((s) => s.kind === 'run').flatMap((r) => (r.openings ?? []).map((o) => ({ ...o, run: r.id })));
  const warnBox = warns.length ? `
  <section class="panel warnbox" aria-labelledby="warnH">
    <h2 id="warnH">${esc(I.t('warnbox_title'))}</h2>
    <ul>${warns.map((o) => `<li><a href="#${o.run}">${esc(I.t(o.version ? 'warnbox_item_v' : 'warnbox_item', { opening: o.opening, version: o.version, range: I.rangeText(o.from, o.to) }))}</a></li>`).join('')}</ul>
  </section>` : '';

  // filter chips (only the ones that make sense for this page)
  const cats = new Set(page.steps.map(categoryOf));
  const chips = ['eps', 'movie', 'spec', 'cover', 'extra']
    .filter((k) => cats.has(k)).map((k) => `<button type="button" class="chip" data-f="${k}" aria-pressed="true">${esc(I.t(`chip_${k}`))}</button>`);
  if (page.steps.some(isOptional)) chips.push(`<button type="button" class="chip" data-f="optional" aria-pressed="true">${esc(I.t('chip_optional'))}</button>`);
  chips.push(`<button type="button" class="chip" data-f="hideDone" aria-pressed="false">${esc(I.t('chip_hide_done'))}</button>`);
  if (page.steps.some((s) => s.spoiler_note)) chips.push(`<button type="button" class="chip" data-f="spoilers" aria-pressed="false">${esc(I.t('chip_spoilers'))}</button>`);

  const navLink = (p, dir) => `<a ${dir === 'next' ? 'class="next" ' : ''}href="${p.file}" data-saga-idx="${p.index}"><small>${esc(I.t(dir === 'next' ? 'nav_next' : 'nav_prev'))}</small><span class="name" data-fog-label data-real="${esc(p.name)}">${esc(p.name)}</span></a>`;

  const main = `
<div class="wrap">
  <header class="saga-hero">
    <div class="banner">
      ${scene(page)}
      <div class="banner-text">
        <p class="crumbs"><a href="index.html#chart">${esc(I.t('crumbs_chart'))}</a> › ${esc(I.t('saga_n_of', { n: page.index + 1, total: n }))}</p>
        <h1>${emblem(page.motif)}<span>${esc(page.name)}</span></h1>
        <div class="pills">${pills.map((p) => `<span class="pill">${esc(p)}</span>`).join('')}</div>
      </div>
    </div>
  </header>

  <div class="strip">
    <div class="strip-row">
      <div class="meter" data-saga-progress="${page.index}"><i></i></div>
      <small data-saga-count="${page.index}">${esc(I.t('steps_count', { done: 0, total: page.total }))}</small>
      <button type="button" class="btn btn-ghost btn-sm" id="jumpNext">${esc(I.t('jump_next'))}</button>
    </div>
  </div>
  ${warnBox}
  <section class="panel filters" aria-labelledby="filtH">
    <h2 id="filtH">${esc(I.t('filters_title'))}</h2>
    <div class="chips" id="filters">${chips.join('')}</div>
  </section>

  <main>
    <div class="voyage-wrap" id="voyageWrap">
      <div class="spine"><i id="spineFill"></i></div>
      <div class="ship" id="ship">${shipIcon()}</div>
      <ol class="voyage">
${voyageHTML(model, I, page)}
      </ol>
    </div>
  </main>

  <nav class="saga-nav" aria-label="${esc(I.t('nav_other'))}">
    ${prev ? navLink(prev, 'prev') : ''}
    ${next ? navLink(next, 'next') : ''}
  </nav>
</div>`;

  return layout({
    I, langs, file: page.file,
    title: I.t('title_saga', { name: page.name }),
    description: I.t('meta_saga', { name: page.name, range: I.rangeText(page.from, page.to) }),
    bodyAttrs: `class="page-saga" data-page="saga" data-saga="${page.id}" data-saga-index="${page.index}"`,
    main, model,
  });
}

// -------------------------------------------------------------------------
// 4. data.js - everything the page scripts need, in one small file per language
// -------------------------------------------------------------------------
export function buildDataJs(model, I, langs) {
  const sagas = model.pages.map((p) => ({
    id: p.id, file: p.file, name: p.name, from: p.from, to: p.to, range: I.rangeText(p.from, p.to), motif: p.motif, total: p.total,
  }));
  const steps = model.items.map((it) => {
    const s = {
      id: it.id, saga: model.sagaIdx[it.saga], kind: it.kind === 'run' ? 'run' : it.type,
      req: counts(it), label: I.title(it),
    };
    if (it.kind === 'run') {
      s.from = it.from; s.to = it.to;
      if (it.openings?.length) s.warns = it.openings.map((o) => ({ opening: o.opening, from: o.from, to: o.to }));
    }
    if (it.type === 'skip') { s.eps = it.skip_episodes; s.later = it.watch_later_at; }
    else if (it.type === 'episodes' || it.type === 'rewatch') s.eps = it.episodes;
    return s;
  });
  const openings = model.warnings.map((o) => ({
    opening: o.opening, version: o.version ?? null, from: o.skip_from, to: o.skip_to,
    severity: o.severity ?? 'minor', note: I.openingNote(o) ?? '',
    saga: o.saga ? model.sagaIdx[o.saga] : null, target: o.target, file: o.saga ? `${o.saga}.html` : null,
  }));
  const langList = langs.map((l) => ({ code: l.code, native: l.native, dir: dirOf(l.code) }));
  const json = JSON.stringify({ lang: I.code, langs: langList, ui: I.ui, sagas, steps, openings, emblems: allEmblems() })
    .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `/* GENERATED by scripts/build-site.js - do not edit. Change data/*.yml and rebuild. */\nwindow.OPG_DATA = ${json};\n`;
}

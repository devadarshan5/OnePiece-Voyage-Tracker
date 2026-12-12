// =========================================================================
// render.js - turns the model (from lib.js) into HTML text.
//   renderIndex(model, I, langs)         the home page: hero, "where am I?", the grand chart
//   renderSaga(model, page, I, langs)    one page per saga: banner, filters, the voyage of steps
//   buildDataJs(model, I, langs)         assets/data*.js - the small data file the page scripts read
// `I` is the language helper from i18n.js (I.t('key') gives a text in the page's language);
// `langs` is the list from data/languages.yml (for the language menu).
// Everything here is plain string-building so you can follow it top to bottom.
// =========================================================================
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, counts, isSkip, isOptional, categoryOf, stepCode } from './lib.js';
import { scene, emblem, allEmblems, compass, shipIcon } from './art.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Where a language's pages live: English at the top of dist/, the others in dist/<code>/. */
export const dirOf = (code) => (code === 'en' ? '' : `${code}/`);
export const dataFile = (code) => (code === 'en' ? 'data.js' : `data.${code}.js`);

/** The full web address of a page (used by link previews and search engines). The home page is the folder itself. */
export const pageUrl = (site, code, file) => `${site.url}${dirOf(code)}${file === 'index.html' ? '' : file}`;
/** The picture shown when the link is shared (Discord, WhatsApp, X ...). */
export const SOCIAL_IMAGE = { file: 'og.jpg', type: 'image/jpeg', width: 1200, height: 630 };

/** The prefilled GitHub issue behind "Suggest a correction". Written in English, for the person who maintains the guide. */
export function correctionUrl(site, I, langs, file, pageLabel) {
  const abs = pageUrl(site, I.code, file);
  const title = `Correction (${I.code}): ${pageLabel}`;
  const body = [
    `**Page:** ${abs}`,
    `**Language:** ${I.meta.native} (${I.code})`,
    '',
    '**What is wrong?**',
    '(Write what you saw. A screenshot or the exact words help.)',
    '',
    '**What should it say instead?**',
    '',
  ].join('\n');
  return `${site.repo}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

/** Everything in <head> that is about icons, link previews and search engines. */
function shareTags({ I, langs, file, title, description, site }) {
  const base = I.isEnglish ? '' : '../';
  const url = pageUrl(site, I.code, file);
  const image = `${site.url}assets/${SOCIAL_IMAGE.file}`;
  const alternates = langs.map((l) => `<link rel="alternate" hreflang="${esc(l.html)}" href="${esc(pageUrl(site, l.code, file))}">`);
  alternates.push(`<link rel="alternate" hreflang="x-default" href="${esc(pageUrl(site, 'en', file))}">`);
  const otherLocales = langs.filter((l) => l.code !== I.code && l.locale).map((l) => `<meta property="og:locale:alternate" content="${esc(l.locale)}">`);
  return `<link rel="icon" type="image/png" sizes="32x32" href="${base}assets/favicon-32.png">
<link rel="icon" type="image/png" sizes="192x192" href="${base}assets/icon-192.png">
<link rel="apple-touch-icon" href="${base}assets/apple-touch-icon.png">
<link rel="canonical" href="${esc(url)}">
${alternates.join('\n')}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(I.t('title_home'))}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:locale" content="${esc(I.meta.locale ?? I.meta.html)}">
${otherLocales.join('\n')}
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:type" content="${SOCIAL_IMAGE.type}">
<meta property="og:image:width" content="${SOCIAL_IMAGE.width}">
<meta property="og:image:height" content="${SOCIAL_IMAGE.height}">
<meta property="og:image:alt" content="${esc(I.t('og_image_alt'))}">
<meta name="twitter:card" content="summary_large_image">`;
}

/** "Version 1.1.0 · Updated 10 December 2026 · Covers episodes up to 1180" and the correction link. */
function footerHTML({ I, langs, file, pageLabel, site }) {
  const date = new Intl.DateTimeFormat(I.meta.html, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${site.data_updated}T00:00:00Z`));
  const meta = I.t('footer_meta', { version: site.version, date, episode: site.last_episode });
  const fix = correctionUrl(site, I, langs, file, pageLabel);
  return `<footer class="signature">
  <p>${esc(I.t('footer'))}</p>
  <p class="sig-meta"><span>${esc(meta)}</span> <a class="fix-link" href="${esc(fix)}" target="_blank" rel="noopener noreferrer">${esc(I.t('suggest_fix'))}</a><a class="foot-link" href="print.html">${esc(I.t('set_print'))}</a></p>
</footer>`;
}

// -------------------------------------------------------------------------
// 1. THE FRAME SHARED BY EVERY PAGE (head, top bar, drawer, scripts)
// -------------------------------------------------------------------------
const ICON = {
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 0 1 0 6"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.4 3.6 3.4 14.4 0 18M12 3c-3.4 3.6-3.4 14.4 0 18"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.5 7.4l2.1 1.2M17.4 15.4l2.1 1.2M4.5 16.6l2.1-1.2M17.4 8.6l2.1-1.2"/></svg>',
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
  return `<details class="lang" id="langMenu"><summary class="tb-btn" aria-label="${esc(I.meta.native)} – ${esc(I.t('lang_menu_title'))}" title="${esc(I.t('nav_language'))}">${ICON.globe}<span class="lbl">${esc(I.meta.native)}</span></summary><ul class="lang-menu">${items}</ul></details>`;
}


/** Runs before the page is painted: sets the theme (dark / light) and the motion setting, so there is no flash. */
export const HEAD_SCRIPT = `<script>(function(){try{var d=document.documentElement,s=JSON.parse(localStorage.getItem('opg:v2')||'{}'),m=function(q){return !!(window.matchMedia&&matchMedia(q).matches)},t=s.theme||'dark';if(t==='auto')t=m('(prefers-color-scheme: light)')?'light':'dark';d.setAttribute('data-theme',t);d.setAttribute('data-motion',(s.motion==='reduce'||m('(prefers-reduced-motion: reduce)'))?'reduce':'full');if(t==='light'){var c=document.querySelector('meta[name=theme-color]');if(c)c.setAttribute('content','#f6efdd')}}catch(e){}})();</script>`;

const switchRow = (I, key, label, hint) => `<div class="set-row">
      <div class="set-text"><span id="lbl-${key}">${esc(label)}</span>${hint ? `<small>${esc(hint)}</small>` : ''}</div>
      <button type="button" class="switch" role="switch" aria-checked="false" aria-labelledby="lbl-${key}" data-setting="${key}"><span class="knob"></span><span class="state" data-on="${esc(I.t('toggle_on'))}" data-off="${esc(I.t('toggle_off'))}">${esc(I.t('toggle_off'))}</span></button>
    </div>`;

/** The Settings tab of the drawer: everything you can change, in one place. */
function settingsPanel(I, langs, file) {
  const base = I.isEnglish ? '' : '../';
  const langItems = langs.map((l) => {
    const here = l.code === I.code;
    const href = here ? file : `${base}${dirOf(l.code)}${file}`;
    return `<li><a href="${href}" lang="${esc(l.html)}" hreflang="${esc(l.html)}" data-lang-link="${esc(l.code)}"${here ? ' aria-current="true"' : ''}>${esc(l.native)}</a></li>`;
  }).join('');
  const seg = ['auto', 'dark', 'light'].map((k) => `<button type="button" role="radio" aria-checked="false" data-theme-set="${k}">${esc(I.t(`theme_${k}`))}</button>`).join('');
  const printHref = 'print.html';
  return `<div class="drawer-body" id="panel-settings" role="tabpanel" aria-labelledby="tab-settings" data-panel="settings" hidden>
  <section class="set-group" aria-labelledby="setLang">
    <h3 id="setLang">${esc(I.t('set_language'))}</h3>
    <ul class="set-langs">${langItems}</ul>
  </section>
  <section class="set-group" aria-labelledby="setLook">
    <h3 id="setLook">${esc(I.t('set_appearance'))}</h3>
    <div class="set-row"><div class="set-text"><span id="lbl-theme">${esc(I.t('set_theme'))}</span></div><div class="seg" role="radiogroup" aria-labelledby="lbl-theme">${seg}</div></div>
    ${switchRow(I, 'motion', I.t('set_motion'), I.t('set_motion_hint'))}
    ${switchRow(I, 'sound', I.t('set_sound'))}
    ${switchRow(I, 'fog', I.t('set_fog'), I.t('set_fog_hint'))}
  </section>
  <section class="set-group" aria-labelledby="setBackup">
    <h3 id="setBackup">${esc(I.t('set_backup'))}</h3>
    <p class="set-hint">${esc(I.t('backup_hint'))}</p>
    <div class="set-acts">
      <button type="button" class="btn btn-ghost btn-sm" data-act="export">${esc(I.t('backup_export'))}</button>
      <button type="button" class="btn btn-ghost btn-sm" data-act="import">${esc(I.t('backup_import'))}</button>
      <button type="button" class="btn btn-ghost btn-sm" data-act="share">${esc(I.t('backup_share'))}</button>
    </div>
    <input type="file" id="importFile" accept=".json,application/json" hidden>
    <div class="share-out" id="shareOut" hidden><label for="shareLink">${esc(I.t('backup_link_label'))}</label><input type="text" id="shareLink" readonly></div>
  </section>
  <section class="set-group" aria-labelledby="setMore">
    <h3 id="setMore">${esc(I.t('set_tools'))}</h3>
    <ul class="set-links">
      <li><a href="${printHref}">${esc(I.t('set_print'))}</a></li>
      <li><button type="button" class="linkbtn" data-act="help">${esc(I.t('set_keys'))}</button></li>
      <li><button type="button" class="linkbtn" data-act="offline" hidden>${esc(I.t('set_offline'))}</button><small class="set-hint" data-offline-hint hidden>${esc(I.t('offline_hint'))}</small></li>
    </ul>
  </section>
  <section class="set-group">
    <button type="button" class="btn btn-danger btn-sm" data-act="reset">${esc(I.t('chart_reset'))}</button>
    <p class="set-hint">${esc(I.t('settings_note'))}</p>
  </section>
</div>`;
}

/** The pop-up windows: confirm box, shortcuts help, search. They stay hidden until a script opens them. */
function modalsHTML(I) {
  const kbd = (keys) => keys.map((k) => `<kbd>${esc(k)}</kbd>`).join(' ');
  const row = (keys, label) => `<tr><th scope="row">${kbd(keys)}</th><td>${esc(label)}</td></tr>`;
  const keyboard = [
    [['/', 'Ctrl K'], I.t('nav_search')],
    [['j', 'k'], `${I.t('k_next')} / ${I.t('k_prev')}`],
    [['x'], I.t('k_done')],
    [['n'], I.t('jump_next')],
    [[']', '['], `${I.t('nav_next')} / ${I.t('nav_prev')}`],
    [['h'], I.t('crumbs_chart')],
    [['c'], I.t('nav_chart')],
    [['w'], I.t('nav_warnings')],
    [['s'], I.t('nav_settings')],
    [['t'], I.t('k_theme')],
    [['?'], I.t('k_help')],
    [['Esc'], I.t('k_close')],
  ].map(([k, l]) => row(k, l)).join('');
  const pad = [
    [['D-pad ↑↓', 'L-stick'], `${I.t('k_prev')} / ${I.t('k_next')}`],
    [['A'], I.t('k_done')],
    [['B'], I.t('k_close')],
    [['LB', 'RB'], `${I.t('nav_prev')} / ${I.t('nav_next')}`],
    [['Y'], I.t('jump_next')],
    [['X'], I.t('nav_warnings')],
    [['Menu'], I.t('nav_settings')],
    [['View'], I.t('nav_chart')],
  ].map(([k, l]) => row(k, l)).join('');
  return `<div class="modal-scrim" id="modalScrim" hidden></div>
<div class="modal" id="askBox" role="dialog" aria-modal="true" aria-labelledby="askTitle" hidden tabindex="-1">
  <h2 id="askTitle"></h2><p id="askText"></p><div class="modal-acts" id="askActs"></div>
</div>
<div class="modal modal-wide" id="helpBox" role="dialog" aria-modal="true" aria-labelledby="helpTitle" hidden tabindex="-1">
  <div class="modal-head"><h2 id="helpTitle">${esc(I.t('keys_title'))}</h2><button type="button" class="drawer-close" data-close-modal aria-label="${esc(I.t('drawer_close'))}">&times;</button></div>
  <p class="set-hint">${esc(I.t('keys_intro'))}</p>
  <div class="help-cols">
    <section><h3>${esc(I.t('keys_keyboard'))}</h3><table class="keys">${keyboard}</table></section>
    <section><h3>${esc(I.t('keys_controller'))}</h3><table class="keys">${pad}</table></section>
  </div>
</div>
<div class="modal modal-search" id="searchBox" role="dialog" aria-modal="true" aria-label="${esc(I.t('search_title'))}" hidden tabindex="-1">
  <div class="modal-head"><label for="searchInput" class="visually-hidden">${esc(I.t('search_title'))}</label>
    <input type="search" id="searchInput" autocomplete="off" spellcheck="false" placeholder="${esc(I.t('search_placeholder'))}" aria-controls="searchList">
    <button type="button" class="drawer-close" data-close-modal aria-label="${esc(I.t('drawer_close'))}">&times;</button></div>
  <ul class="search-list" id="searchList" role="listbox" aria-label="${esc(I.t('search_title'))}"></ul>
  <p class="set-hint" id="searchHint">${esc(I.t('search_hint'))}</p>
</div>`;
}

export function layout({ I, langs, file, title, description, pageLabel, bodyAttrs, main, model }) {
  const base = I.isEnglish ? '' : '../';
  const extraFont = I.meta.fonts ? `&family=${I.meta.fonts}` : ''; // e.g. Tamil needs its own font
  // The fonts load in the background (media="print" until they arrive), so a slow font server can never hold up the first paint.
  const fontsUrl = `https://fonts.googleapis.com/css2?family=Crimson+Pro:ital,wght@0,400;0,600;0,700;1,400&family=Pirata+One${extraFont}&display=swap`;
  return `<!doctype html>
<html lang="${esc(I.meta.html)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#07131f">
${HEAD_SCRIPT}
${shareTags({ I, langs, file, title, description, site: model.site })}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${base}assets/style.css">
<link href="${fontsUrl}" rel="stylesheet" media="print" onload="this.media='all'">
<noscript><link href="${fontsUrl}" rel="stylesheet"></noscript>
<script src="${base}assets/emblems.js" defer></script>
<script src="${base}assets/${dataFile(I.code)}" defer></script>
<script src="${base}assets/app.js" defer></script>
</head>
<body ${bodyAttrs} data-lang="${esc(I.code)}">
<a class="skip-link" href="#main">${esc(I.t('skip_to_main'))}</a>
<div class="grain" aria-hidden="true"></div>
<div class="wipe" id="wipe" aria-hidden="true"></div>

<header class="topbar">
  <a class="brand" href="index.html">${ICON.brand}<span>${esc(I.t('brand_a'))} <b>${esc(I.t('brand_b'))}</b></span></a>
  <nav class="top-actions" aria-label="${esc(I.t('nav_label'))}">
    <button type="button" class="tb-btn" data-open-drawer="chart">${ICON.chart}<span class="lbl">${esc(I.t('nav_chart'))}</span></button>
    <button type="button" class="tb-btn" data-open-drawer="warnings">${ICON.warn}<span class="lbl">${esc(I.t('nav_warnings'))}</span><span class="count">${model.warnings.length}</span></button>
    <button type="button" class="tb-btn" data-act="search" aria-keyshortcuts="/">${ICON.search}<span class="lbl">${esc(I.t('nav_search'))}</span></button>
    <button type="button" class="tb-btn" data-open-drawer="settings">${ICON.gear}<span class="lbl">${esc(I.t('nav_settings'))}</span></button>
    ${langMenu(I, langs, file)}
  </nav>
</header>

${main}

${footerHTML({ I, langs, file, pageLabel, site: model.site })}

<div class="drawer-scrim" id="drawerScrim" hidden></div>
<div class="drawer" id="drawer" role="dialog" aria-modal="true" aria-hidden="true" aria-label="${esc(I.t('nav_label'))}" tabindex="-1">
  <div class="drawer-head">
    <div class="tabs" role="tablist">
      <button type="button" class="tab" role="tab" id="tab-chart" aria-controls="panel-chart" data-tab="chart" aria-selected="true" tabindex="0">${esc(I.t('nav_chart'))}</button>
      <button type="button" class="tab" role="tab" id="tab-warnings" aria-controls="panel-warnings" data-tab="warnings" aria-selected="false" tabindex="-1">${esc(I.t('nav_warnings'))}</button>
      <button type="button" class="tab" role="tab" id="tab-settings" aria-controls="panel-settings" data-tab="settings" aria-selected="false" tabindex="-1">${esc(I.t('nav_settings'))}</button>
    </div>
    <button type="button" class="drawer-close" aria-label="${esc(I.t('drawer_close'))}">&times;</button>
  </div>
  <div class="drawer-body" id="panel-chart" role="tabpanel" aria-labelledby="tab-chart" data-panel="chart"></div>
  <div class="drawer-body" id="panel-warnings" role="tabpanel" aria-labelledby="tab-warnings" data-panel="warnings" hidden></div>
  ${settingsPanel(I, langs, file)}
</div>
${modalsHTML(I)}
<div class="toast" id="toast" role="status" aria-live="polite"></div>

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
            <div class="meter" aria-hidden="true" data-saga-progress="${i}"><i></i></div>
            <div class="count" data-saga-count="${i}">${esc(I.t('steps_count', { done: 0, total: p.total }))}</div>
          </div>
        </a>
      </li>`;
  }).join('');

  const main = `
<main class="wrap" id="main" tabindex="-1">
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
      <div class="meter" aria-hidden="true" data-total-progress style="margin-top:12px;max-width:420px"><i></i></div>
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
    pageLabel: 'home page',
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

/** "Episodes up to 1180 have aired so far. The anime is on a break ..." (from data/site.yml) */
function airingText(site, I) {
  return I.t(site.airing === 'break' ? 'airing_break' : 'airing_on', { last: site.last_episode, year: site.resume_year });
}

function stepHTML(model, I, page, it) {
  const cat = categoryOf(it);
  const kind = it.kind === 'run' ? 'run' : it.type;
  const opt = isOptional(it);
  const attrs = `id="${esc(it.id)}" class="step k-${kind}" data-kind="${kind}" data-cat="${cat}" data-optional="${opt ? 1 : 0}"`;
  const notes = I.notes(it);
  let body;

  if (it.kind === 'run') {
    body = `<div class="top"><div><div class="tags"><span class="tag">${esc(I.t('tag_episodes'))}</span></div><h3 id="t-${esc(it.id)}">${esc(I.title(it))}</h3>${it.count ? `<div class="sub">${esc(I.tn('count_episodes', it.count))}</div>` : ''}</div>
      <label class="chk"><input type="checkbox" data-done="${esc(it.id)}" aria-labelledby="w-${esc(it.id)} t-${esc(it.id)}"> <span id="w-${esc(it.id)}">${esc(it.to === 'present' ? I.t('caught_up') : I.t('watched_through', { n: it.to }))}</span></label></div>
      ${notes ? `<p class="n">${esc(notes)}</p>` : ''}
      ${it.to === 'present' ? `<p class="n airing">${esc(airingText(model.site, I))}</p>` : ''}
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
    body = `<div class="top"><div><div class="tags">${tags.join('')}</div><h3 id="t-${esc(it.id)}">${esc(I.title(it))}</h3></div>
      <label class="chk"><input type="checkbox" data-done="${esc(it.id)}" aria-labelledby="w-${esc(it.id)} t-${esc(it.id)}"> <span id="w-${esc(it.id)}">${esc(I.t(verb))}</span></label></div>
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

  // "Up next": the first three steps that count. The page script redraws the list from your ticks, but because the box
  // is already here at full size, nothing on the page jumps down when it does (that is what Lighthouse measures as "layout shift").
  const upNextStart = page.steps.filter((s) => counts(s)).slice(0, 3).map((s) =>
    `<li><a class="un-label" href="#${esc(s.id)}" data-go="${esc(s.id)}">${esc(I.title(s))}</a><button type="button" class="btn btn-ghost btn-sm" data-un-done="${esc(s.id)}">${esc(I.t('next_mark'))}</button></li>`).join('');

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
  <div class="saga-hero">
    <div class="banner">
      ${scene(page)}
      <div class="banner-text">
        <p class="crumbs"><a href="index.html#chart">${esc(I.t('crumbs_chart'))}</a> › ${esc(I.t('saga_n_of', { n: page.index + 1, total: n }))}</p>
        <h1>${emblem(page.motif)}<span>${esc(page.name)}</span></h1>
        <div class="pills">${pills.map((p) => `<span class="pill">${esc(p)}</span>`).join('')}</div>
      </div>
    </div>
  </div>

  <div class="strip">
    <div class="strip-row">
      <div class="meter" aria-hidden="true" data-saga-progress="${page.index}"><i></i></div>
      <small data-saga-count="${page.index}">${esc(I.t('steps_count', { done: 0, total: page.total }))}</small>
      <button type="button" class="btn btn-ghost btn-sm" id="jumpNext">${esc(I.t('jump_next'))}</button>
    </div>
  </div>
  <section class="panel upnext" id="upNext" aria-labelledby="upNextH">
    <h2 id="upNextH">${esc(I.t('next_title'))}</h2>
    <ol class="upnext-list" id="upNextList">${upNextStart}</ol>
    <p class="upnext-empty" id="upNextEmpty" hidden>${esc(I.t('next_empty'))}</p>
  </section>
  ${warnBox}
  <section class="panel filters" aria-labelledby="filtH">
    <h2 id="filtH">${esc(I.t('filters_title'))}</h2>
    <div class="chips" id="filters">${chips.join('')}</div>
  </section>

  <main id="main" tabindex="-1">
    <div class="voyage-wrap" id="voyageWrap">
      <div class="spine" aria-hidden="true"><i id="spineFill"></i></div>
      <div class="ship" id="ship" aria-hidden="true">${shipIcon()}</div>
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
    pageLabel: page.name,
    bodyAttrs: `class="page-saga" data-page="saga" data-saga="${page.id}" data-saga-index="${page.index}"`,
    main, model,
  });
}

// -------------------------------------------------------------------------
// 4. data.js - everything the page scripts need, in one small file per language
// -------------------------------------------------------------------------
/** Only the interface texts the page scripts really use go into the data file (the rest are only needed while building the HTML). */
let scriptWords;
function textsForScripts(ui) {
  if (!scriptWords) {
    const dir = path.join(ROOT, 'src', 'js');
    const code = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    const words = new Set([...code.matchAll(/['"]([a-z][a-z0-9_]*)['"]/g)].map((m) => m[1]));
    scriptWords = { words, prefixes: [...words].filter((w) => w.endsWith('_')) }; // 'level_' + severity  ->  every level_* text
  }
  const { words, prefixes } = scriptWords;
  return Object.fromEntries(Object.entries(ui).filter(([k]) => words.has(k) || words.has(k.replace(/_(one|other)$/, '')) || prefixes.some((p) => k.startsWith(p))));
}

export function buildDataJs(model, I, langs) {
  const sagas = model.pages.map((p) => ({
    id: p.id, file: p.file, name: p.name, from: p.from, to: p.to, range: I.rangeText(p.from, p.to), motif: p.motif, total: p.total,
  }));
  const steps = model.items.map((it) => {
    const s = {
      id: it.id, saga: model.sagaIdx[it.saga], kind: it.kind === 'run' ? 'run' : it.type,
      req: counts(it), label: I.title(it), c: stepCode(it.id), // c = the short code used in "share my progress" links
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
  const json = JSON.stringify({ lang: I.code, version: model.site.version, langs: langList, ui: textsForScripts(I.ui), sagas, steps, openings })
    .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `/* GENERATED by scripts/build-site.js - do not edit. Change data/*.yml and rebuild. */\nwindow.OPG_DATA = ${json};\n`;
}

/** The little saga drawings, shared by every language (so each language's data file stays small). */
export function buildEmblemsJs() {
  return `/* GENERATED by scripts/build-site.js - do not edit. */\nwindow.OPG_EMBLEMS = ${JSON.stringify(allEmblems())};\n`;
}

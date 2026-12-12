// =========================================================================
// render-extra.js - the pages and files that are not "index" or "saga" pages:
//   renderPrint(model, I, langs)   print.html: the whole guide as a paper checklist (one per language)
//   render404(model, langs)        404.html: the page GitHub shows for a wrong address (one file, all languages)
//   buildSw(files)                 sw.js: the offline helper (copied from src/sw.js with two blanks filled in)
// =========================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, counts, isSkip, isOptional } from './lib.js';
import { compass } from './art.js';
import { layout, esc, HEAD_SCRIPT, dirOf } from './render.js';

// -------------------------------------------------------------------------
// 1. THE PRINTABLE CHECKLIST
// -------------------------------------------------------------------------
function printStep(model, I, it) {
  const box = '<span class="pl-box" aria-hidden="true"></span>';
  const attr = `data-step="${esc(it.id)}"`;
  if (isSkip(it)) {
    const later = model.byId[it.watch_later_at];
    return `<li class="pl-skip" ${attr}><span class="pl-tag">${esc(I.t('tag_skip'))}</span> ${esc(I.title(it))}${later ? ` <span class="pl-later">${I.h('pick_up', { link_html: esc(I.title(later)) })}</span>` : ''}</li>`;
  }
  if (it.kind === 'run') {
    const warns = (it.openings ?? []).map((o) => {
      const line = I.h(o.version ? 'warn_line_v' : 'warn_line', { opening: o.opening, version: o.version, range: I.rangeText(o.from, o.to) });
      return `<span class="pl-warn">⚠ ${line} ${esc(I.openingNote(o))}</span>`;
    }).join('');
    return `<li ${attr}>${box}<span class="pl-text"><b>${esc(I.title(it))}</b>${it.count ? ` <span class="pl-sub">· ${esc(I.tn('count_episodes', it.count))}</span>` : ''}${warns}</span></li>`;
  }
  const opt = isOptional(it) ? ` <span class="pl-tag">${esc(I.t('tag_optional'))}</span>` : '';
  return `<li ${attr}>${box}<span class="pl-text"><b>${esc(I.title(it))}</b> <span class="pl-tag">${esc(I.t(`type_${it.type}`))}</span>${opt}</span></li>`;
}

function printSaga(model, I, page) {
  const out = [];
  const steps = page.steps;
  for (let i = 0; i < steps.length; ) {
    const it = steps[i];
    if (it.kind === 'entry' && it.group) {
      const grp = [];
      let j = i;
      while (j < steps.length && steps[j].kind === 'entry' && steps[j].group === it.group) grp.push(steps[j++]);
      const meta = I.group(it.group);
      out.push(`<li class="pl-group"><h3>${esc(meta.title)} · ${esc(I.tn('group_steps', grp.length))}</h3><ul>${grp.map((g) => printStep(model, I, g)).join('')}</ul></li>`);
      i = j;
    } else {
      out.push(printStep(model, I, it));
      i++;
    }
  }
  return out.join('\n');
}

export function renderPrint(model, I, langs) {
  const sagas = model.pages.map((p) => `
  <section class="pl-saga" aria-labelledby="pl-${esc(p.id)}">
    <h2 id="pl-${esc(p.id)}"><span class="pl-n">${p.index + 1}.</span> ${esc(p.name)} <small>${esc(I.t('episodes_range', { range: I.rangeText(p.from, p.to) }))}</small></h2>
    <ul class="pl-list">
${printSaga(model, I, p)}
    </ul>
  </section>`).join('\n');

  const main = `
<main class="wrap print-page" id="main" tabindex="-1">
  <header class="print-head">
    <h1>${esc(I.t('set_print'))}</h1>
    <p>${esc(I.t('print_intro'))}</p>
    <div class="print-acts">
      <button type="button" class="btn btn-primary" data-act="print">${esc(I.t('print_button'))}</button>
      <label class="chk"><input type="checkbox" id="fillDone"> ${esc(I.t('print_fill'))}</label>
      <a class="btn btn-ghost btn-sm" href="index.html">${esc(I.t('print_back'))}</a>
    </div>
  </header>
${sagas}
</main>`;

  return layout({
    I, langs, file: 'print.html',
    title: `${I.t('set_print')} · ${I.t('title_home')}`,
    description: I.t('meta_print'),
    pageLabel: 'print page',
    bodyAttrs: 'class="page-print" data-page="print"',
    main, model,
  });
}

// -------------------------------------------------------------------------
// 2. THE 404 PAGE (one file: GitHub serves it for any wrong address, whatever the language)
// -------------------------------------------------------------------------
export function render404(model, langs, langsData) {
  const site = model.site;
  const abs = (p) => `${site.url}${p}`;
  const blocks = langs.map((l) => {
    const I = langsData(l.code);
    const home = abs(`${dirOf(l.code)}index.html`);
    return `<div class="nf-lang" data-nf="${esc(l.code)}" lang="${esc(l.html)}"${l.code === 'en' ? '' : ' hidden'}>
      <p class="eyebrow">404 · ${esc(I.t('nf_head'))}</p>
      <h1>${esc(I.t('nf_title'))}</h1>
      <p class="nf-text">${esc(I.t('nf_text'))}</p>
      <p><a class="btn btn-primary" href="${esc(home)}">${esc(I.t('nf_button'))}</a></p>
    </div>`;
  }).join('\n    ');
  // picks the language you used last (or your browser's), then shows only that block. Without scripts you see English.
  const pick = `<script>(function(){var codes=${JSON.stringify(langs.map((l) => l.code))},want='';try{want=(JSON.parse(localStorage.getItem('opg:v2')||'{}').lang)||''}catch(e){}
if(codes.indexOf(want)<0){want='en';var L=navigator.languages||[navigator.language];for(var i=0;i<L.length;i++){var p=String(L[i]||'').toLowerCase().split('-')[0];if(p==='tl')p='fil';if(p==='en')break;if(codes.indexOf(p)>=0){want=p;break}}}
var els=document.querySelectorAll('.nf-lang');for(var j=0;j<els.length;j++){var on=els[j].getAttribute('data-nf')===want;els[j].hidden=!on;if(on)document.documentElement.lang=els[j].getAttribute('lang')}})();</script>`;
  const en = langsData('en');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>404 · ${esc(en.t('nf_title'))} · ${esc(en.t('title_home'))}</title>
<meta name="robots" content="noindex">
<meta name="theme-color" content="#07131f">
${HEAD_SCRIPT}
<link rel="icon" type="image/png" sizes="32x32" href="${abs('assets/favicon-32.png')}">
<link rel="stylesheet" href="${abs('assets/style.css')}">
</head>
<body class="page-404" data-page="404">
<div class="grain" aria-hidden="true"></div>
<main class="nf">
  <div class="nf-compass" aria-hidden="true">${compass()}</div>
  <div class="nf-body">
    ${blocks}
  </div>
</main>
${pick}
</body>
</html>
`;
}

// -------------------------------------------------------------------------
// 3. THE OFFLINE HELPER
// -------------------------------------------------------------------------
/** Fills in src/sw.js. `build` changes whenever any page changes, so old kept copies are replaced. */
export function buildSw(dist, coreFiles) {
  const hash = crypto.createHash('sha1');
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).forEach((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (e.name !== 'sw.js') { hash.update(path.relative(dist, p)); hash.update(fs.readFileSync(p)); }
  });
  walk(dist);
  const build = hash.digest('hex').slice(0, 10);
  const src = fs.readFileSync(path.join(ROOT, 'src', 'sw.js'), 'utf8');
  fs.writeFileSync(path.join(dist, 'sw.js'), src.replace('__BUILD__', build).replace('__CORE__', JSON.stringify(coreFiles)));
  return build;
}

/* =======================================================================
   1. CORE - shared helpers, saved progress, and the start-up list.
   Every other file adds to the global OPG object defined here.
   The guide data (window.OPG_DATA) comes from assets/data.js, which the build writes.
   ======================================================================= */
(function () {
  'use strict';

  var D = window.OPG_DATA;                                      // from assets/data.js (or data.nl.js ...)
  var LANG = document.body.getAttribute('data-lang') || 'en';   // the language of this page
  var KEY = 'opg:v2'; // localStorage key. Bump the number to wipe everyone's saved progress.

  var state = {
    done: {},       // { stepId: true } for every step ticked off
    reveal: false,  // true = show every saga name (no fog)
    sound: false,
    lang: '',       // the language you picked last (empty = never picked)
    theme: 'dark',  // 'dark', 'light' or 'auto' (follow the device)
    motion: 'auto', // 'auto' (follow the device) or 'reduce'
    filters: { eps: true, movie: true, spec: true, cover: true, extra: true, optional: true, hideDone: false, spoilers: false }
  };

  /** true when animation should be skipped: the device asks for it, or "Reduce motion" is on in Settings */
  function reduced() { return document.documentElement.getAttribute('data-motion') === 'reduce'; }

  // ---- small DOM helpers
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---- words: every text the scripts show comes from the language's own dictionary (D.ui).
  //   OPG.t('key', {n: 3})        plain text           {n} spots are filled in
  //   OPG.h('key', {n: 3})        text with <b>..</b>  the filled-in values are made HTML-safe
  //   OPG.tn('key', 3, {})        picks key_one / key_other by the number
  function fill(text, vars, safe) {
    return String(text).replace(/\{(\w+)\}/g, function (m, k) {
      if (!vars || vars[k] == null) return m;
      return safe && !/_html$/.test(k) ? esc(vars[k]) : String(vars[k]);
    });
  }
  function t(key, vars) { return fill(D.ui[key] != null ? D.ui[key] : key, vars, false); }
  function h(key, vars) { return fill(D.ui[key] != null ? D.ui[key] : key, vars, true); }
  function tn(key, n, vars) {
    var v = { n: n }, k;
    for (k in (vars || {})) v[k] = vars[k];
    var one = LANG === 'fr' ? n < 2 : n === 1; // French counts 0 as singular too
    return t(key + (one ? '_one' : '_other'), v);
  }

  // ---- saved state (wrapped in try/catch: storage can be blocked in some browsers)
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (s.done) state.done = s.done;
      if (typeof s.reveal === 'boolean') state.reveal = s.reveal;
      if (typeof s.sound === 'boolean') state.sound = s.sound;
      if (typeof s.lang === 'string') state.lang = s.lang;
      if (s.theme === 'dark' || s.theme === 'light' || s.theme === 'auto') state.theme = s.theme;
      if (s.motion === 'auto' || s.motion === 'reduce') state.motion = s.motion;
      if (s.filters) Object.keys(state.filters).forEach(function (k) {
        if (typeof s.filters[k] === 'boolean') state.filters[k] = s.filters[k];
      });
    } catch (e) { /* ignore */ }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ done: state.done, reveal: state.reveal, sound: state.sound, lang: state.lang, theme: state.theme, motion: state.motion, filters: state.filters })); } catch (e) { /* ignore */ }
  }

  // ---- a tiny event hub: OPG.on('progress', fn)  /  OPG.emit('progress')
  var handlers = {};
  function on(name, fn) { (handlers[name] = handlers[name] || []).push(fn); }
  function emit(name, arg) { (handlers[name] || []).forEach(function (fn) { fn(arg); }); }

  // ---- progress maths
  var stepIndex = {};
  D.steps.forEach(function (s, i) { stepIndex[s.id] = i; });

  function stats(sagaIdx) {
    var done = 0, total = 0;
    D.steps.forEach(function (s) {
      if (!s.req) return;
      if (sagaIdx != null && s.saga !== sagaIdx) return;
      total++;
      if (state.done[s.id]) done++;
    });
    return { done: done, total: total, pct: total ? Math.round((done / total) * 100) : 0 };
  }
  /** first step that counts and isn't ticked yet (your place in the guide) */
  function nextStep(sagaIdx) {
    for (var i = 0; i < D.steps.length; i++) {
      var s = D.steps[i];
      if (!s.req || state.done[s.id]) continue;
      if (sagaIdx != null && s.saga !== sagaIdx) continue;
      return s;
    }
    return null;
  }
  /** the next few steps that count and aren't ticked yet (in one saga, or in the whole guide) */
  function nextSteps(sagaIdx, count) {
    var out = [];
    for (var i = 0; i < D.steps.length && out.length < count; i++) {
      var s = D.steps[i];
      if (!s.req || state.done[s.id]) continue;
      if (sagaIdx != null && s.saga !== sagaIdx) continue;
      out.push(s);
    }
    return out;
  }
  function hrefOf(step) { return D.sagas[step.saga].file + '#' + step.id; }

  /** Which step covers episode n?  { i: index in D.steps, how: 'run' | 'ep' | 'skip' } or null. */
  function locate(n) {
    var steps = D.steps, i, s;
    for (i = 0; i < steps.length; i++) {
      s = steps[i];
      if (s.kind === 'run' && n >= s.from && (s.to === 'present' || n <= s.to)) return { i: i, how: 'run' };
    }
    for (i = 0; i < steps.length; i++) {
      s = steps[i];
      if (s.kind === 'episodes' && s.eps && s.eps.indexOf(n) >= 0) return { i: i, how: 'ep' };
    }
    for (i = 0; i < steps.length; i++) {
      s = steps[i];
      if (s.kind === 'skip' && s.eps.indexOf(n) >= 0) return { i: i, how: 'skip' };
    }
    return null;
  }

  /** Fog rule: a saga is revealed if it is the first two, or you've ticked something in the one before it. */
  function highestStarted() {
    var hi = 0;
    D.steps.forEach(function (s) { if (s.req && state.done[s.id] && s.saga > hi) hi = s.saga; });
    return hi;
  }
  function isRevealed(sagaIdx) { return state.reveal || sagaIdx <= highestStarted() + 1; }

  function setDone(id, value) {
    if (value) state.done[id] = true; else delete state.done[id];
    save();
    emit('progress');
  }

  // ---- toast (small bottom message)
  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 3200);
  }

  // ---- language on arrival: opening the English home page takes you to the language you picked last.
  //      If you never picked one, we use your browser's language list (the first one we have wins).
  //      Choosing English in the language menu counts as a pick, so it is never overridden.
  function detectLang() {
    var list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
    for (var i = 0; i < list.length; i++) {
      var p = String(list[i] || '').toLowerCase().split('-')[0];
      if (p === 'tl') p = 'fil'; // Tagalog browsers get the Filipino guide
      if (p === 'en') return 'en';
      for (var j = 0; j < D.langs.length; j++) if (D.langs[j].code === p) return p;
    }
    return 'en';
  }
  load();
  (function () {
    if (LANG !== 'en' || document.body.getAttribute('data-page') !== 'home') return;
    var want = state.lang || detectLang();
    if (!want || want === 'en') return;
    for (var i = 0; i < D.langs.length; i++) {
      if (D.langs[i].code === want) { location.replace(D.langs[i].dir + 'index.html' + location.hash); return; }
    }
  })();

  // ---- start-up list: other files call OPG.init(fn); everything runs once the page is ready
  var inits = [];
  function init(fn) { inits.push(fn); }
  function boot() {
    inits.forEach(function (fn) {
      try { fn(); } catch (e) { console.error(e); }
    });
    emit('progress');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);

  window.OPG = {
    data: D, lang: LANG, state: state, reduced: reduced, emblems: window.OPG_EMBLEMS || {},
    $: $, $$: $$, esc: esc, t: t, h: h, tn: tn, save: save, on: on, emit: emit, init: init,
    stats: stats, nextStep: nextStep, nextSteps: nextSteps, locate: locate, hrefOf: hrefOf, stepIndex: stepIndex,
    isRevealed: isRevealed, setDone: setDone, toast: toast
  };
})();

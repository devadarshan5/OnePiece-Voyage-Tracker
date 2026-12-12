/* =======================================================================
   13. EXTRAS - remembers your scroll position on each saga page, the "Up next" panel, offline use
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG, D = OPG.data;
  var SCROLL_KEY = 'opg:scroll'; // { "dressrosa": 1234, ... }  - kept apart from your progress on purpose

  // ---- 1. scroll position, per saga page
  function readScroll() { try { return JSON.parse(localStorage.getItem(SCROLL_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function writeScroll(id, y) {
    try {
      var all = readScroll();
      if (y > 120) all[id] = Math.round(y); else delete all[id];
      localStorage.setItem(SCROLL_KEY, JSON.stringify(all));
    } catch (e) { /* ignore */ }
  }
  function scrollMemory() {
    var id = document.body.getAttribute('data-saga');
    if (!id) return;
    // restore only when you arrive by a plain link (not a #step link, not back/forward, which the browser handles itself)
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    var plain = !nav || nav.type === 'navigate';
    var y = readScroll()[id];
    if (plain && !location.hash && y > 120) {
      var go = function () { window.scrollTo(0, y); OPG.toast(OPG.t('scroll_restored')); };
      if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
    }
    var t;
    window.addEventListener('scroll', function () { clearTimeout(t); t = setTimeout(function () { writeScroll(id, window.scrollY); }, 250); }, { passive: true });
    window.addEventListener('pagehide', function () { writeScroll(id, window.scrollY); });
  }

  // ---- 2. "Up next in this saga": the next three steps you haven't ticked
  function upNext() {
    var panel = OPG.$('#upNext');
    if (!panel) return;
    var idx = Number(document.body.getAttribute('data-saga-index'));
    var listEl = OPG.$('#upNextList'), empty = OPG.$('#upNextEmpty');
    function paint() {
      var steps = OPG.nextSteps(idx, 3);
      panel.hidden = false; // (already visible in the page; this only matters if it was hidden)
      empty.hidden = steps.length > 0;
      listEl.hidden = steps.length === 0;
      listEl.innerHTML = steps.map(function (s, i) {
        return '<li><a class="un-label" href="#' + OPG.esc(s.id) + '" data-go="' + OPG.esc(s.id) + '">' + OPG.esc(s.label) + '</a>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-un-done="' + OPG.esc(s.id) + '"' + '' + '>' + OPG.esc(OPG.t('next_mark')) + '</button></li>';
      }).join('');
    }
    listEl.addEventListener('click', function (e) {
      var d = e.target.closest && e.target.closest('[data-un-done]');
      if (d) { OPG.setDone(d.getAttribute('data-un-done'), true); OPG.sound.chime(); return; }
      var g = e.target.closest && e.target.closest('[data-go]');
      if (g) { e.preventDefault(); try { history.replaceState(null, '', '#' + g.getAttribute('data-go')); } catch (x) { /* ignore */ } OPG.focusStep(g.getAttribute('data-go')); }
    });
    OPG.on('progress', paint);
    paint();
  }

  // ---- 3. offline use (the service worker lives in sw.js, written by the build)
  var CAN_OFFLINE = 'serviceWorker' in navigator && 'caches' in window && /^https?:$/.test(location.protocol);
  function pagesToSave() {
    var urls = [new URL('index.html', location.href).href, new URL('print.html', location.href).href, location.href.split('#')[0]];
    D.sagas.forEach(function (s) { urls.push(new URL(s.file, location.href).href); });
    return urls.filter(function (u, i) { return urls.indexOf(u) === i; });
  }
  function offline() {
    if (!CAN_OFFLINE) return;
    var swUrl = new URL(OPG.lang === 'en' ? 'sw.js' : '../sw.js', location.href).href; // sw.js sits at the site root
    navigator.serviceWorker.register(swUrl, { scope: swUrl.replace(/sw\.js$/, '') }).then(function () {
      var b = OPG.$('[data-act="offline"]'), h = OPG.$('[data-offline-hint]');
      if (b) b.hidden = false;
      if (h) h.hidden = false;
    }, function () { /* offline use just stays off */ });
    OPG.acts.offline = function () {
      OPG.toast(OPG.t('offline_saving'));
      navigator.serviceWorker.ready.then(function (reg) {
        var w = reg.active;
        if (!w) throw new Error('no worker');
        return new Promise(function (resolve, reject) {
          var ch = new MessageChannel();
          ch.port1.onmessage = function (m) { if (m.data && m.data.ok) resolve(); else reject(new Error('failed')); };
          var fonts = OPG.$$('link[rel="stylesheet"]').map(function (l) { return l.href; }).filter(function (h) { return h.indexOf('https://fonts.googleapis.com/') === 0; });
          w.postMessage({ type: 'precache', urls: pagesToSave(), fonts: fonts }, [ch.port2]);
        });
      }).then(function () { OPG.toast(OPG.t('offline_done')); }, function () { OPG.toast(OPG.t('offline_na')); });
    };
  }

  OPG.init(function () {
    scrollMemory();
    upNext();
    offline();
    if (!CAN_OFFLINE) OPG.acts.offline = function () { OPG.toast(OPG.t('offline_na')); };
  });
})();

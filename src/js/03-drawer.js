/* =======================================================================
   4. DRAWER - slide-in menu: the saga list (Chart tab) and every spoiler warning (Warnings tab)
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG, D = OPG.data;
  var drawer, scrim, lastFocus;

  function buildChart() {
    var here = document.body.getAttribute('data-saga');
    var html = '<p class="drawer-intro">' + OPG.esc(OPG.t('drawer_intro_chart')) + '</p>';
    D.sagas.forEach(function (s, i) {
      var range = OPG.t('episodes_range', { range: s.range });
      html += '<a class="dr-saga' + (s.id === here ? ' is-current' : '') + '" href="' + s.file + '" data-saga-idx="' + i + '">' +
        (D.emblems[s.motif] || '') +
        '<span class="dr-main"><span class="dr-name" data-fog-label data-real="' + OPG.esc(s.name) + '">' + OPG.esc(s.name) + '</span><br>' +
        '<span class="dr-range" data-fog-label data-real="' + OPG.esc(range) + '">' + OPG.esc(range) + '</span>' +
        '<span class="meter" data-saga-progress="' + i + '"><i></i></span></span></a>';
    });
    OPG.$('[data-panel="chart"]', drawer).innerHTML = html;
  }

  function buildWarnings() {
    var html = '<p class="drawer-intro">' + OPG.esc(OPG.t('drawer_intro_warnings')) + '</p>';
    D.openings.forEach(function (o) {
      var head = OPG.t(o.version ? 'drawer_opening_v' : 'drawer_opening', { opening: o.opening, version: o.version });
      html += '<div class="dr-warn sev-' + OPG.esc(o.severity) + '"><h3>' + OPG.esc(head) +
        ' <span class="sev sev-' + OPG.esc(o.severity) + '">' + OPG.esc(OPG.t('level_' + o.severity)) + '</span></h3>' +
        '<p>' + OPG.h('drawer_skip_safe', { from: o.from, to: o.to, next: o.to + 1 }) + '</p>' +
        '<p>' + OPG.esc(o.note) + '</p>' +
        (o.target ? '<a class="go" href="' + o.file + '#' + o.target + '" data-saga-idx="' + o.saga + '">' + OPG.esc(OPG.t('drawer_jump')) + '</a>' : '') +
        '</div>';
    });
    OPG.$('[data-panel="warnings"]', drawer).innerHTML = html;
  }

  function selectTab(name) {
    OPG.$$('.tab', drawer).forEach(function (t) { t.setAttribute('aria-selected', String(t.getAttribute('data-tab') === name)); });
    OPG.$$('.drawer-body', drawer).forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== name; });
  }
  function open(tab) {
    lastFocus = document.activeElement;
    selectTab(tab || 'chart');
    scrim.hidden = false;
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    drawer.focus();
    OPG.emit('progress'); // refresh meters + fog inside the drawer
  }
  function close() {
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    scrim.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  OPG.drawer = { open: open, close: close };

  OPG.init(function () {
    drawer = OPG.$('#drawer');
    scrim = OPG.$('#drawerScrim');
    if (!drawer) return;
    buildChart();
    buildWarnings();

    document.addEventListener('click', function (e) {
      var o = e.target.closest && e.target.closest('[data-open-drawer]');
      if (o) { open(o.getAttribute('data-open-drawer')); return; }
      if (e.target.closest && e.target.closest('[data-open-warnings]')) { open('warnings'); return; }
      if (e.target === scrim || (e.target.closest && e.target.closest('.drawer-close'))) { close(); return; }
      var t = e.target.closest && e.target.closest('.tab');
      if (t) selectTab(t.getAttribute('data-tab'));
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && drawer.classList.contains('is-open')) close(); });
  });
})();

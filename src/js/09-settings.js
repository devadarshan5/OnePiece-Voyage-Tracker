/* =======================================================================
   9. SETTINGS - the Settings tab of the drawer: theme, motion, sound, fog, reset
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG;

  // ---- theme: 'dark', 'light', or 'auto' (follow the device). <html data-theme> always holds the one in use.
  function systemLight() { return !!(window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches); }
  function resolvedTheme() { return OPG.state.theme === 'auto' ? (systemLight() ? 'light' : 'dark') : OPG.state.theme; }
  function applyTheme() {
    var t = resolvedTheme();
    document.documentElement.setAttribute('data-theme', t);
    var meta = OPG.$('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#f6efdd' : '#07131f');
  }
  OPG.setTheme = function (name) { OPG.state.theme = name; OPG.save(); applyTheme(); paint(); };
  OPG.toggleTheme = function () { OPG.setTheme(resolvedTheme() === 'light' ? 'dark' : 'light'); };

  // ---- motion: the device setting always wins when it asks for less; "Reduce motion" adds to it
  function applyMotion() {
    var deviceReduces = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    document.documentElement.setAttribute('data-motion', (OPG.state.motion === 'reduce' || deviceReduces) ? 'reduce' : 'full');
  }

  // ---- reset (also used by the button on the home page)
  OPG.resetProgress = function () {
    return OPG.ask({
      title: OPG.t('ask_reset_title'), text: OPG.t('ask_reset_text'),
      buttons: [{ label: OPG.t('ask_cancel'), value: 'cancel' }, { label: OPG.t('ask_reset_yes'), value: 'yes', kind: 'danger' }]
    }).then(function (v) {
      if (v !== 'yes') return;
      OPG.state.done = {};
      OPG.save();
      OPG.emit('progress');
    });
  };

  function setSwitch(btn, on) {
    btn.setAttribute('aria-checked', String(on));
    var st = btn.querySelector('.state');
    if (st) st.textContent = st.getAttribute(on ? 'data-on' : 'data-off');
  }
  function paint() {
    OPG.$$('[data-theme-set]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-theme-set') === OPG.state.theme)); });
    var sw = {
      sound: OPG.state.sound,
      motion: OPG.state.motion === 'reduce',
      fog: !OPG.state.reveal
    };
    OPG.$$('[data-setting]').forEach(function (b) { setSwitch(b, !!sw[b.getAttribute('data-setting')]); });
  }

  OPG.init(function () {
    applyTheme();
    applyMotion();
    if (window.matchMedia) {
      var onChange = function () { if (OPG.state.theme === 'auto') applyTheme(); applyMotion(); };
      ['(prefers-color-scheme: light)', '(prefers-reduced-motion: reduce)'].forEach(function (q) {
        var m = matchMedia(q);
        if (m.addEventListener) m.addEventListener('change', onChange); else if (m.addListener) m.addListener(onChange);
      });
    }

    document.addEventListener('click', function (e) {
      var th = e.target.closest && e.target.closest('[data-theme-set]');
      if (th) { OPG.setTheme(th.getAttribute('data-theme-set')); return; }
      var sw = e.target.closest && e.target.closest('[data-setting]');
      if (!sw) return;
      var key = sw.getAttribute('data-setting');
      if (key === 'sound') OPG.setSound(!OPG.state.sound);
      else if (key === 'motion') { OPG.state.motion = OPG.state.motion === 'reduce' ? 'auto' : 'reduce'; OPG.save(); applyMotion(); }
      else if (key === 'fog') { OPG.state.reveal = !OPG.state.reveal; OPG.save(); OPG.emit('progress'); }
      paint();
    });

    OPG.acts.reset = function () { if (OPG.drawer) OPG.drawer.close(); OPG.resetProgress(); };
    OPG.on('progress', paint);
    paint();
  });
})();

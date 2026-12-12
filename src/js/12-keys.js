/* =======================================================================
   12. KEYS + CONTROLLER - keyboard shortcuts and Xbox-controller navigation
   Both do the same jobs through the same small list of actions (OPG.keys.*), so they always agree.
   The shortcuts are listed in the "Keyboard and controller help" window (in render.js).
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG;
  var cursor = null; // the step that is highlighted for the keyboard / controller

  function onSagaPage() { return !!OPG.$('#voyageWrap'); }
  function sagaIdx() { return Number(document.body.getAttribute('data-saga-index')); }
  function behavior() { return OPG.reduced() ? 'auto' : 'smooth'; }
  function overlayOpen() { return OPG.modal.isOpen() || (OPG.$('#drawer') && OPG.$('#drawer').classList.contains('is-open')); }

  // ---- the highlighted step
  function visibleSteps() { return OPG.$$('#voyageWrap .step').filter(function (s) { return !s.hidden && !(s.closest('.step-group') && s.closest('.step-group').hidden); }); }
  function setCursor(el, scroll) {
    if (cursor) cursor.classList.remove('is-cursor');
    cursor = el;
    if (!el) return;
    var g = el.closest('details.group');
    if (g) g.open = true;
    el.classList.add('is-cursor');
    el.setAttribute('tabindex', '-1');
    try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    if (scroll) el.scrollIntoView({ behavior: behavior(), block: 'center' });
  }
  function myPlace() {
    var next = OPG.nextStep(sagaIdx());
    return next ? document.getElementById(next.id) : null;
  }
  function move(dir) {
    if (!onSagaPage()) return;
    var list = visibleSteps();
    if (!list.length) return;
    var i = cursor ? list.indexOf(cursor) : -1;
    if (i < 0) { setCursor(myPlace() || list[0], true); return; }
    setCursor(list[Math.max(0, Math.min(list.length - 1, i + dir))], true);
  }
  function tick() {
    if (!onSagaPage()) return;
    if (!cursor) { setCursor(myPlace(), true); return; } // first press: just show where you are
    var cb = OPG.$('input[data-done]', cursor);
    if (!cb) return; // skip-steps have no box
    cb.checked = !cb.checked;
    cb.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function gotoPlace() {
    if (onSagaPage()) {
      var next = OPG.nextStep(sagaIdx());
      if (!next) { OPG.toast(OPG.t('jump_done')); return; }
      setCursor(document.getElementById(next.id), true);
    } else {
      var c = OPG.$('#continueBtn');
      if (c) c.click();
    }
  }
  function click(sel) { var a = OPG.$(sel); if (a) a.click(); }
  function sagaStep(dir) { click(dir > 0 ? '.saga-nav a.next' : '.saga-nav a:not(.next)'); }
  function home() { var a = document.createElement('a'); a.href = 'index.html#chart'; document.body.appendChild(a); a.click(); a.remove(); }
  function back() {
    if (OPG.modal.isOpen()) { OPG.modal.hide(); return; }
    if (overlayOpen()) { OPG.drawer.close(); return; }
    if (onSagaPage()) home();
  }

  OPG.keys = {
    next: function () { move(1); }, prev: function () { move(-1); }, tick: tick, place: gotoPlace,
    nextSaga: function () { sagaStep(1); }, prevSaga: function () { sagaStep(-1); },
    home: home, back: back,
    chart: function () { OPG.drawer.open('chart'); }, warnings: function () { OPG.drawer.open('warnings'); },
    settings: function () { OPG.drawer.open('settings'); }, theme: function () { OPG.toggleTheme(); },
    help: function () { OPG.acts.help(); }, search: function () { OPG.acts.search(); }
  };

  // ---- keyboard
  function typing(el) {
    return el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'checkbox' && el.type !== 'button');
  }
  var MAP = {
    '/': 'search', 'j': 'next', 'k': 'prev', 'x': 'tick', 'n': 'place', ']': 'nextSaga', '[': 'prevSaga',
    'h': 'home', 'c': 'chart', 'w': 'warnings', 's': 'settings', 't': 'theme', '?': 'help'
  };
  function onKey(e) {
    if (e.defaultPrevented) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key).toLowerCase() === 'k') { e.preventDefault(); OPG.keys.search(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (typing(e.target) || overlayOpen()) return;
    var name = MAP[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!name) return;
    e.preventDefault();
    OPG.keys[name]();
  }

  // ---- Xbox controller (standard layout): D-pad / left stick move, A ticks, B goes back
  var BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, VIEW: 8, MENU: 9, UP: 12, DOWN: 13 };
  var pressed = {}, nextRepeat = {}, looping = false, announced = false;
  function pads() { return (navigator.getGamepads ? Array.prototype.slice.call(navigator.getGamepads()) : []).filter(Boolean); }
  function held(pad, name) {
    var b = pad.buttons[BTN[name]];
    if (b && (b.pressed || b.value > 0.6)) return true;
    if (name === 'UP') return (pad.axes[1] || 0) < -0.6;
    if (name === 'DOWN') return (pad.axes[1] || 0) > 0.6;
    return false;
  }
  function press(name) {
    if (name === 'B') { back(); return; }
    if (overlayOpen()) return;
    var f = { UP: 'prev', DOWN: 'next', A: 'tick', Y: 'place', X: 'warnings', LB: 'prevSaga', RB: 'nextSaga', MENU: 'settings', VIEW: 'chart' }[name];
    if (f) OPG.keys[f]();
  }
  function poll(now) {
    var list = pads();
    if (!list.length) { looping = false; announced = false; return; }
    if (!document.hidden) {
      var pad = list[0];
      Object.keys(BTN).forEach(function (name) {
        var down = held(pad, name);
        if (down && !pressed[name]) {
          pressed[name] = true;
          nextRepeat[name] = now + 420;
          press(name);
        } else if (down && (name === 'UP' || name === 'DOWN') && now >= nextRepeat[name]) {
          nextRepeat[name] = now + 130; // holding up / down keeps moving
          press(name);
        } else if (!down) pressed[name] = false;
      });
    }
    requestAnimationFrame(poll);
  }
  function startPad() {
    if (!announced) { announced = true; OPG.toast(OPG.t('pad_connected')); }
    if (!looping) { looping = true; requestAnimationFrame(poll); }
  }

  OPG.init(function () {
    document.addEventListener('keydown', onKey);
    // clicking a step with the mouse moves the highlight there too
    document.addEventListener('click', function (e) {
      var s = e.target.closest && e.target.closest('#voyageWrap .step');
      if (s && s !== cursor && !e.target.closest('a, button')) setCursor(s, false);
    });
    OPG.on('focusstep', function (id) { var el = document.getElementById(id); if (el) setCursor(el, false); });
    window.addEventListener('gamepadconnected', startPad);
    window.addEventListener('gamepaddisconnected', function () { if (!pads().length) { looping = false; announced = false; } });
    if (pads().length) startPad();
  });
})();

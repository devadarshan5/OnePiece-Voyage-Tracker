/* =======================================================================
   7. SAGA PAGE - filters, the ship that marks your place, spoiler notes, jumping to a step
   Only runs on saga pages (it looks for #voyageWrap first).
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG;
  var wrap, ship, fill, sagaIdx;

  // ---- 1. filter chips (Episodes / Movies / ...)
  function visible(step) {
    var f = OPG.state.filters, cat = step.getAttribute('data-cat');
    if (!f[cat]) return false;
    if (step.getAttribute('data-optional') === '1' && !f.optional) return false;
    if (f.hideDone && step.getAttribute('data-kind') !== 'skip' && OPG.state.done[step.id]) return false;
    return true;
  }
  function applyFilters() {
    OPG.$$('.step', wrap).forEach(function (s) { s.hidden = !visible(s); });
    OPG.$$('.step-group', wrap).forEach(function (g) {
      g.hidden = OPG.$$('.step', g).every(function (s) { return s.hidden; });
    });
    OPG.$$('.chip').forEach(function (c) { c.setAttribute('aria-pressed', String(!!OPG.state.filters[c.getAttribute('data-f')])); });
    OPG.$$('.sp-body', wrap).forEach(function (b) { b.hidden = !OPG.state.filters.spoilers; });
    OPG.$$('[data-reveal]', wrap).forEach(function (b) { b.textContent = OPG.t(OPG.state.filters.spoilers ? 'spoiler_hide' : 'spoiler_show'); });
    placeShip();
  }

  // ---- 2. the ship rests on your next step and the spine fills up to it
  function anchorFor(el) {
    if (!el) return null;
    if (el.offsetParent !== null) return el;
    var g = el.closest('details.group');
    return g && g.offsetParent !== null ? g.querySelector('summary') : null;
  }
  function placeShip() {
    if (!ship) return;
    var next = OPG.nextStep(sagaIdx), top;
    var wr = wrap.getBoundingClientRect();
    if (next) {
      var el = anchorFor(document.getElementById(next.id));
      // if that step is filtered out, use the first visible step after it
      if (!el) {
        var all = OPG.$$('.step', wrap), at = all.indexOf(document.getElementById(next.id));
        for (var i = Math.max(at, 0); i < all.length && !el; i++) el = anchorFor(all[i]);
      }
      top = el ? el.getBoundingClientRect().top - wr.top + 12 : 0;
    } else {
      top = wr.height - 40; // everything in this saga is ticked: the ship has arrived
    }
    ship.style.top = Math.max(0, top) + 'px';
    fill.style.height = Math.max(0, top + 10) + 'px';
  }

  // ---- 3. jump to a step (from a link like #run-9-18, from search, or from the keyboard) and highlight it
  function focusStep(id) {
    var el = id && document.getElementById(id);
    if (!el || !el.classList.contains('step')) return false;
    if (el.hidden) { // a filter is hiding it: switch the filters back on
      ['eps', 'movie', 'spec', 'cover', 'extra', 'optional'].forEach(function (k) { OPG.state.filters[k] = true; });
      OPG.state.filters.hideDone = false;
      OPG.save();
      applyFilters();
    }
    var g = el.closest('details.group');
    if (g) g.open = true;
    el.classList.add('is-target');
    el.scrollIntoView({ behavior: OPG.reduced() ? 'auto' : 'smooth', block: 'center' });
    setTimeout(function () { el.classList.remove('is-target'); }, 4500);
    OPG.emit('focusstep', id);
    return true;
  }
  function focusHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (id && id.indexOf('progress=') !== 0) focusStep(id);
  }
  OPG.focusStep = function (id) { return wrap ? focusStep(id) : false; };

  OPG.init(function () {
    wrap = OPG.$('#voyageWrap');
    if (!wrap) return;
    ship = OPG.$('#ship');
    fill = OPG.$('#spineFill');
    sagaIdx = Number(document.body.getAttribute('data-saga-index'));

    // filter chips
    OPG.$('#filters').addEventListener('click', function (e) {
      var c = e.target.closest && e.target.closest('.chip');
      if (!c) return;
      var k = c.getAttribute('data-f');
      OPG.state.filters[k] = !OPG.state.filters[k];
      OPG.save();
      applyFilters();
      OPG.sound.tick();
    });

    // per-card spoiler notes
    wrap.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-reveal]');
      if (!b) return;
      var body = b.parentNode.querySelector('.sp-body');
      body.hidden = !body.hidden;
      b.textContent = OPG.t(body.hidden ? 'spoiler_show' : 'spoiler_hide');
    });

    // "Go to my place" button in the progress strip
    var jump = OPG.$('#jumpNext');
    if (jump) jump.addEventListener('click', function () {
      var next = OPG.nextStep(sagaIdx);
      if (!next) { OPG.toast(OPG.t('jump_done')); return; }
      var el = anchorFor(document.getElementById(next.id));
      if (el) el.scrollIntoView({ behavior: OPG.reduced() ? 'auto' : 'smooth', block: 'center' });
    });

    OPG.on('progress', function () { if (OPG.state.filters.hideDone) applyFilters(); else placeShip(); });
    wrap.addEventListener('toggle', placeShip, true);
    var t;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(placeShip, 100); });
    window.addEventListener('load', function () { placeShip(); focusHash(); });
    window.addEventListener('hashchange', focusHash);

    applyFilters();
    focusHash();
  });
})();

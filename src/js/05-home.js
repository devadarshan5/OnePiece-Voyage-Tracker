/* =======================================================================
   6. HOME PAGE - the chart route, "continue", "reveal", and "where am I?"
   Only runs on index.html (it looks for #routeWrap first).
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG, D = OPG.data;

  // ---- the dashed route drawn through the island cards
  function highestStarted() {
    var hi = 0;
    D.sagas.forEach(function (s, i) { if (OPG.stats(i).done > 0) hi = i; });
    return hi;
  }
  function drawRoute() {
    var wrap = OPG.$('#routeWrap');
    var cards = OPG.$$('.island', wrap);
    if (!cards.length) return;
    var wr = wrap.getBoundingClientRect();
    var pts = cards.map(function (c) {
      var r = c.getBoundingClientRect();
      return [r.left - wr.left + r.width / 2, r.top - wr.top + r.height / 2];
    });
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], my = ((a[1] + b[1]) / 2).toFixed(1);
      d += ' C' + a[0].toFixed(1) + ' ' + my + ' ' + b[0].toFixed(1) + ' ' + my + ' ' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
    }
    OPG.$('#routeSvg').setAttribute('viewBox', '0 0 ' + wr.width.toFixed(0) + ' ' + wr.height.toFixed(0));
    OPG.$('#routeBase').setAttribute('d', d);
    OPG.$('#routeDone').setAttribute('d', d);
    paintRoute();
  }
  function paintRoute() {
    var done = OPG.$('#routeDone');
    if (!done || !done.getAttribute('d')) return;
    var len = done.getTotalLength();
    var hi = highestStarted(), s = OPG.stats(hi);
    var started = OPG.stats().done > 0;
    var frac = started ? Math.min(1, (hi + (s.total ? s.done / s.total : 0)) / (D.sagas.length - 1)) : 0;
    done.style.strokeDasharray = (len * frac).toFixed(1) + ' ' + len.toFixed(1);
  }

  // ---- the "Continue" button follows your progress
  function paintContinue() {
    var btn = OPG.$('#continueBtn'), note = OPG.$('#continueNote');
    if (!btn) return;
    var next = OPG.nextStep(), any = OPG.stats().done > 0;
    var label = btn.querySelector('.lbl');
    if (!next) {
      label.textContent = OPG.t('cta_done');
      btn.setAttribute('href', D.sagas[D.sagas.length - 1].file);
      note.textContent = OPG.t('continue_done');
    } else {
      label.textContent = OPG.t(any ? 'cta_continue' : 'cta_start');
      btn.setAttribute('href', OPG.hrefOf(next));
      note.textContent = any ? OPG.t('continue_next', { label: next.label, saga: D.sagas[next.saga].name }) : OPG.t('continue_begins', { label: next.label });
    }
  }

  // ---- "Reveal the whole chart" toggle
  function paintReveal() {
    var b = OPG.$('#revealBtn');
    if (b) b.textContent = OPG.t(OPG.state.reveal ? 'chart_hide' : 'chart_reveal');
  }

  // ---- "Where am I?"  (type the last episode you watched)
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
  function renderWhere(n) {
    var out = OPG.$('#whereOut');
    out.hidden = false;
    if (!isFinite(n) || n < 1) { out.innerHTML = '<p>' + OPG.esc(OPG.t('where_type')) + '</p>'; return; }
    var hit = locate(n);
    if (!hit) { out.innerHTML = '<p>' + OPG.esc(OPG.t('where_unknown', { n: n })) + '</p>'; return; }
    var s = D.steps[hit.i], saga = D.sagas[s.saga], html = '';
    if (hit.how === 'run') {
      if (s.to === 'present') html += '<p>' + OPG.h('where_final', { label: s.label }) + '</p>';
      else if (n >= s.to) html += '<p>' + OPG.h('where_last', { n: n, label: s.label, saga: saga.name }) + '</p>';
      else html += '<p>' + OPG.h('where_inside', { label: s.label, saga: saga.name, to: s.to }) + '</p>';
      (s.warns || []).forEach(function (w) {
        if (w.to >= n) html += '<p class="warn"><span class="warn-flag">' + OPG.esc(OPG.t('warn_flag')) + '</span> ' +
          OPG.esc(OPG.t('where_warn', { opening: w.opening, range: Math.max(w.from, n) + '–' + w.to })) + '</p>';
      });
    } else if (hit.how === 'ep') {
      html += '<p>' + OPG.esc(OPG.t('where_optional', { n: n, saga: saga.name })) + '</p>';
    } else {
      var later = D.steps[OPG.stepIndex[s.later]];
      html += '<p>' + OPG.h('where_skipped', { n: n, later: later ? later.label : OPG.t('where_later_fallback') }) + '</p>';
    }
    var next = D.steps.slice(hit.i + 1, hit.i + 5);
    if (next.length && !(hit.how === 'run' && s.to === 'present')) {
      html += '<p>' + OPG.h('where_then') + '</p><ol>' + next.map(function (x) { return '<li>' + OPG.esc(x.label) + '</li>'; }).join('') + '</ol>';
    }
    html += '<div class="acts"><a class="btn btn-primary btn-sm" href="' + OPG.hrefOf(s) + '">' + OPG.esc(OPG.t('where_go')) + '</a>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-mark-before="' + hit.i + '" data-n="' + n + '">' + OPG.esc(OPG.t('where_mark')) + '</button></div>';
    out.innerHTML = html;
  }
  function markBefore(idx, n) {
    D.steps.forEach(function (st, i) {
      if (i < idx && st.req) OPG.state.done[st.id] = true;
    });
    var cur = D.steps[idx];
    if (cur.kind === 'run' && cur.to !== 'present' && n >= cur.to) OPG.state.done[cur.id] = true;
    OPG.save();
    OPG.emit('progress');
    OPG.toast(OPG.t('where_marked'));
  }

  OPG.init(function () {
    if (!OPG.$('#routeWrap')) return;

    OPG.$('#revealBtn').addEventListener('click', function () {
      OPG.state.reveal = !OPG.state.reveal;
      OPG.save();
      paintReveal();
      OPG.emit('progress');
    });
    OPG.$('#whereForm').addEventListener('submit', function (e) {
      e.preventDefault();
      renderWhere(parseInt(OPG.$('#ep').value, 10));
    });
    OPG.$('#whereOut').addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-mark-before]');
      if (b) markBefore(parseInt(b.getAttribute('data-mark-before'), 10), parseInt(b.getAttribute('data-n'), 10));
    });
    OPG.$('#resetBtn').addEventListener('click', function () {
      if (window.confirm(OPG.t('chart_reset_confirm'))) {
        OPG.state.done = {};
        OPG.save();
        OPG.emit('progress');
      }
    });

    OPG.on('progress', function () { paintContinue(); paintRoute(); paintReveal(); });
    var t;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(drawRoute, 120); });
    window.addEventListener('load', drawRoute);
    drawRoute();
  });
})();

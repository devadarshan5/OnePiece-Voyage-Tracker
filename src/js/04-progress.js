/* =======================================================================
   5. PROGRESS + FOG
   - ticking a "Watched" box saves it and updates every meter on the page
   - islands you haven't reached yet are hidden in fog (spoiler protection)
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG, D = OPG.data;

  // ---- fog: swap names for "Uncharted waters" on sagas you haven't reached
  function applyFog() {
    OPG.$$('[data-saga-idx]').forEach(function (el) {
      var idx = Number(el.getAttribute('data-saga-idx'));
      var clear = OPG.isRevealed(idx);
      el.classList.toggle('fogged', !clear);
      if (!clear) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled');
      // screen readers hear that the name is hidden on purpose (sighted visitors see the fog)
      var note = OPG.$('.fog-note', el);
      if (!clear) {
        if (!note) { note = document.createElement('span'); note.className = 'visually-hidden fog-note'; el.appendChild(note); }
        note.textContent = ' ' + OPG.t('fog_sr');
      } else if (note) note.remove();
      OPG.$$('[data-fog-label]', el).forEach(function (l) {
        l.textContent = clear ? l.getAttribute('data-real') : OPG.t(l.classList.contains('dr-range') || l.classList.contains('range') ? 'fog_range' : 'fog_name');
      });
    });
  }

  // clicking a fogged island explains instead of navigating
  function guardFog() {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('[data-saga-idx].fogged');
      if (!a) return;
      e.preventDefault();
      OPG.toast(OPG.t('fog_toast'));
    }, true);
  }

  // ---- meters: any element with data-saga-progress="N" (or data-total-progress)
  function paintMeters() {
    OPG.$$('[data-saga-progress]').forEach(function (m) {
      OPG.$('i', m).style.width = OPG.stats(Number(m.getAttribute('data-saga-progress'))).pct + '%';
    });
    OPG.$$('[data-saga-count]').forEach(function (t) {
      var s = OPG.stats(Number(t.getAttribute('data-saga-count')));
      t.textContent = OPG.t('steps_count', { done: s.done, total: s.total });
    });
    OPG.$$('[data-total-progress]').forEach(function (m) { OPG.$('i', m).style.width = OPG.stats().pct + '%'; });
    OPG.$$('[data-total-count]').forEach(function (t) {
      var s = OPG.stats();
      t.textContent = OPG.t('total_steps', { done: s.done, total: s.total, pct: s.pct });
    });
  }

  // ---- checkboxes on the saga pages
  function paintChecks() {
    OPG.$$('input[data-done]').forEach(function (cb) {
      var on = !!OPG.state.done[cb.getAttribute('data-done')];
      cb.checked = on;
      var card = cb.closest('.card');
      if (card) card.classList.toggle('done', on);
    });
  }

  OPG.init(function () {
    guardFog();
    document.addEventListener('change', function (e) {
      var cb = e.target;
      if (!cb.matches || !cb.matches('input[data-done]')) return;
      OPG.setDone(cb.getAttribute('data-done'), cb.checked);
      if (cb.checked) OPG.sound.chime(); else OPG.sound.undo();
    });
    OPG.on('progress', function () { paintChecks(); paintMeters(); applyFog(); });
  });
})();

/* =======================================================================
   2. SOUND - tiny synthesised blips (no audio files). Off until you press the button.
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG;
  var ctx = null;

  function audio() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, vol, delay, endFreq) {
    var c = audio();
    if (!c) return;
    var t = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.05, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  var Sound = {
    tick: function () { if (OPG.state.sound) tone(900, 0.05, 'square', 0.025); },
    chime: function () { if (OPG.state.sound) { tone(660, 0.14, 'sine', 0.06); tone(990, 0.24, 'sine', 0.05, 0.09); } },
    undo: function () { if (OPG.state.sound) tone(420, 0.12, 'sine', 0.05, 0, 300); },
    whoosh: function () { if (OPG.state.sound) tone(260, 0.45, 'sawtooth', 0.025, 0, 70); }
  };
  OPG.sound = Sound;

  OPG.init(function () {
    var btn = OPG.$('#soundToggle');
    if (!btn) return;
    function paint() {
      btn.setAttribute('aria-pressed', String(OPG.state.sound));
      btn.querySelector('.lbl').textContent = OPG.t(OPG.state.sound ? 'sound_on' : 'sound_off');
    }
    btn.addEventListener('click', function () {
      OPG.state.sound = !OPG.state.sound;
      OPG.save();
      paint();
      if (OPG.state.sound) Sound.chime();
    });
    paint();
  });
})();

/* =======================================================================
   3. PAGE WIPE - a wave of sea covers the screen between pages
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG;

  OPG.init(function () {
    var wipe = OPG.$('#wipe');

    // The browser's back button can restore the page from memory: put the wipe away again.
    window.addEventListener('pageshow', function (e) {
      if (e.persisted && wipe) wipe.classList.remove('is-leaving');
    });

    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download') || a.getAttribute('aria-disabled') === 'true') return;
      var href = a.getAttribute('href');
      if (!href || href.charAt(0) === '#' || /^(https?:|mailto:|tel:)/i.test(href)) return;
      // same page with a different #hash: let the browser scroll normally
      var url = new URL(a.href, location.href);
      if (url.pathname === location.pathname && url.hash) return;

      e.preventDefault();
      OPG.sound.whoosh();
      if (!wipe || OPG.reduceMotion) { location.href = a.href; return; }
      wipe.classList.add('is-leaving');
      setTimeout(function () { location.href = a.href; }, 480);
    });
  });
})();

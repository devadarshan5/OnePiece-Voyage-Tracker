/* =======================================================================
   8. DIALOGS - the pop-up windows (confirm box, help, search) and the click router for [data-act] buttons
   - OPG.ask({ title, text, buttons: [{ label, value, kind }] })  shows a confirm box and returns a Promise of the clicked value
   - OPG.modal.show(box) / OPG.modal.hide()                        open / close any pop-up window
   - OPG.acts.name = function () {}                               other files register what a [data-act="name"] button does
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG;
  var scrim, openBox = null, lastFocus = null, asking = null;
  OPG.acts = {};

  function focusables(root) {
    return OPG.$$('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])', root)
      .filter(function (el) { return !el.hidden && el.offsetParent !== null; });
  }
  function show(box, focusEl) {
    if (openBox && openBox !== box) hide(true);
    lastFocus = document.activeElement;
    scrim.hidden = false;
    box.hidden = false;
    openBox = box;
    (focusEl || box).focus();
  }
  function hide(keepFocus) {
    if (!openBox) return;
    var box = openBox;
    box.hidden = true;
    scrim.hidden = true;
    openBox = null;
    // let go of the cursor at once: a hidden box can keep it for a moment, and the keyboard shortcuts ignore keys while you are 'typing'
    if (box.contains(document.activeElement) && document.activeElement.blur) document.activeElement.blur();
    if (asking) { var done = asking; asking = null; done(null); }
    if (!keepFocus && lastFocus && lastFocus.focus) lastFocus.focus();
    OPG.emit('modalclosed', box.id);
  }
  OPG.modal = { show: show, hide: hide, isOpen: function () { return !!openBox; }, current: function () { return openBox; }, focusables: focusables };

  OPG.ask = function (o) {
    var box = OPG.$('#askBox');
    OPG.$('#askTitle').textContent = o.title;
    OPG.$('#askText').textContent = o.text || '';
    var acts = OPG.$('#askActs');
    acts.innerHTML = '';
    var first = null;
    return new Promise(function (resolve) {
      o.buttons.forEach(function (b, i) {
        var el = document.createElement('button');
        el.type = 'button';
        el.className = 'btn btn-sm ' + (b.kind === 'danger' ? 'btn-danger' : b.kind === 'primary' ? 'btn-primary' : 'btn-ghost');
        el.textContent = b.label;
        el.addEventListener('click', function () { asking = null; hide(); resolve(b.value); });
        acts.appendChild(el);
        if (!first || b.kind === 'primary') first = el;
      });
      asking = resolve;
      show(box, first);
    });
  };

  OPG.init(function () {
    scrim = OPG.$('#modalScrim');
    if (!scrim) return;

    document.addEventListener('click', function (e) {
      var act = e.target.closest && e.target.closest('[data-act]');
      if (act && OPG.acts[act.getAttribute('data-act')]) { e.preventDefault(); OPG.acts[act.getAttribute('data-act')](act); return; }
      if (e.target === scrim || (e.target.closest && e.target.closest('[data-close-modal]'))) hide();
    });

    // Escape closes the pop-up first (capture phase, before the drawer's own Escape handler); Tab stays inside it
    document.addEventListener('keydown', function (e) {
      var drawer = OPG.$('#drawer.is-open');
      var root = openBox || drawer;
      if (!root) return;
      if (e.key === 'Escape' && openBox) { e.stopImmediatePropagation(); e.preventDefault(); hide(); return; }
      if (e.key === 'Tab') {
        var f = focusables(root);
        if (!f.length) { e.preventDefault(); return; }
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && (i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
      }
    }, true);

    OPG.acts.help = function () {
      if (OPG.drawer) OPG.drawer.close();
      show(OPG.$('#helpBox'));
    };
  });
})();

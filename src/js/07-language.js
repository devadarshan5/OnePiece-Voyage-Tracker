/* =======================================================================
   8. LANGUAGE MENU - the globe button in the top bar
   - the menu is a plain <details> element, so it opens and closes without any script
   - this file adds three small comforts:
       1. choosing a language remembers it (the English home page then opens in that language)
       2. the link keeps your place: #run-93-135 stays #run-93-135 in the other language
       3. clicking elsewhere or pressing Escape closes the menu
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG;

  OPG.init(function () {
    var menu = OPG.$('#langMenu');
    if (!menu) return;

    // capture phase: this runs BEFORE the page-wipe script, so the link already has its final address
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[data-lang-link]');
      if (!a) return;
      OPG.state.lang = a.getAttribute('data-lang-link');
      OPG.save();
      var base = a.getAttribute('href').split('#')[0];
      a.setAttribute('href', base + location.hash);
    }, true);

    document.addEventListener('click', function (e) {
      if (menu.open && !menu.contains(e.target)) menu.open = false;
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.open) {
        menu.open = false;
        var s = menu.querySelector('summary');
        if (s) s.focus();
      }
    });
  });
})();

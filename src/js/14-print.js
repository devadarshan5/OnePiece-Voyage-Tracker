/* =======================================================================
   14. PRINT PAGE - the Print button, and "show what I've already watched" (draws the ticks from your progress)
   Only does anything on print.html.
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG;

  OPG.init(function () {
    var page = OPG.$('.print-page');
    if (!page) return;
    var fill = OPG.$('#fillDone');

    function paint() {
      page.classList.toggle('show-done', !!fill.checked);
      OPG.$$('[data-step]', page).forEach(function (li) { li.classList.toggle('is-done', !!OPG.state.done[li.getAttribute('data-step')]); });
    }
    OPG.acts.print = function () { paint(); window.print(); };
    fill.addEventListener('change', paint);
    OPG.on('progress', paint);
    paint();
  });
})();

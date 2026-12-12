/* =======================================================================
   11. SEARCH - the search pop-up: type a title ("Strong World") or an episode number (800 / "episode 800")
   - words are matched without caring about capitals or accents; every word you type must appear
   - names of sagas you haven't reached stay behind the fog: they are not searched and show as "Uncharted waters"
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG, D = OPG.data;
  var box, input, list, hint, results = [], sel = 0;

  // words people put in front of an episode number (all normalised: lower-case, no accents)
  var EP_WORDS = ['ep', 'eps', 'episode', 'episodes', 'no', 'nr', 'number', 'afl', 'aflevering', 'afleveringen', 'yugto', 'எபிசோட்', 'அத்தியாயம்'];

  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function sagaName(i) { return OPG.isRevealed(i) ? D.sagas[i].name : OPG.t('fog_name'); }

  var index = D.steps.map(function (s) { return norm(s.label); });
  var sagaIndex = D.sagas.map(function (s) { return norm(s.name); });

  function find(q) {
    var out = [], used = {};
    var tokens = norm(q).split(/[\s,.:;!?]+/).filter(Boolean);
    if (!tokens.length) return out;

    // 1. an episode number, with or without a word like "episode" in front
    var nums = tokens.filter(function (t) { return /^\d{1,4}$/.test(t); });
    var words = tokens.filter(function (t) { return !/^\d{1,4}$/.test(t); });
    if (nums.length === 1 && words.every(function (w) { return EP_WORDS.indexOf(w.replace(/^#/, '')) >= 0 || w === '#'; })) {
      var n = parseInt(nums[0], 10), hit = OPG.locate(n);
      if (hit) {
        var s = D.steps[hit.i];
        used[s.id] = true;
        out.push({ step: s, href: OPG.hrefOf(s), title: s.label, sub: OPG.t('search_ep', { n: n }) + ' · ' + sagaName(s.saga) });
      }
    }

    // 2. saga pages you've reached
    D.sagas.forEach(function (sg, i) {
      if (OPG.isRevealed(i) && tokens.every(function (t) { return sagaIndex[i].indexOf(t) >= 0; })) {
        out.push({ saga: i, href: sg.file, title: sg.name, sub: OPG.t('search_saga_hit') + ' · ' + OPG.t('episodes_range', { range: sg.range }) });
      }
    });

    // 3. step titles - titles that END with what you typed come first ("Strong World" finds the film before its short)
    var phrase = tokens.join(' '), found = [];
    for (var i = 0; i < D.steps.length; i++) {
      var st = D.steps[i];
      if (used[st.id]) continue;
      if (tokens.every(function (t) { return index[i].indexOf(t) >= 0; })) {
        var rank = (index[i].slice(-phrase.length) === phrase ? 2 : 0) + (index[i].indexOf(phrase) >= 0 ? 1 : 0);
        found.push({ rank: rank, at: i, item: { step: st, href: OPG.hrefOf(st), title: st.label, sub: sagaName(st.saga) } });
      }
    }
    found.sort(function (a, b) { return b.rank - a.rank || a.at - b.at; });
    return out.concat(found.slice(0, 30).map(function (f) { return f.item; }));
  }

  function paint() {
    var q = input.value.trim();
    results = q ? find(q) : [];
    sel = 0;
    if (!q) { list.innerHTML = ''; hint.hidden = false; hint.textContent = OPG.t('search_hint'); input.removeAttribute('aria-activedescendant'); return; }
    if (!results.length) {
      list.innerHTML = '<li class="search-none">' + OPG.esc(OPG.t('search_none')) + '</li>';
      hint.hidden = true;
      input.removeAttribute('aria-activedescendant');
      return;
    }
    hint.hidden = false;
    hint.textContent = OPG.t('search_hint');
    list.innerHTML = results.map(function (r, i) {
      return '<li role="option" id="sr-' + i + '" data-i="' + i + '" aria-selected="' + (i === 0) + '">' +
        '<span class="sr-title">' + OPG.esc(r.title) + '</span><span class="sr-sub">' + OPG.esc(r.sub) + '</span></li>';
    }).join('');
    input.setAttribute('aria-activedescendant', 'sr-0');
  }

  function select(i) {
    if (!results.length) return;
    sel = (i + results.length) % results.length;
    OPG.$$('li[role="option"]', list).forEach(function (li, k) { li.setAttribute('aria-selected', String(k === sel)); });
    var li = OPG.$('#sr-' + sel);
    input.setAttribute('aria-activedescendant', 'sr-' + sel);
    if (li && li.scrollIntoView) li.scrollIntoView({ block: 'nearest' });
  }

  /** go to a result: on the same page we scroll to the step, otherwise we open the page */
  function go(r) {
    OPG.modal.hide();
    var here = document.body.getAttribute('data-saga');
    if (r.step && OPG.focusStep && D.sagas[r.step.saga].id === here) {
      try { history.replaceState(null, '', '#' + r.step.id); } catch (e) { /* ignore */ }
      OPG.focusStep(r.step.id);
      return;
    }
    var a = document.createElement('a');
    a.href = r.href;
    document.body.appendChild(a);
    a.click(); // goes through the page-wipe like any other link
    a.remove();
  }

  OPG.acts.search = function () {
    if (OPG.drawer) OPG.drawer.close();
    OPG.modal.show(box, input);
    input.select();
    paint();
  };

  OPG.init(function () {
    box = OPG.$('#searchBox');
    if (!box) return;
    input = OPG.$('#searchInput'); list = OPG.$('#searchList'); hint = OPG.$('#searchHint');
    input.addEventListener('input', paint);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); select(sel + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); select(sel - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); if (results[sel]) go(results[sel]); }
    });
    list.addEventListener('click', function (e) {
      var li = e.target.closest && e.target.closest('li[data-i]');
      if (li) go(results[parseInt(li.getAttribute('data-i'), 10)]);
    });
    list.addEventListener('mousemove', function (e) {
      var li = e.target.closest && e.target.closest('li[data-i]');
      if (li && parseInt(li.getAttribute('data-i'), 10) !== sel) select(parseInt(li.getAttribute('data-i'), 10));
    });
    OPG.on('modalclosed', function (id) { if (id === 'searchBox') { input.value = ''; } });
  });
})();

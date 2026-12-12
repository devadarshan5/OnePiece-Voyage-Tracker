/* =======================================================================
   10. BACKUP - save your progress as a file, load it back, or share it as a link
   - the file is plain JSON: { app, format, saved, done: [step ids] }
   - the link is  .../index.html#progress=1.<three letters per watched step>
     (each step has a short code in the data file, so the link stays short and keeps working when the guide is updated)
   - opening such a link (or choosing a file) asks whether to replace your ticks or add to them
   ======================================================================= */
(function () {
  'use strict';
  var OPG = window.OPG, D = OPG.data;
  var APP = 'one-piece-watch-guide';
  var byCode = {};
  D.steps.forEach(function (s) { byCode[s.c] = s.id; });

  function doneIds() { return D.steps.filter(function (s) { return OPG.state.done[s.id]; }).map(function (s) { return s.id; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // ---- apply an incoming list of step ids (from a file or a link)
  function offer(ids, skipped) {
    var have = Object.keys(OPG.state.done).length;
    function apply(mode) {
      if (mode === 'replace') OPG.state.done = {};
      ids.forEach(function (id) { OPG.state.done[id] = true; });
      OPG.save();
      OPG.emit('progress');
      OPG.toast(OPG.t('import_done', { n: ids.length }) + (skipped ? ' ' + OPG.t('import_skipped', { n: skipped }) : ''));
    }
    if (!have) { apply('replace'); return Promise.resolve(); }
    return OPG.ask({
      title: OPG.t('ask_load_title'),
      text: OPG.t('ask_load_text', { n: ids.length, have: have }),
      buttons: [
        { label: OPG.t('ask_cancel'), value: null },
        { label: OPG.t('ask_merge'), value: 'merge' },
        { label: OPG.t('ask_replace'), value: 'replace', kind: 'primary' }
      ]
    }).then(function (v) { if (v) apply(v); });
  }

  // ---- 1. file
  function exportFile() {
    var ids = doneIds();
    if (!ids.length) { OPG.toast(OPG.t('backup_none')); return; }
    var d = new Date();
    var name = 'one-piece-progress-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.json';
    var blob = new Blob([JSON.stringify({ app: APP, format: 1, saved: d.toISOString(), done: ids }, null, 1)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; a.hidden = true;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
    OPG.toast(OPG.t('backup_saved', { n: ids.length }));
  }
  function readFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try { data = JSON.parse(String(reader.result)); } catch (e) { data = null; }
      if (!data || data.app !== APP || !Array.isArray(data.done)) { OPG.toast(OPG.t('import_bad')); return; }
      var ids = [], skipped = 0;
      data.done.forEach(function (id) {
        if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(OPG.stepIndex, id)) ids.push(id); else skipped++;
      });
      if (!ids.length) { OPG.toast(OPG.t('import_bad')); return; }
      offer(ids, skipped);
    };
    reader.onerror = function () { OPG.toast(OPG.t('import_bad')); };
    reader.readAsText(file);
  }

  // ---- 2. link
  function makeLink() {
    var codes = D.steps.filter(function (s) { return OPG.state.done[s.id]; }).map(function (s) { return s.c; }).join('');
    var u = new URL('index.html', location.href);
    u.search = ''; u.hash = '';
    return u.href + '#progress=1.' + codes;
  }
  function parseLink(hash) {
    var m = /^#progress=1\.([A-Za-z0-9_-]*)$/.exec(hash);
    if (!m) return null;
    var ids = [], skipped = 0, seen = {};
    for (var i = 0; i + 3 <= m[1].length; i += 3) {
      var id = byCode[m[1].substr(i, 3)];
      if (!id) skipped++; else if (!seen[id]) { seen[id] = 1; ids.push(id); }
    }
    return { ids: ids, skipped: skipped };
  }
  function shareLink() {
    if (!Object.keys(OPG.state.done).length) { OPG.toast(OPG.t('backup_none')); return; }
    var link = makeLink();
    var out = OPG.$('#shareOut'), box = OPG.$('#shareLink');
    function manual() {
      out.hidden = false; box.value = link; box.focus(); box.select();
      OPG.toast(OPG.t('backup_link_shown'));
    }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(link).then(function () {
        box.value = link; out.hidden = false;
        OPG.toast(OPG.t('backup_link_copied'));
      }, manual);
    } else manual();
  }

  // a progress link in the address bar: offer it, then tidy the address
  function checkHash() {
    if (location.hash.indexOf('#progress=') !== 0) return;
    var parsed = parseLink(location.hash);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
    if (!parsed || !parsed.ids.length) { OPG.toast(OPG.t('import_bad')); return; }
    offer(parsed.ids, parsed.skipped);
  }

  OPG.progressLink = { make: makeLink, parse: parseLink };

  OPG.init(function () {
    OPG.acts.export = exportFile;
    OPG.acts.share = shareLink;
    OPG.acts.import = function () { OPG.$('#importFile').click(); };
    var input = OPG.$('#importFile');
    if (input) input.addEventListener('change', function () {
      if (input.files && input.files[0]) readFile(input.files[0]);
      input.value = '';
    });
    checkHash();
    window.addEventListener('hashchange', checkHash);
  });
})();

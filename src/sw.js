/* =======================================================================
   sw.js - the offline helper (a "service worker"). The build copies this file to the top of the site
   and fills in the two __WORDS__ below. Browsers run it in the background of the page.

   What it does, in plain words:
   - every page, picture and script you open is kept on your device as well
   - when the internet works, you always get the newest copy; when it doesn't, you get the kept copy
   - the "Save for offline use" button in Settings keeps a whole language in one go
   - the fonts (from Google Fonts) are kept too, so the guide looks right offline
   When the guide is updated, the old kept copies are thrown away automatically.
   ======================================================================= */
'use strict';
var BUILD = '__BUILD__';
var CORE = __CORE__;                 // small files every page needs (kept as soon as the helper installs)
var PAGES = 'opg-' + BUILD;          // pages + scripts + pictures of this version
var FONTS = 'opg-fonts';             // fonts survive updates

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(PAGES).then(function (c) {
    return Promise.all(CORE.map(function (u) {
      return c.add(new Request(new URL(u, self.registration.scope).href, { cache: 'reload' })).catch(function () { /* one missing file must not block the rest */ });
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('opg-') === 0 && k !== PAGES && k !== FONTS; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/** a page can be asked for as ".../" or ".../index.html": look for both */
function variants(url) {
  var u = String(url).split('#')[0].split('?')[0], out = [u];
  if (/\/$/.test(u)) out.push(u + 'index.html');
  else if (/\/index\.html$/.test(u)) out.push(u.replace(/index\.html$/, ''));
  return out;
}
function lookup(cache, url) {
  return variants(url).reduce(function (p, v) { return p.then(function (hit) { return hit || cache.match(v); }); }, Promise.resolve(null));
}

function isFont(url) { return url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'; }
function storable(res) { return res && (res.status === 200 || res.type === 'opaque'); }

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  if (isFont(url)) { // fonts: use the kept copy at once, refresh it quietly
    e.respondWith(caches.open(FONTS).then(function (c) {
      return c.match(req).then(function (hit) {
        var fresh = fetch(req).then(function (res) { if (storable(res)) c.put(req, res.clone()); return res; });
        return hit || fresh;
      });
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;

  // everything else on this site: newest copy first, kept copy when offline
  e.respondWith(caches.open(PAGES).then(function (c) {
    return fetch(req).then(function (res) {
      if (storable(res) && res.type === 'basic') c.put(req.mode === 'navigate' ? url.href.split('#')[0] : req, res.clone());
      return res;
    }).catch(function () {
      return lookup(c, req.url).then(function (hit) {
        if (hit) return hit;
        if (req.mode !== 'navigate') return Response.error();
        return lookup(c, new URL('index.html', req.url).href).then(function (home) {
          return home || new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Offline</title><body style="font:20px/1.5 Georgia,serif;padding:2rem;background:#07131f;color:#f3e7c8"><h1>Offline</h1><p>This page has not been saved yet. Open it once while online.</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        });
      });
    });
  }));
});

/** "Save for offline use": the page sends the addresses to keep (pages of one language, plus the font style sheet) */
self.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.type !== 'precache' || !e.ports[0]) return;
  var port = e.ports[0];
  e.waitUntil(Promise.all([caches.open(PAGES), caches.open(FONTS)]).then(function (both) {
    var pages = both[0], fonts = both[1];
    var jobs = (d.urls || []).map(function (u) {
      return fetch(new Request(u, { cache: 'reload' })).then(function (res) {
        if (!res.ok) throw new Error(u);
        return pages.put(u, res);
      });
    });
    (d.fonts || []).forEach(function (u) { // the style sheet names the font files: keep those too
      jobs.push(fetch(u, { mode: 'cors' }).then(function (res) {
        return res.clone().text().then(function (css) {
          var files = css.match(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g) || [];
          return fonts.put(u, res).then(function () {
            return Promise.all(files.map(function (f) { return fonts.match(f).then(function (h) { return h || fetch(f, { mode: 'cors' }).then(function (r) { return fonts.put(f, r); }); }); }));
          });
        });
      }).catch(function () { /* fonts are a bonus: the guide still works without them */ }));
    });
    return Promise.all(jobs);
  }).then(function () { port.postMessage({ ok: true }); }, function () { port.postMessage({ ok: false }); }));
});

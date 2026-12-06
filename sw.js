// Keeps the app itself on the phone so it opens even with no signal.
// Only the app's own files (and fonts / recipe photos) are cached — never data requests to Google.
var CACHE = 'hub-20261206151349';
var SHELL = ['./', './index.html', './icon-180.png', './icon-512.png', './manifest.webmanifest'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return; // data calls are POSTs: always live
  var url = new URL(req.url);

  // The app page: use the network when it answers quickly (so updates arrive), else the saved copy.
  if (req.mode === 'navigate' && url.origin === location.origin) {
    e.respondWith(new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () {
        caches.match('./index.html').then(function (hit) { if (hit && !done) { done = true; resolve(hit); } });
      }, 3000);
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
        clearTimeout(timer);
        if (!done) { done = true; resolve(res); }
      }, function () {
        clearTimeout(timer);
        caches.match('./index.html').then(function (hit) { if (!done) { done = true; resolve(hit || Response.error()); } });
      });
    }));
    return;
  }

  // Icons, fonts and recipe photos: show the saved copy straight away, refresh it in the background.
  var cacheable = url.origin === location.origin ||
    /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname) ||
    url.hostname === 'drive.google.com' || /\.googleusercontent\.com$/.test(url.hostname);
  if (url.hostname === 'script.googleusercontent.com' || url.hostname === 'script.google.com') cacheable = false; // data: never cached
  if (!cacheable) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res.ok || res.type === 'opaque') c.put(req, res.clone());
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    });
  }));
});

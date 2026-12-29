/* Service worker for MyNursings (mynursings.in)
 *
 *  - Pages, questions.js and other site files: always fetched fresh from the
 *    internet first, so your updates show straight away. A copy is kept so
 *    the site still opens (and MCQ practice still works) without internet.
 *  - Icons and images: served from the saved copy for speed.
 *  - PDFs and the PDF viewer are never saved to the phone.
 *  - Page never opened before + no internet = offline.html.
 *
 * If you change this file, raise CACHE_VERSION (v1 -> v2).
 */
const CACHE_VERSION = 'v8';
const CACHE_NAME = `mynursing-${CACHE_VERSION}`;

const PRECACHE = [
  '/',
  '/offline.html',
  '/assets/app.js',
  '/assets/site.css',
  '/calculators/',
  '/revision/',
  '/revision/data-flash.js',
  '/revision/data-terms.js',
  '/revision/data-abbr.js',
  '/revision/data-drugs.js',
  '/revision/data-clinical.js',
  '/chapters.js',
  '/qimg.js',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('mynursing-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

const IMAGE_RE = /\.(png|jpe?g|gif|webp|svg|ico)$/i;

function cacheKey(request) {
  // one saved copy per address, ignoring ?query
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  return url.href;
}

async function networkFirst(request, isPage) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const fresh = await fetch(request);
    if (fresh.ok && fresh.type === 'basic') {
      await cache.put(cacheKey(request), fresh.clone());
    }
    return fresh;
  } catch (err) {
    const saved = await cache.match(cacheKey(request));
    if (saved) return saved;
    if (isPage) return cache.match('/offline.html');
    return Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(cacheKey(request));
  if (saved) return saved;
  const fresh = await fetch(request);
  if (fresh.ok && fresh.type === 'basic') {
    await cache.put(cacheKey(request), fresh.clone());
  }
  return fresh;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;         // Google Fonts etc.: browser handles
  const path = url.pathname.toLowerCase();
  if (path.endsWith('.pdf') || path.startsWith('/pdfjs/')) return; // never saved offline

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, true));
  } else if (IMAGE_RE.test(path)) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request, false));
  }
});

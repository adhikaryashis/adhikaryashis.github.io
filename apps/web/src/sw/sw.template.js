/**
 * Service worker — IMMUTABLE ASSET CACHE ONLY.
 *
 * GitHub Pages sends short cache lifetimes for every file, so repeat visits
 * would re-validate large 3D assets. This worker serves content-addressed or
 * versioned URLs cache-first. It never intercepts HTML, RSC payloads (.txt),
 * the sitemap, or anything not listed in IMMUTABLE_PREFIXES — those always go
 * to the network, so content updates are never hidden by the worker.
 *
 * Generated from apps/web/src/sw/sw.template.js by automation/src/sw/build-sw.ts.
 */
const BASE = __SW_BASE_PATH__;
const VERSION = __SW_VERSION__;
const KILL = __SW_KILL__;

const STATIC_CACHE = `studio-static-${VERSION}`;
const HEAVY_CACHE = `studio-3d-${VERSION}`;
const HEAVY_LIMIT_BYTES = 150 * 1024 * 1024;

const IMMUTABLE_PREFIXES = [
  `${BASE}/_next/static/`,
  `${BASE}/media/`,
  `${BASE}/vendor/three-`,
  `${BASE}/environments/`,
];
const HEAVY_PATTERN = /\.(glb|gltf|ktx2|hdr|bin|wasm)$/i;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith('studio-') && (KILL || !name.endsWith(VERSION)))
          .map((name) => caches.delete(name)),
      );
      if (KILL) {
        await self.registration.unregister();
        const clients = await self.clients.matchAll({ type: 'window' });
        clients.forEach((client) => client.navigate(client.url));
        return;
      }
      await self.clients.claim();
    })(),
  );
});

function isImmutable(url) {
  if (url.origin !== self.location.origin) return false;
  // Published environments are only immutable inside a version folder: /environments/<id>/<version>/...
  if (url.pathname.startsWith(`${BASE}/environments/`)) {
    return /\/environments\/[^/]+\/[^/]+\/.+/.test(url.pathname);
  }
  return IMMUTABLE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

async function trimHeavyCache(cache) {
  const requests = await cache.keys();
  const sizes = await Promise.all(
    requests.map(async (request) => {
      const response = await cache.match(request);
      const length = Number(response?.headers.get('content-length') ?? 0);
      return { request, length: Number.isFinite(length) ? length : 0 };
    }),
  );
  let total = sizes.reduce((sum, entry) => sum + entry.length, 0);
  // keys() returns insertion order; entries are re-inserted on use, so the head is least recently used.
  for (const entry of sizes) {
    if (total <= HEAVY_LIMIT_BYTES) break;
    await cache.delete(entry.request);
    total -= entry.length;
  }
}

async function cacheFirst(request, url) {
  const heavy = HEAVY_PATTERN.test(url.pathname);
  const cache = await caches.open(heavy ? HEAVY_CACHE : STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) {
    if (heavy) {
      // Refresh recency for LRU eviction.
      await cache.delete(request);
      await cache.put(request, cached.clone());
    }
    return cached;
  }
  const response = await fetch(request);
  if (response.ok && response.status === 200 && response.type === 'basic') {
    await cache.put(request, response.clone());
    if (heavy) await trimHeavyCache(cache);
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  if (KILL) return;
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (!isImmutable(url)) return; // network as usual — never cache HTML or RSC payloads
  event.respondWith(cacheFirst(request, url));
});

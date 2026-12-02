// Кэш меню отделён от других приложений на том же домене.
const SCOPE = self.registration.scope;
const CACHE_PREFIX = `menu-cache:${SCOPE}:`;
const CACHE_NAME = `${CACHE_PREFIX}v13`;
const INDEX_URL = new URL("./index.html", SCOPE).href;

// Пути относительные (от расположения sw.js), поэтому один и тот же
// файл работает и в /menu.github.io/, и в /Menubeta.github.io/
const ASSETS = [
  "./",
  "./index.html",
  "./logo_menu.png",
  "./apple-touch-icon.png",
  "./manifest.json",
  "./manrope-medium.woff2",
  "./manrope-semibold.woff2",
  "./manrope-bold.woff2",
  "./unbounded-semibold.woff2"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS.map(path => new Request(new URL(path, SCOPE), { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const oldKeys = keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME);
    await Promise.all(oldKeys.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(SCOPE)) return;

  const page = new URL(request.url);
  page.search = "";
  if (request.mode === "navigate" && (page.href === SCOPE || page.href === INDEX_URL)) {
    event.respondWith(loadMenuPage(request, page.href));
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const saved = await cache.match(request);
    return saved || fetch(request);
  })());
});

// Пробуем сеть даже при наличии кэша. При плохой связи открываем сохранённое меню.
async function loadMenuPage(request, key){
  const cache = await caches.open(CACHE_NAME);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  let response;
  try {
    response = await fetch(request, { cache: "reload", signal: controller.signal });
  } catch {
    return (await cache.match(key)) || Response.error();
  } finally {
    clearTimeout(timeout);
  }

  if (response.ok) {
    await cache.put(key, response.clone()).catch(() => {});
  } else if (response.status >= 500) {
    return (await cache.match(key)) || response;
  }
  return response;
}

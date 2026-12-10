// Tempo: работа без интернета.
// Сначала пробуем сеть (чтобы новая версия приходила сразу), но не дольше 3 секунд;
// если сети нет или она «висит» — мгновенно открываем сохранённую копию.
const CACHE = 'tempo-v6';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'tempo-icon-180.png', 'apple-touch-icon.png', 'favicon-32.png'];
const WAIT = 3000;

// Safari не принимает «редиректные» ответы из кэша для открытия страницы — делаем чистую копию.
function clean(r) {
  if (!r.redirected) return Promise.resolve(r);
  return r.blob().then((b) => new Response(b, { status: r.status, statusText: r.statusText, headers: r.headers }));
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all(FILES.map((f) =>
        fetch(f, { cache: 'reload' }).then(clean).then((r) => { if (r.ok) return c.put(f, r); }).catch(() => {})
      ))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const nav = req.mode === 'navigate';
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = nav
      ? (await cache.match('./')) || (await cache.match('index.html'))
      : await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(clean).then((r) => {
      if (r.ok) {
        if (nav) { cache.put('./', r.clone()); cache.put('index.html', r.clone()); }
        else cache.put(req, r.clone());
      }
      return r;
    });
    const bg = net.catch(() => null);
    e.waitUntil(bg);
    if (!cached) return net;
    const r = await Promise.race([bg, new Promise((res) => setTimeout(() => res(null), WAIT))]);
    return r && r.ok ? r : cached;
  })());
});

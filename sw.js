// Service worker: lưu sẵn toàn bộ game (kể cả 78 ảnh lá) để chơi offline.
// Đổi VERSION mỗi khi sửa file trong SHELL hoặc dữ liệu, để máy người chơi tải bản mới.
const VERSION = 'v15';
const CACHE = `hoc-tarot-${VERSION}`;

const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'app/main.js',
  'app/data.js',
  'app/i18n.js',
  'app/quiz.js',
  'app/srs.js',
  'app/streak.js',
  'app/dates.js',
  'app/storage.js',
  'app/style.css',
  'app/fonts/fonts.css',
  'app/fonts/be-vietnam-pro-400-latin.woff2',
  'app/fonts/be-vietnam-pro-400-vietnamese.woff2',
  'app/fonts/be-vietnam-pro-600-latin.woff2',
  'app/fonts/be-vietnam-pro-600-vietnamese.woff2',
  'app/fonts/playfair-display-700-latin.woff2',
  'app/fonts/playfair-display-700-vietnamese.woff2',
  'images/bg/nen.jpg',
  'app/icons/icon-192.png',
  'app/icons/icon-512.png',
  'app/icons/maskable-512.png',
  'app/icons/apple-touch-icon.png',
  'data/cards.json',
  'data/cards_en.json',
  'data/combos.json',
  'data/combos_en.json',
  'data/combo_questions.json',
  'data/themes.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    // Ảnh lá lấy theo id trong cards.json; thiếu ảnh nào thì bỏ qua, không làm hỏng cài đặt.
    const cards = await (await cache.match('data/cards.json')).json();
    await Promise.all(cards.map((c) => cache.add(`images/cards/${c.id}.jpg`).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('hoc-tarot-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Ảnh và phông chữ: lấy từ bộ nhớ trước. Còn lại (HTML, JS, CSS, JSON): thử mạng trước để có bản mới,
// mất mạng thì dùng bản đã lưu.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  if (/\/images\/|\.woff2$/.test(url.pathname)) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    })());
    return;
  }

  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') return caches.match('index.html');
      throw err;
    }
  })());
});

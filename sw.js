// Time Keeper Web のオフライン対応（Service Worker）
// - アプリ本体を端末に保存しておき、オフラインでも開けるようにする
// - オンラインのときは常に最新版を取りに行き（ページ本体はネット優先）、保存も更新する
// - VOICEVOX（127.0.0.1）など、別のサイトへの通信には手を出さない
// アプリのファイルを増やしたら APP_FILES に追加し、VERSION を上げる
const VERSION = 'v1';
const CACHE = `timekeeper-${VERSION}`;
const APP_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];
const NETWORK_TIMEOUT_MS = 3000;   // 会場の回線が遅いときは、待たずに保存した版を出す

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('timekeeper-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fetchWithTimeout(request, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    fetch(request).then(r => { clearTimeout(t); resolve(r); }, e => { clearTimeout(t); reject(e); });
  });
}

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;   // 別サイト（VOICEVOX など）はそのまま

  // ページ本体: ネット優先（最新版を表示）→ だめなら保存した版
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetchWithTimeout(req, NETWORK_TIMEOUT_MS);
        if (res.ok) {
          const c = await caches.open(CACHE);
          c.put('./index.html', res.clone());
        }
        return res;
      } catch (e) {
        return (await caches.match('./index.html')) || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }

  // それ以外（アイコン・manifest）: 保存した版をすぐ返し、裏で更新
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    const update = fetch(req).then(async res => {
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    }).catch(() => null);
    return cached || (await update) || Response.error();
  })());
});

// Cho phép mở app khi không có mạng (lưu sẵn giao diện)
const CACHE = 'phoido-v13';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/data.js', 'js/db.js', 'js/engine.js', 'js/weather.js', 'js/imaging.js', 'js/avatar.js', 'js/ai.js', 'js/classify.js', 'js/clip.js', 'js/realphoto.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    // mạng trước (để luôn có bản mới), mất mạng thì dùng bản lưu
    e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
  } else if (url.hostname.includes('jsdelivr') || url.hostname.includes('imgly')) {
    // thư viện + mô hình tách nền: lưu lại để lần sau không tải nữa
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open('phoido-models').then(c => c.put(e.request, copy)); }
      return r;
    })));
  }
});

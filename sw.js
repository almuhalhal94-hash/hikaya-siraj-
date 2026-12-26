// عامل الخدمة: الموقع يفتح بلا إنترنت بعد أول زيارة، ولا تبقى فيه نسخة قديمة.
// الكود والمحتوى: الشبكة أولًا دائمًا (بسؤال الخادم «هل تغيّر؟»)، والمحفوظ عند انقطاع الإنترنت فقط.
// الأغلفة والخطوط والأيقونات: المحفوظ فورًا، ثم يُحدَّث في الخلفية.
// الصوت والفيديو والتلاوات ونموذج التسميع لا تمر من هنا (ملفات كبيرة وتشغيلها مجزّأ).
const CACHE = 'siraj-1';
const ROOT = new URL('./', self.location).pathname;
const kind = url => {
  const u = new URL(url);
  if (u.origin !== self.location.origin || !u.pathname.startsWith(ROOT)) return '';
  const p = u.pathname.slice(ROOT.length);
  if (/^assets\/(thumbs|fonts|icons|svg)\//.test(p)) return 'still';
  return p === '' || p === 'index.html' || p === 'manifest.webmanifest' || /^(js|css|content)\//.test(p) ? 'core' : '';
};
const keep = async (req, res) => { if (res.ok) await (await caches.open(CACHE)).put(req, res); };

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('siraj-') && !k.startsWith('siraj-asr') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', e => {
  const urls = (e.data?.keep || []).filter(kind);
  e.waitUntil(Promise.all(urls.map(async u => {
    if (!await caches.match(u)) await fetch(u).then(r => keep(u, r)).catch(() => {});
  })));
});

self.addEventListener('fetch', e => {
  const req = e.request, k = req.method === 'GET' && !req.headers.has('range') && kind(req.url);
  if (!k) return;
  const net = fetch(req, { cache: 'no-cache' }).then(res => { e.waitUntil(keep(req, res.clone())); return res; });
  if (k === 'core') {
    e.respondWith(net.catch(async err => {
      const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (hit) return hit;
      throw err;
    }));
  } else {
    e.waitUntil(net.catch(() => {}));
    e.respondWith(caches.match(req).then(hit => hit || net));
  }
});

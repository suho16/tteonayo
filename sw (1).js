/* 오프라인에서도 열리도록 화면 파일을 저장. 축제 데이터는 항상 새로 받고 실패하면 저장본 사용 */
const CACHE = "tteonayo-v4";
const SHELL = ["./", "index.html", "style.css", "app.js", "places.json", "manifest.webmanifest",
  "logo.png", "icon-192.png", "header_spring.jpg", "header_summer.jpg", "header_fall.jpg", "header_winter.jpg"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;          // 축제 데이터·사진은 브라우저가 알아서
  e.respondWith(
    fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match("index.html")))
  );
});

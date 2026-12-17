// Page and code: newest first. Large fixed files: kept after the first use, so the app opens offline.
const C='ayat-2',BIG=/(quran\.json|fonts\.css|mediabunny\.js|\/ocr\/|\.png)$/;
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(['./','app.js','fonts.css','mediabunny.js','quran.json','icon-192.png?v=2'])))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const net=()=>fetch(e.request).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r});
  e.respondWith(BIG.test(u.pathname)?caches.match(e.request).then(r=>r||net()):net().catch(()=>caches.match(e.request).then(r=>r||caches.match('./'))))});

const CACHE='kulaib-admin-shell-v15';
const SHELL=['./','./index.html','./admin.css','./analytics.html','./analytics.mjs','./analytics-core.mjs','./editor.mjs','./core.mjs','./media-links.mjs','./publish.mjs','./lifecycle.mjs','./qr.mjs','./manifest.webmanifest','./icon-192.svg','./icon-512.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kulaib-admin-shell-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!SHELL.some(s=>new URL(s,self.registration.scope).href===e.request.url))return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(e.request,copy)))}return r}).catch(()=>caches.match(e.request)))});

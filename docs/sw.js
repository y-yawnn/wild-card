/* Keeps a copy of the app on the device so that it opens without internet, and serves the person's own pictures from its database. */
const CACHE='planner-b66e398ae4',FILES=["app.js", "art.js", "cloud.js", "fonts.css", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "jersey-10-ext.woff2", "jersey-10.woff2", "jersey-15-ext.woff2", "jersey-15.woff2", "katex.js", "lang-th.js", "lang.js", "local.js", "manifest.webmanifest", "sky.js", "store.js", "style.css", "thai-font.css", "tmdb.svg"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(K=>Promise.all(K.filter(k=>k.startsWith('planner-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>clients.claim())));
const picture=id=>new Promise(ok=>{const none=()=>ok(new Response('',{status:404})),r=indexedDB.open('chief-of-staff');r.onupgradeneeded=()=>{r.transaction.abort()};r.onerror=none;
  r.onsuccess=()=>{const d=r.result;try{const g=d.transaction('pics').objectStore('pics').get(id);g.onsuccess=()=>{d.close();g.result?ok(new Response(g.result,{headers:{'content-type':g.result.type||'image/jpeg'}})):none()};g.onerror=()=>{d.close();none()}}catch{d.close();none()}}});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const m=u.pathname.match(/\/_blob\/([\w-]{8,64})$/);if(m)return e.respondWith(picture(m[1]));
  e.respondWith(caches.open(CACHE).then(c=>c.match(e.request.mode==='navigate'?'index.html':e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});

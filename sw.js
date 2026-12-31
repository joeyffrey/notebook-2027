/* Offline copy of the app. Pages come fresh from the network when there is one. */
const NAME='notebook-a3e4b511';
const FILES=['./','index.html','store.js','manifest.webmanifest','cover.png','icon-180.png','icon-192.png','icon-512.png','fonts/chakra-petch-latin-500-normal.woff2','fonts/chakra-petch-latin-600-normal.woff2','fonts/ibm-plex-mono-latin-400-normal.woff2','fonts/ibm-plex-mono-latin-500-normal.woff2','fonts/ibm-plex-mono-latin-600-normal.woff2','fonts/jost-latin-500-normal.woff2','fonts/michroma-latin-400-normal.woff2'];
self.addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('notebook-')&&n!==NAME).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  const saved=()=>caches.open(NAME).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html'):Response.error()));
  const fresh=fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const c=r.clone();caches.open(NAME).then(x=>x.put(e.request,c))}return r});
  e.respondWith(Promise.race([fresh,new Promise((_,no)=>setTimeout(no,2500))]).catch(()=>saved().then(r=>r.type==='error'?fresh:r)));
  e.waitUntil(fresh.catch(()=>{}));
});

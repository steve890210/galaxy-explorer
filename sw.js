/* 銀河探險家 service worker：把遊戲存在裝置裡，沒網路也能玩。
   更新遊戲時，把 CACHE 的版本號改掉（要跟 js/version.js 一樣）。 */
const CACHE='galaxy-1.0.0';
const FILES=['./','index.html','css/style.css','js/version.js','js/lib/three.min.js','js/content.js','js/zhuyin.js','js/textures.js','js/space.js','js/ui.js','js/cloud.js','js/pwa.js',
  'manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!=='galaxy-fonts'&&k!=='galaxy-libs').map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('message',e=>{if(e.data==='skipWaiting')self.skipWaiting();});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;const url=new URL(req.url);
  const lib=url.hostname==='www.gstatic.com'&&url.pathname.startsWith('/firebasejs/');
  if(lib||url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com'){
    e.respondWith(caches.open(lib?'galaxy-libs':'galaxy-fonts').then(c=>c.match(req).then(hit=>{const net=fetch(req).then(r=>{c.put(req,r.clone());return r;}).catch(()=>hit);return hit||net;})));return;}
  if(url.origin!==location.origin)return;
  e.respondWith(caches.match(req,{ignoreSearch:true}).then(hit=>hit||fetch(req).then(r=>{if(r.ok){const cp=r.clone();caches.open(CACHE).then(c=>c.put(req,cp));}return r;}).catch(()=>caches.match('index.html'))));
});

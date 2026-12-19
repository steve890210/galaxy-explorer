'use strict';
/* ================= 離線（網頁 App）與版本更新 =================
   1. 第一次打開時，service worker 把遊戲檔案存在裝置裡，之後沒網路也能玩。
   2. 有新版本時不打斷遊戲：標題畫面和選單會出現「🆕 更新到新版本」，由大人決定什麼時候更新。 */
window.UPDATE_READY=false;
let swWaiting=null;
function markUpdate(w){swWaiting=w;window.UPDATE_READY=true;if(!document.getElementById('title').hidden)showTitle();}
function applyUpdate(){if(!swWaiting){location.reload();return;}toast('更新中…');swWaiting.postMessage('skipWaiting');}
if('serviceWorker' in navigator&&location.protocol.startsWith('http')){
  let reloading=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloading)return;reloading=true;location.reload();});
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('sw.js').then(reg=>{
      if(reg.waiting&&navigator.serviceWorker.controller)markUpdate(reg.waiting);
      reg.addEventListener('updatefound',()=>{const w=reg.installing;if(!w)return;
        w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)markUpdate(w);});});
      setInterval(()=>reg.update().catch(()=>{}),30*60*1000);
    }).catch(()=>{});
  });
}
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});

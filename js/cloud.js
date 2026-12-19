'use strict';
/* ================= 雲端存檔（Google Firebase） =================
   - 大人用 Google 帳號登入一次，之後每個探險家的進度都會自動上傳。
   - 換一台裝置：登入同一個 Google 帳號 →「☁️ 雲端存檔」→「從雲端讀取」。
   - 資料位置：users/<自己的 uid>/explorers/<探險家 id>（安全規則見 firestore.rules）。
   - 還沒設定 Firebase 時，FB_CONFIG 是 null，遊戲照常可以玩，只是沒有雲端存檔。
   設定方法見 FIREBASE.md。下面這段是公開的網頁設定，不是密碼。 */
const FB_CONFIG=null;
const FB_VER='10.12.2';
const Cloud={ready:false,user:null,loading:null,auth:null,db:null,
  get configured(){return!!FB_CONFIG;},
  load(){if(!FB_CONFIG)return Promise.resolve(false);if(this.loading)return this.loading;
    this.loading=new Promise(res=>{const libs=['app','auth','firestore'];let i=0;
      const next=()=>{if(i>=libs.length){try{firebase.initializeApp(FB_CONFIG);this.auth=firebase.auth();this.db=firebase.firestore();
          this.db.enablePersistence({synchronizeTabs:true}).catch(()=>{});this.auth.onAuthStateChanged(u=>{this.user=u;});this.ready=true;}catch(e){console.warn(e);}res(this.ready);return;}
        const s=document.createElement('script');s.src=`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-${libs[i]}-compat.js`;
        s.onload=()=>{i++;next();};s.onerror=()=>{this.loading=null;res(false);};document.head.appendChild(s);};next();});
    return this.loading;},
  async waitUser(){if(!await this.load())return null;await new Promise(r=>{const off=this.auth.onAuthStateChanged(()=>{off();r();});});return this.user;},
  /* 要在手指點下去的同一瞬間呼叫，不然手機會把登入視窗擋掉 */
  signIn(){if(!this.ready)return Promise.reject(new Error('no-net'));const p=new firebase.auth.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
    return this.auth.signInWithPopup(p).then(r=>{this.user=r.user;return r.user;});},
  async signOut(){if(this.auth)await this.auth.signOut();this.user=null;},
  col(){return this.db.collection('users').doc(this.user.uid).collection('explorers');},
  async upload(p){if(!this.user)return false;await this.col().doc(p.id).set({data:JSON.stringify(p),savedAt:p.savedAt||Date.now(),name:p.name,ver:GAME_VERSION});return true;},
  async list(){const out=[];const snap=await this.col().get();snap.forEach(d=>{try{out.push(JSON.parse(d.data().data));}catch(e){}});return out;},
  autoUpload(p){if(!this.user||!p)return;this.upload(p).catch(()=>{});},
};
/* 打開遊戲時，如果之前登入過，就在背景連線，之後的存檔會自動上傳 */
if(FB_CONFIG)setTimeout(()=>Cloud.waitUser(),1500);

function cloudMenu(){
  if(!Cloud.configured){openSheet(L=>{L.in.innerHTML=`<h2>☁️ ${zy('雲端存檔',true)}</h2><p>${zy('雲端存檔還沒有設定好。請大人照著 FIREBASE.md 的步驟設定 Firebase。',true)}</p><p class="hint">${zy('沒有雲端存檔也可以玩，進度會存在這台裝置裡。',true)}</p>`;});return;}
  openSheet(L=>{
    const draw=async()=>{L.in.innerHTML=`<h2>☁️ ${zy('雲端存檔',true)}</h2><p>${zy('連線中…',true)}</p>`;
      const ok=await Cloud.load();if(ok)await Cloud.waitUser();
      if(!ok){L.in.innerHTML=`<h2>☁️ ${zy('雲端存檔',true)}</h2><p>${zy('現在沒有網路，暫時連不到雲端。',true)}</p>`;return;}
      const u=Cloud.user;
      L.in.innerHTML=`<h2>☁️ ${zy('雲端存檔',true)}</h2><p class="sub">${u?`已登入：${esc(u.displayName||'')}`:zy('大人用 Google 帳號登入一次，探險家的進度就會自動備份，換一台裝置也能接著玩。',true)}</p>
        <div class="menu">${u?`<button data-k="get">⬇️ ${zy('從雲端讀取',true)}</button><button data-k="put">⬆️ ${zy('全部上傳到雲端',true)}</button><button data-k="out">🚪 ${zy('登出',true)}</button>`
          :`<button data-k="in" class="on">🔑 ${zy('用 Google 登入',true)}</button>`}</div>`;
      L.in.querySelectorAll('[data-k]').forEach(b=>b.onclick=async()=>{const k=b.dataset.k;
        if(k==='in'){Cloud.signIn().then(()=>{toast('登入成功！☁️');uploadAll();draw();}).catch(e=>{if(e&&e.code!=='auth/popup-closed-by-user')toast('登入沒有成功，請再試一次');});}
        if(k==='out'){await Cloud.signOut();toast('已登出');draw();}
        if(k==='put'){await uploadAll();toast('☁️ 全部上傳好了');}
        if(k==='get'){try{const list=await Cloud.list();let n=0;for(const cp of list){const i=Store.data.profiles.findIndex(x=>x.id===cp.id);
              if(i<0){Store.data.profiles.push(cp);n++;}else if((cp.savedAt||0)>(Store.data.profiles[i].savedAt||0)){Store.data.profiles[i]=cp;if(Game.p&&Game.p.id===cp.id)Game.p=cp;n++;}}
            Store.save();toast(n?`☁️ 讀取了 ${n} 位探險家的進度`:'☁️ 這台裝置已經是最新的');if(!$('#title').hidden)showTitle();else refreshAll();}
          catch(e){toast('讀取失敗，請稍後再試');}}});};
    draw();});}
async function uploadAll(){for(const p of Store.data.profiles){try{await Cloud.upload(p);}catch(e){}}}

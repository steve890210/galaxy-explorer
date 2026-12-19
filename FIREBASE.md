# Firebase 雲端存檔設定（大人做一次就好）

沒有設定也能玩，進度會存在這台裝置裡。設定好以後，可以用 Google 帳號把每位探險家的進度備份到雲端，換一台 iPad 也能接著玩。

## 1. 建立 Firebase 專案
1. 打開 <https://console.firebase.google.com/>，按「新增專案」，名稱例如 `galaxy-explorer`
2. Google Analytics 可以不用開

## 2. 開啟 Google 登入
1. 左邊「建構」→「Authentication」→「開始使用」
2. 「登入方式」→ 選「Google」→ 啟用 → 儲存
3. 「設定」→「已授權的網域」→ 新增 `<你的 GitHub 帳號>.github.io`

## 3. 建立 Firestore 資料庫
1. 左邊「建構」→「Firestore Database」→「建立資料庫」
2. 位置選 `asia-east1`（台灣）→ 以「正式版模式」開始
3. 「規則」分頁：把本專案 `firestore.rules` 的內容整個貼上 → 發布

## 4. 把網頁設定貼進遊戲
1. 專案設定（齒輪）→「一般」→ 下面「你的應用程式」→ 按 `</>`（網頁）新增應用程式
2. 會看到一段 `firebaseConfig = { apiKey: ..., authDomain: ..., ... }`
3. 把它貼到 `js/cloud.js` 的 `const FB_CONFIG=null;`，改成：
   ```js
   const FB_CONFIG={apiKey:'...',authDomain:'...',projectId:'...',storageBucket:'...',messagingSenderId:'...',appId:'...'};
   ```
4. 這段是公開的網頁設定，不是密碼；真正保護資料的是第 3 步的安全規則。
5. 更新版本號（見 README「更新遊戲」）後推送到 GitHub。

## 資料放在哪裡
`users/<Google 帳號的 uid>/explorers/<探險家 id>`，每位探險家一份。

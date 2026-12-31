# M.Y.BEAUTY 香港面部護理 Demo

顧客網站、電郵密碼登入及管理後台共用一個 Cloudflare Worker。Cloudflare D1 儲存療程、價錢、分類、文字、優惠和新上載的照片。原有九款示範療程及相片隨專案提供。可用 Workers Free 配合免費的 `workers.dev` 網址，毋須啟用 R2 或購買域名。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/jloc-vibe/mybeauty-facial-demo)

## 用手機部署

1. [註冊 Cloudflare](https://dash.cloudflare.com/sign-up) 並驗證電郵。選擇免費方案。若提示設定 Workers 子網域，請選一個可用的名稱。
2. 按上方按鈕登入 Cloudflare，按提示連接 GitHub。Cloudflare 會複製本專案到你的 GitHub。請為新專案及新儲存庫選未使用的名稱，例如 `mybeauty-hk`。如有選項，可將新儲存庫設為私人。
3. 保留新建 D1 資料庫的選項，綁定名稱為 `DB`。請勿選用已有客戶資料的資料庫。
4. 在 Cloudflare 的密鑰欄位填寫 `ADMIN_EMAIL` 和 `ADMIN_PASSWORD`。使用店主管理員的電郵和 12 至 256 個字元的獨立密碼。只在 Cloudflare 輸入，切勿提交至 GitHub。如畫面沒有顯示這兩欄，部署後在該 Worker 的 **Settings → Variables and Secrets** 加入兩個 **Secret** 並套用。未設定兩者時後台會拒絕登入。
5. 建置指令使用 `npm run build`，部署指令使用 `npm run deploy`。按 **Deploy**，待成功後開啟 **Visit** 顯示的網址。若出現要求付款或升級方案的提示，請先停下來核對。
6. 顧客網址為新站首頁。店主管理網址是同一個網域的 `/admin/`。日後修改價錢、相片及文字，只需在管理頁儲存。毋須再部署。重複使用上方按鈕會建立另一份專案。

## 驗收與轉移

- 在後台改一項療程價錢並儲存，於另一部手機開啟新站確認更新，再改回原價。同步使用同一網域的 API，前台首次開啟即讀取資料，已開啟的前台每 20 秒檢查一次，切回頁面時亦會更新。連線中斷會顯示備用提示。
- 初次建置使用這個儲存庫內的公開示範資料。其他網站的帳密和登入狀態不會複製。請在切換前確認舊站沒有新改動。每個部署的資料庫互相獨立。
- 分支 `gh-pages` 維持舊版 GitHub Pages。待新站通過驗收，可將舊首頁和後台改為指向新站的固定轉址。切換後只在新站管理資料。
- 舊站已公開的預設圖片及示範文字仍會隨靜態檔案提供。請勿把私人或敏感內容放入示範資料或 Git。上載新圖片會經瀏覽器縮放，儲存為每張最多 1,250,000 bytes 的 JPEG。單一店主管理帳戶登入時限為 8 小時。如需更改登入資料，在 Cloudflare 更換對應 Secret 後重新部署，舊登入將失效。
- 免費方案受 [Workers 用量上限](https://developers.cloudflare.com/workers/platform/limits/) 和 [D1 用量上限](https://developers.cloudflare.com/d1/platform/limits/) 約束。請在 Cloudflare 留意請求、資料讀寫和容量。資料庫若接近限額，先備份再整理圖片。此專案沒有啟用付費方案的程式。

## 本機開發

使用 Node.js 22 或以上和 npm。執行 `npm ci` 及 `npm test`，以本機 Workers 和獨立 D1 模擬環境驗證。啟動本機網站前，複製 `.dev.vars.example` 為 `.dev.vars` 並填入測試資料，然後執行 `npm run dev`。

`wrangler.jsonc` 的全零資料庫 ID 是官方部署按鈕用的範本佔位值。[Deploy to Cloudflare](https://developers.cloudflare.com/workers/platform/deploy-buttons/) 會設定新資源。若手動用 CLI 部署，請先在目標帳戶新建 D1，於專屬副本填入正確 ID 和密鑰。確認資源後才執行 `npm run deploy`。資料庫遷移只會初始化新資料，不會重設已編輯的療程。

`cloudflare/build.mjs` 會從現有版面產生同一網域的網站至 `public/`，部署不會上載儲存庫內的其他檔案。API 位於 `cloudflare/worker.mjs`，資料驗證位於 `cloudflare/catalog.mjs`，初始資料位於 `migrations/`。

# 專案進度總表

> **這份文件是「做到哪裡了」的單一真相來源。** 每完成一項就更新對應那格。
>
> 分工：本檔記錄**狀態**；[CLAUDE.md](CLAUDE.md) 記錄**慣例與檢索地圖**；
> [docs/](docs/) 記錄各子系統的**設計**。三份不要互相抄，各司其職。

**最後更新**：2026-12-22

---

## 一句話現況

**前台、後台與會員專區都已接上自己的 API；剩下的是上線收尾（素材、網域）。**

**客戶確認稿的 25 個頁面已全數實作**（`mockup/Rounded Design/` 共 31 個 `.dc.html`，
扣掉 6 個共用元件），色彩、字級、間距、互動逐項對照。對應到 `apps/web` 是 **33 條路由檔中的
19 條**（產品線與產業頁各由一支動態路由服務 3 與 7 個網址），其餘 14 條是確認稿沒有的
功能頁（搜尋、會員信件流程、會員專區、洞察與技術文章列表）；SEO 與 GEO 的基礎建設
（metadata／hreflang／sitemap／robots／llms.txt／六種 JSON-LD）已就緒並實測通過。
`apps/admin` 的 **27 個畫面已全數實作**（2026-09-30 加上第 28 個「客戶案例」）（依 [docs/admin-ui.md](docs/admin-ui.md) 的 7 種畫面型別），
且已**在瀏覽器對真的 Admin API 逐畫面驗收**（2026-09-15，見第五節）。開發模式仍可吃
`src/lib/mock.ts` 的假資料，設 `VITE_ADMIN_MOCK=0` 就打真的後端。

**後端**是單一 `Api/` 專案（.NET 10 isolated，形狀對齊姊妹專案 NTI 的施工標準），
[docs/database.md](docs/database.md) 的 14 個功能單元全數落成 EF Core 模型 —— **81 張表**（2026-09-30 加上 `CaseStudies` 等 4 張）。
migration 與 seeder 已在**本機 SQL Server container 實跑通過**：77 表 / 269 索引 / 37 filtered /
17 CHECK / 162 FK 建置無誤，DB 層約束逐條實測有效。**106 項測試通過**。

**內容已進資料庫且前台已切換過去**：確認稿的 1355 組雙語字串與舊站 `www.vicround.com`
的可用資料都已匯入（見第六節），`apps/web/content/` 已刪除。確認稿本身以
`Api/Data/Seeding/ContentImport/confirmed-copy.json` 進版控，新環境仍能用 `import-content`
灌入同一份文案。

**Content API 的公開端點已全數上線**（21 支，見第六節，含新的 `GET /v1/search`）；
**Admin API 也已上線**（登入 + 27 個單元的 CRUD）。**Account API 也已上線**
（16 支：註冊／登入／換發／驗證信／忘記密碼／個人資料／會員下載＋SAS 連結／樣品申請），
**16 支全部有前台介面**。

**客戶產品資料已進庫並上 mockup**（2026-09-30）：客戶交來光學膜／吸音／紡織各兩項的規格書、
第三方報告、證書與客戶案例。解析後整理成 `reference/product-docs/product-catalog.json`（含客戶資料，**不進 GitHub**，走 NAS），
以新的 `import-products` 匯入（冪等）：6 個型號＋1 個新 family（Acoustic「吸音毛氈板」AFP）、
47 列規格、30 份下載（測試報告為 `MemberOnly`、進私有容器）、4 則客戶案例（**顯示在產業解決方案頁**，連到用到的產品）；GRS 認證的佔位字
換成真實證號（CU1207675GRS-2026-00024788，至 2027-03-11）。為此新增 **`CaseStudies`**（＋翻譯與
兩張 join，共 4 張表）、後台單元「客戶案例」、產業詳情 API 的 `caseStudies`、產品詳情 API 的 `parent`／`variants`。
mockup 新增 `product-detail.dc.html`（6 個產品可切換），三個產品線頁的系列卡加上型號連結；
前台 `/products/{category}/{slug}` 依此改版。⚠️ **客戶資料有 9 處疑點待校稿**（防焰級外 vs.
案例寫一級、NRC 與甲醛報告不在盈絲名下、「專利清單」是 LG 的專利…），見
[docs/database.md](docs/database.md) §19 第 13 項——依指示**照原檔匯入**。

**技術文章已上正式站**（2026-12-08）：客戶從 Drive 交來 4 份 Word（光學膜、紡織與發泡各一題，中英各一份），
整理成兩篇 `TechnicalArticle`——`/blog/high-transmission-privacy-filter-laptop-power`（Bright Privacy Filter）
與 `/blog/recycled-clothing-mouse-pad-base-material`（Re: Cloth Mouse Pad），中英內容已與原檔逐段核對，
內文 4 張圖在 `public-media/2026/12/`。兩篇會自動出現在 `/technologies` 的「技術文章」版塊、`/blog` 列表與
資源中心。編修處：中文版原檔殘留的英文標題，以及「中文｜English」雙語小標，網站上只留中文。
**同日修正文章目錄**：後台 TipTap 產出的是裸 `<h2>`，而目錄只認 `h2 id`／`section id`，正式站**每篇文章**
的側欄目錄原本都是空的。改由前台渲染時補錨點（`components/ArticleBody.tsx` 的 `withHeadingIds`，
內文與目錄共用同一支、算法決定性；已自帶錨點的隱私權條文不動）。部署後實測四頁目錄 6／6／5／5 項。
**同日修正文章主圖**：主圖不是必填，但沒上傳時內頁原本會留下 mockup 的漸層版位與「文章主圖 · 2100×900」
尺寸標註，訪客看起來像未完成。改為有主圖才出 21:9 區塊，沒有就整塊不出、作者列直接接內文
（`components/ArticleView.tsx`，並刪掉不再用的 `article.heroPlaceholder`）。列表卡片本來就不放主圖，不受影響；
沒主圖時 Article JSON-LD 不帶 `image`。**尚未在瀏覽器看過無主圖的版面。**

**首頁主視覺支援圖文分離**（2026-12-10，**尚未上正式站**）：後台首頁新增「主視覺標語」版塊（`hero-slogan`），
填了就以 HTML 疊在圖的左側（`components/HomeHero.tsx`），< 900px 改排在圖的上方。**預設空白，首頁維持現狀**——
客戶現行的圖把標語畫在圖裡，圖由客戶自己換，換成無字圖後再填標語。上線：部署前後台，並執行
`reference/product-docs/sync-2026-12-10-home-hero.sql` 補上空白版塊（後台不能自行新增版塊）。

**內頁橫幅同樣支援圖文分離**（2026-12-14，**尚未上正式站**）：首頁以外的每個頁面、三條產品線、七個產業頁
都多一個「橫幅標語」版塊（anchor `banner-slogan`，後台版塊清單第一個），填了就以 HTML 疊在橫幅圖上
（`components/PageBanner.tsx`）：左側兩行大標（白＋紫）、一句標語、一排短句（| 分隔，最後一項紫色），
右下角特色（圖示＋文字，版塊項目）。尺寸以 cqw 量自客戶現行圖裡的字，桌機版疊上去與原圖幾乎重合；
< 900px 圖帶改高、字壓在底部加漸層。產品詳情頁沿用所屬產品線的標語。**預設空白，各頁維持現狀**——
現行的產品／技術／解決方案總覽圖與三條產品線圖都把字畫在圖裡，換成無字圖後再填。前台取資料時就把這個版塊
從 `blocks` 拆成 `bannerSlogan`（`lib/content-api.ts`），逐一渲染版塊的頁面不會把它畫出來。
上線：部署前後台，並執行 `reference/product-docs/sync-2026-12-14-banner-slogan.sql` 補上空白版塊。

**工程需求 2026-12-10（7 項）已實作**（2026-12-14，**尚未上正式站**，純前台、不動資料庫）：
- 首頁手機版（< 900px）：主視覺標語**壓在圖上**（2026-12-14 客戶改要求，取代原本的上圖下文；圖改直式 4:5、焦點在右、
  高度上限 78svh，標語貼齊底部加漸層壓暗，標語 ≥ 36px、小字 16px）——
  **前提是填了「主視覺標語」**；現行圖把字畫在圖裡，客戶／設計交無字圖前手機版仍是原比例小圖。沒另做手機專用底圖欄位，
  採「同一張圖指定裁切焦點」；產品卡圖改 16:9、產業改兩欄小圖示、區塊留白收緊（範圍 `.vr-home`）。
- 浮動聯絡鈕 < 900px 收成圓形圖示，頁尾多留 72px 不蓋字（全站）。
- 文章頁（`ArticleView`，三條路由共用）：主圖移進主欄、標題上方，原比例不裁切、圓角同內文圖；主欄順序
  主圖 → 標題 → 日期／分類 → 導言 →（作者）→ 內文。`/insights`、`/blog`：側欄在左、頂端切齊主圖，**延伸閱讀移到
  目錄下方**（最多 3 篇，縮圖＋標題，底部那區拿掉）；< 1024px 側欄目錄改右側中間浮動圓鈕＋右側滑出抽屜
  （`ArticleTocDrawer`），延伸閱讀排到內文後。`/news` 只換主圖位置，展會資訊側欄仍在右、「更多新聞」仍在底部。

**後台「網站設定」→ 資料備份**（2026-12-18，**已上正式站**）：只有 Admin 看得到。按「建立備份」只排隊，
`BackupFunction`（Timer，每分鐘）在背景把整個資料庫（每張表一個 JSON，含 migration 歷史）與 `public-media`、
`member-documents` 的原檔串流打包進私有容器 `backups`，完成後以 15 分鐘 SAS 直接從 Blob 下載；只留最近 5 份。
只做匯出、不做還原。已在本機獨立的測試資料庫與 Azurite 上逐項驗收（queued→done、下載標頭與檔名、manifest
80 張表筆數與 `COUNT(*)` 全數一致、圖片／PDF 逐位元組相同、409／401／Editor 403、竄改 SAS 403、第 6 份起
刪最舊並連 zip 刪除、逾時 2 小時不擋下一次、快照與非快照兩條路徑）。規格見
[docs/cms-api.md](docs/cms-api.md)。正式站（2026-12-18）：API 與後台已部署，`BackupFunction` 已註冊，
`ConnectionStrings:BlobStorage` 帶 `AccountKey`，`stvicroundprod` 已建 `backups/` 的 30 天 lifecycle 規則
（[docs/azure-deployment.md](docs/azure-deployment.md)「資料備份」）。**剩下**：管理員在正式站後台建一份備份並下載確認。

**富文字欄位的 HTML 不再原樣顯示**（2026-12-22，**已上正式站**，純前台、不動資料庫）：後台 `type: 'html'` 的欄位
一經編輯器存檔就變成 HTML，產品詳情頁卻把「產品說明」當純文字塞進 `<p>`，頁面上直接看到 `<p>…</p>`。
新增 `components/RichText.tsx`：HTML 照 HTML 渲染（補站內連結語系前綴），匯入的純文字照換行分段，樣式為
`globals.css` 的 `.vr-richtext`。FAQ 答案有同樣的潛在問題，一併改用；產品 JSON-LD 的 description 與站內搜尋摘要
改用 `lib/html.ts` 的 `htmlToText`。正式站驗收：客戶回報的 11 頁（七彩電競、馬卡龍、人體工學省電滑鼠墊、毛氈省電桌墊
中英，支架平板包、拼音骨、三角盾、藝術家吸音板中文）全數不再露出標籤、JSON-LD 為純文字；FAQ 中英各 57 題正常。
**FAQ 尚無在後台存過的答案**，HTML 這條路待第一次有人編輯 FAQ 後再開該題確認。

**前台會員區已整段隱藏**（2026-09-15）：環境變數 `NEXT_PUBLIC_MEMBERS_ENABLED`（repo 變數 `MEMBERS_ENABLED`，`apps/web/lib/features.ts`，
**預設關閉**）——Header 的會員鈕不渲染、`llms.txt` 不提會員區、需要登入的下載改指向聯絡我們，
`/member/**` 與 `/account/**` 共 11 條路由與同源代理 `/api/v1/account/**` 一律 404。
後台側欄同步收起「會員審核」與「樣品申請」（`apps/admin/src/lib/menu.ts` 的 `MENULESS_TYPES`，
網址仍打得開）。**程式與資料都沒動**，要重新開放就把該變數設成 `true` 重新部署、
並把那兩行搬回側欄。⚠️ 後端的 Account API 照常在跑，這個開關關的是前台入口與代理。

**寄信管道已接上**（2026-09-12）：`SmtpEmailSender` + 三個 notifier，**共 10 封交易信**——
驗證信、重設密碼信、會員審核結果、詢問單的窗口通知與客戶回執、樣品申請的窗口通知與
會員回執、樣品申請核准／出貨／拒絕的通知。本機以 SMTP 收件槽逐封實測，
**註冊 → 驗證 → 核准 → 申請樣品 → 出貨整條流程已端到端跑通**。會寄信的端點都有限流
（IP 10 次／Email 3 次，每 15 分鐘）——信真的會寄出之後，沒有限流等於給人一個洗別人信箱的工具。
設定鍵見 [docs/azure-deployment.md](docs/azure-deployment.md) 的「寄信」；沒設定時不寄、不擋、只記 Warning。
⚠️ 正式環境仍待設定 SMTP（已定用 Brevo）與 `Site:BaseUrl`。

**正式環境已經跑起來**（2026-09-08）：前台 `https://green-desert-0eeb2ce1e.3.azurestaticapps.net`、
API `https://func-vicround-prod.azurewebsites.net/api`，後台在 `/admin`（經同源代理打 Admin API）。
推上 `master` 即自動部署。robots.txt 目前整站 Disallow —— 網域還沒換成 www.vicround.com。

**版位素材已就位**（2026-09-15 複驗）：`MEDIA_BASE` 已設，首頁與各內頁引用的素材
逐張實打皆為 200（首頁 4 張、各內頁 banner 1 張，中英兩語系都查過）。先前的整站破圖已解除。

**預覽網域已綁**：`vicround.4webdemo.com`（SWA 自訂網域，DNS 在 Cloudflare 且開 proxy）。
因此該網域的 robots.txt 與頁面裡的 email 都被 Cloudflare 改寫過，不是本站輸出——
排查前先看 [docs/azure-deployment.md](docs/azure-deployment.md) 的「CDN 在 SWA 前面時」。

---

## 圖例

| 記號 | 意思 |
| --- | --- |
| ✅ | 完成並驗證過（build／lint／實跑） |
| 🟡 | 版型或骨架完成，但資料來源、送出流程等尚未接上 |
| ⬜ | 未開始 |
| ⛔ | 被外部條件擋住（等客戶資料、等決策） |

---

## 一、總覽

| 子系統 | 狀態 | 說明 |
| --- | --- | --- |
| 前台 `apps/web` | ✅ | 確認稿 25 頁全數實作（19 條路由檔）**且全部改吃 Content API**；暫代文案目錄已刪 |
| 後台 `apps/admin` | ✅ | 27 個畫面全數實作，**已在瀏覽器對真的 Admin API 逐畫面驗收**（2026-09-15）：27 個清單皆正常載入，CRUD／發布／刪除／雙語翻譯實跑通過 |
| 設計系統 | ✅ | 客戶確認的 `_ds` 已同步進兩個 app，字型自架子集；後台介面規格見 [docs/admin-ui.md](docs/admin-ui.md) |
| SEO / GEO | ✅ | metadata、sitemap、robots、llms.txt、JSON-LD 全數實測通過 |
| Content API（`fn-public`） | ✅ | **21 支端點已上線並實跑驗證**（含 contact 寫入、reference block 解析與站內搜尋） |
| Account API（會員） | ✅ | 16 支端點已上線，**前台介面全數補齊**；寄信已接，本機端到端跑過完整註冊與重設密碼流程 |
| Admin API（`fn-admin`） | ✅ | 登入 + 27 個單元共用的 CRUD、轉址、快取失效、媒體上傳、審核動作 |
| 資料庫 / EF Core | ✅ | 81 張表、三層 seeder，已於本機 SQL Server 實跑驗證（`AddCaseStudies` 2026-09-30） |
| 內容匯入 | ✅ | 確認稿文案（B/C 層）與舊站資料都已進庫，全數冪等 |
| 媒體 / Blob | ✅ | 正式 `stvicroundprod`、`public-media` 公開讀；版位素材已上傳且逐張實打 200（2026-09-15） |
| CI | ✅ | `.github/workflows/api.yml`：建置、106 項測試、產物防呆、migration 同步檢查 |
| 部署 / Azure 資源 | ✅ | `VicRoundUS`（westus2）：Function App、SWA、SQL、Storage、App Insights；前後台都已上線 |

---

## 二、前台頁面

依 [docs/sitemap.md](docs/sitemap.md) 的 URL 結構，對照 `mockup/Rounded Design/`
（31 個 `.dc.html` ＝ 25 個頁面 ＋ 6 個共用元件）。

**數字對照**：確認稿 25 頁 → 已全數實作，對應 19 條路由檔（`products/[category]` 一支服務
3 個產品線、`solutions/[slug]` 一支服務 7 個產業頁）。`app/[locale]` 底下另有 14 條**功能頁**
路由（搜尋、會員信件流程、會員專區、洞察與技術文章列表），確認稿裡沒有對應頁——合計 33 條路由檔。

### ✅ 已依確認稿實作，且全部改吃 Content API（確認稿 25 頁全部，對應 19 條路由檔）

下表 26 列 ＝ 確認稿的 25 頁 ＋ `/resources/downloads`（確認稿把下載放在
`resources.dc.html#downloads`，本站的資訊架構另給它一個可索引網址，共用同一份清單）。

**資料來源的分工**：頁面的 banner／CTA／版塊來自 `/v1/pages/{slug}`；版塊若是
reference block（`BlockType` ≥ 100），資料由後端解析自強型別表（認證、據點、製程、
FAQ、展會、文章、下載…），因此「這一區顯示哪幾筆」是編輯者調的查詢參數。
清單頁另打對應的實體端點。UI 標籤留在 `messages/{locale}.json`。

| 路由 | 對應 mockup | 底色 | 主要區塊 |
| --- | --- | --- | --- |
| `/{locale}` | `index.dc.html` | 深 | hero、三大產品交錯、產業總覽、信任牆、永續 CTA |
| `/products` | `products.dc.html` | 淺 | 三張分類卡 + 三個產品線區段 |
| `/products/optical-film` | `product-optical-film.dc.html` | 淺 | 總覽＋統計、8 個系列卡、規格表、製程、應用產業 |
| `/products/textile-foam` | `product-textile-foam.dc.html` | 淺 | 同上（6 個系列） |
| `/products/acoustic` | `product-acoustic.dc.html` | 淺 | 同上（4 個等級） |
| `/solutions` | `solutions.dc.html` | 淺 | 7 張產業卡（含 Acoustic 的 New 標記） |
| `/solutions/consumer-electronics` | `solution-consumer-electronics.dc.html` | 淺 | 課題／材料／規格／為何選我們／其他應用 |
| `/solutions/automotive` | `solution-automotive.dc.html` | 淺 | 同上 |
| `/solutions/smart-healthcare` | `solution-healthcare.dc.html` | 淺 | 同上 |
| `/solutions/renewable-energy` | `solution-renewable-energy.dc.html` | 淺 | 同上 |
| `/solutions/e-paper` | `solution-e-paper.dc.html` | 淺 | 同上 |
| `/solutions/sports-eyewear` | `solution-sports-glasses.dc.html` | 淺 | 同上 |
| `/solutions/acoustic-solutions` | `solution-acoustic.dc.html` | 淺 | **變體**：等級比較表／如何驗證／目前應用 |
| `/technologies` | `technologies.dc.html` | 淺 | 核心製程、研發與共同開發流程、法規符合表；技術文章（確認稿外，2026-12-08 加，最新 3 篇 `TechnicalArticle`，沒有文章整區不顯示） |
| `/about` | `about-us.dc.html` | 深 | 願景、價值、歷程、製造與據點、永續、認證三分類、合作 |
| `/sustainability` | `sustainability.dc.html` | 淺 | ESG 三支柱、TRIPs、EUDR、認證卡 |
| `/partnership` | `partnership.dc.html` | 淺 | OEM/ODM 三步、經銷合作、客戶推薦 |
| `/resources` | `resources.dc.html` | 淺 | 新聞、FAQ 摘要、洞察、技術文章、下載 |
| `/resources/faq` | `faq.dc.html` | 淺 | 分類軌 + 13 題折疊 + `FAQPage` 結構化資料 |
| `/resources/downloads` | `resources.dc.html#downloads` | 淺 | 獨立頁，共用同一份下載清單 |
| `/news` | `news.dc.html` | 淺 | 分類篩選、6 則新聞、3 場展會 |
| `/news/{slug}` | `news-article.dc.html` | 淺 | 內文 + 展會資訊面板 + 上下則 + 更多新聞 |
| `/insights/{slug}`、`/blog/{slug}` | `article.dc.html` | 淺 | 文章頁首、側欄目錄、內文 block、延伸閱讀 |
| `/contact` | `contact.dc.html` | 淺 | 詢問表單、直接聯絡、三據點、送出後流程 |
| `/privacy` | `privacy.dc.html` | 淺 | 側欄目錄 + 8 條條文 |
| `/member` | `member.dc.html` | 深 | 登入／註冊分頁 + 四項會員權益 |

> **色調不是全站一致**：確認稿 32 頁裡只有 index / about-us / member 三頁深色（`#0a0a12`），
> 其餘皆為淺色（`#ffffff` / `#14141f`）。實作收斂成 `components/PageShell.tsx` 的 `data-tone`，
> 版型元件一律讀 `var(--page-*)`。新增頁面前先確認 mockup 那一頁的最外層底色。

### ✅ 確認稿以外的 14 條路由（功能頁，全部已接 API）

確認稿沒有這幾頁，因此版型沿用既有語彙——會員專區走殼層的 Tailwind、`/search` 與
信件落地頁走其他內頁的 Container／卡片語彙，沒有自創第二套視覺。

| 路由 | 現況 |
| --- | --- |
| `/products/{category}/{slug}` 產品詳情 | ✅ `GET /v1/products/{slug}`；主圖與圖庫、認證卡、相關下載都已接上（2026-09-15） |
| `/insights`、`/blog` 洞察與技術文章列表 | ✅ `GET /v1/articles?type=`（`ArticleIndex`）；資源中心兩個版塊的「看全部文章」入口，文章內頁麵包屑經過列表頁（2026-12-08） |
| `/search?q=` 站內搜尋結果 | ✅ `GET /v1/search`；原生 GET form，無 JS 也能用，`noindex` |
| `/member/forgot`、`/member/verify?token=`、`/member/reset?token=` | ✅ 信件流程三頁，網址與 `EmailMemberNotifier` 組出的連結一致，`noindex` |
| `/account`、`/account/downloads`、`/account/profile`、`/account/sample-requests`、`/account/sample-requests/{no}` | ✅ Account API（瀏覽器端取資料，`noindex`） |
| `/account/password` 變更密碼 | ✅ `POST /v1/account/change-password` |
| `/account/sample-requests/new` 新增樣品申請 | ✅ `POST /v1/account/sample-requests`；產品選單在伺服器端用公開的 `/v1/products` 取好傳下去 |

**Header 的兩個互動也已接上**（2026-09-12）：詢問 dialog 送出走 `/api/contact`
（與 `/contact` 頁同一條路徑、同一組欄位，產品線送 slug 且來自 `/v1/categories`）；
搜尋面板送出導向 `/{locale}/search?q=`。

---

## 三、前台基礎建設

### ✅ SEO

| 項目 | 實作位置 | 驗證 |
| --- | --- | --- |
| 每頁 metadata（title/description/canonical/hreflang/OG/Twitter） | [lib/seo.ts](apps/web/lib/seo.ts) | 實跑檢查 `/en/products` 的 head |
| hreflang 只宣告「真的有內容」的語系 | [lib/hreflang.ts](apps/web/lib/hreflang.ts) | 後端未上線時退回只宣告自身語系 |
| `sitemap.xml`（由 DB 資料產生） | [app/sitemap.ts](apps/web/app/sitemap.ts) | 回 200 / `application/xml` |
| `robots.txt`（非正式站整站 Disallow） | [app/robots.ts](apps/web/app/robots.ts) | 已含 `/admin`、`/{locale}/account`、`/*/preview` |
| 語系前綴與舊網址 301 | [middleware.ts](apps/web/middleware.ts) | `/` → 307 `/en`；410 直接回 410。**matcher 只放行 `.html` 以外的副檔名** —— 241 條轉址裡 238 條是 `/xxx.html`，連 `.html` 一起放行等於整批 301 比不到（2026-09-15 修） |
| 發布後失效（`revalidateTag`） | [app/api/revalidate/route.ts](apps/web/app/api/revalidate/route.ts) | 無密鑰回 401 |
| 詢問表單送出（同源代理） | [app/api/contact/route.ts](apps/web/app/api/contact/route.ts) | 實跑回 202 + 受理編號；蜜罐回 `BOT_CHECK_FAILED`。`/contact` 頁與 Header 的 dialog 共用這一條 |
| 會員 API 同源代理 | [app/api/v1/account/[...path]/route.ts](apps/web/app/api/v1/account/%5B...path%5D/route.ts) | 路徑必須原樣落在 `/api/v1/account`，否則 refresh cookie 的 Path 對不上 |
| 內容取值（拆信封、帶 tag） | [lib/api.ts](apps/web/lib/api.ts)、[lib/content-api.ts](apps/web/lib/content-api.ts) | 失敗回 null；固定路由改丟例外（500）而不是 404 |

### ✅ GEO（AI 引擎）

| 項目 | 說明 |
| --- | --- |
| `/llms.txt` | 站台導覽 + 六條「容易被講錯的前提」；目錄從 API 動態帶出，後端掛掉退回骨架 |
| robots 明示放行檢索型 AI 爬蟲 | 7 個（OAI-SearchBot、Claude-SearchBot、PerplexityBot…）；訓練型**刻意留空**待客戶決定 |
| JSON-LD | Organization / WebSite（首頁）、BreadcrumbList（三層路由）、Product、Article、Event（展會）、FAQPage |
| FAQ 答案留在 HTML | 折疊用 `hidden` 而非條件式不渲染，爬蟲讀得到 |

### ✅ 設計系統與字型

| 項目 | 狀態 |
| --- | --- |
| token 來源 | `mockup/Rounded Design/_ds/`（客戶確認），由 `pnpm sync:tokens` 逐字複製進兩個 app |
| 根目錄 `design-system/tokens.css` | **不接程式**，僅作 CIS 溯源（已在檔頭標註） |
| 字型 | 自架子集，**第三方字型請求 0 次**；GenYoGothic TW 三字重各 36 塊 unicode-range、Geologica 六字重、IBM Plex Mono 兩字重（共 116 個 woff2） |
| 圖示 | 47 個 Lucide 內嵌（`scripts/build-icons.mjs` 產生，版本釘 0.469.0） |

---

## 四、前台程式結構

```
apps/web/
├── app/[locale]/…      33 條路由（確認稿 19 + 功能頁 14）
├── app/ds/             客戶確認的設計 token（生成物，勿手改）
├── app/fonts.css       自架字型宣告（生成物，勿手改）
├── components/         35 支：Header/Footer/PageBanner/PageCTA/FaqAccordion/MemberAuthForms…
├── lib/                17 支：seo / schema / hreflang / api / content-api / account-client…
├── messages/           UI 字串（en / zh-Hant）
└── public/fonts/       116 個 woff2
```

**文案來源**：全部來自 Content API。頁面取 `/v1/pages/{slug}` 的 banner／CTA／版塊，
清單取各實體端點；UI 標籤（按鈕、表單欄位、篩選鈕）留在 `messages/{locale}.json`。
繁中仍是暫譯，**待客戶校稿**——校稿改資料庫，不再改程式碼。
`node scripts/check-content-language.mjs` 會擋掉輸入法誤植（西里爾／韓文）與英文欄位混入中文。

---

## 五、後台 `apps/admin`

介面規格見 [docs/admin-ui.md](docs/admin-ui.md)（設計原則、7 種畫面型別、狀態色彩對照、文案語氣）。

| 項目 | 狀態 | 說明 |
| --- | --- | --- |
| 應用外框 | ✅ | Vite + React 19 + react-router **data router**（`createBrowserRouter`，`basename="/admin"`），build 進 `apps/web/public/admin` |
| 不被索引 | ✅ | `robots.txt` Disallow + `index.html` 的 `noindex, nofollow` 雙重排除 |
| 登入頁 | 🟡 | 版面完成；access token 只放記憶體、refresh 靠 httpOnly cookie（**需後端配合 `Set-Cookie`**） |
| UI 元件庫 | ✅ | `src/ui/` 24 支（Button／Table／Drawer／Dialog／Toast／Tabs／Field…）＋內嵌 SVG 圖示，零新增套件 |
| 資料字典 | ✅ | `src/lib/resources.ts`：27 個實體的列表欄位與表單欄位，並區分**不分語系／分語系**兩層 |
| 實際畫面 | ✅ | **27 個全部實作**，見下表；另有不屬於 CRUD 單元的「網站設定」（`/settings`，只給 Admin，目前只有資料備份，2026-12-18） |
| 開發用假 API | ✅ | `src/lib/mock.ts`：路徑形狀與 Admin API 契約一致，後端上線設 `VITE_ADMIN_MOCK=0` 即切換 |
| 接真的 Admin API | ✅ | 設 `VITE_ADMIN_MOCK=0` 打本機 `fn-admin`，27 個畫面逐一走過（2026-09-15） |

### 27 個畫面

| 型別 | 畫面 | 實作 |
| --- | --- | --- |
| 清單＋獨立編輯頁 | categories／products／solutions／articles／pages／exhibitions／faq-items／downloads／certifications／process-flows | `EditorScreen` + `EntityEditor`（含子項編輯器：規格列、版塊、製程步驟） |
| 清單＋編輯抽屜 | article-tags／authors／locations／testimonials／partner-brands／contact-channels／business-domains／users | `CollectionScreen` |
| 排序清單 | faq-categories／milestones | `OrderedScreen`（上移／下移 + 批次存排序） |
| 審核佇列 | members | `MembersScreen` + `MemberDetail`（列上直接核准／拒絕，拒絕須填理由） |
| 收件匣 | contact-inquiries | `InquiriesScreen` + `InquiryDetail` |
| 看板 | sample-requests | `SampleRequestsScreen` + `SampleRequestDetail`（只列合法的下一個狀態，不做拖曳） |
| 轉址 | redirects | `RedirectsScreen`（存檔前先算轉址鏈與環，鏈會自動壓平成最終目標） |
| 網站設定（非 CRUD） | settings | `SettingsScreen` + `BackupCard`（資料備份；進行中每 3 秒輪詢，結束即停） |

### 瀏覽器驗收（2026-09-15）

以 headless Chrome 對**真的 Admin API**（本機 `func` + SQL Server container，`VITE_ADMIN_MOCK=0`）
逐畫面走過：27 個清單全部正常載入且有資料，除字型外沒有任何 4xx／5xx（當時缺的
favicon 已於同日補上，見下方）。
另外實跑：`article-tags` 的建立 → 編輯 → 發布 → 刪除（確認框文案、toast、清單即時更新都對）、
雙語翻譯各存一份（`en` 與 `zh-Hant` 各一列）、產品編輯頁的 reference／multiReference／
mediaList／子表（關聯產業原樣存檔不會被清掉）。

驗收過程修掉六個缺陷。前兩個是**存了也不會寫進去**的靜默資料遺失，
`node scripts/check-admin-links.mjs`（已進 `api.yml`）現在會擋下同類問題：

| 缺陷 | 症狀 | 修法 |
| --- | --- | --- |
| 產品圖庫沒有寫入路徑 | 畫面有「產品圖庫」可上傳、按下去也顯示已儲存，但 `AdminResources.cs` 沒登記 `gallery`，圖不會進 `ProductImages` | 登記 `gallery` → `ProductImage`（`ProductId`／`MediaAssetId`，帶排序） |
| 後台新增的編輯者沒有角色 | `roles` 同樣沒登記 → 新帳號一個角色都沒有，而權限是預設拒絕，**那個帳號登入後每一支端點都是 403** | 登記 `roles` → `UserRole`；`AdminLink` 新增「以自然鍵對應」（前端送 `Editor`，後端查 `Roles.Name` 換成主鍵，查不到回 400） |
| 外鍵型別與 id 不一致 | `id` 是字串但 `parentId` 是數字，導覽樹的 `parentId === id` 永遠不成立 —— **Header 選單的 15 個子項整層不顯示** | `AdminMapper.ToRow` 把外鍵也輸出成字串；`NavigationScreen` 比對前再正規化一次 |
| 站台設定不分區 | 分區用 `:` 切 key，但 key 是 `seo.titleTemplate` 這種點號 —— 9 個設定全擠在「其他」 | `SettingsScreen` 改用 `.`，`GROUP_LABEL` 的鍵改成實際前綴 |
| 刪除後多一次 404 | 抽屜關閉前 React Query 又拿已刪除的 id 抓一次 | `useDeleteItem` 先 `removeQueries` 再 invalidate |
| 側欄對照假警報 | 媒體庫退役後 `media` 還留在資料字典，開發模式每頁都 `console.error` | `menu.ts` 加 `MENULESS_TYPES`，寫明媒體為何沒有側欄入口 |

### 驗收後的三項調整（2026-09-15）

| 項目 | 做了什麼 |
| --- | --- |
| 企業網域規則隱藏 | 從側欄拿掉（`MENULESS_TYPES`）。**規則本身照常生效**——註冊時比對網域是後端在做的事；這張表是一次設定好的政策，不該跟每天要處理的佇列擠在「營運」區。網址 `/admin/business-domains` 仍打得開，見 [docs/admin-ui.md](docs/admin-ui.md) §3.2 |
| 表單驗證的訊息會顯示了 | 原本三種失敗會**靜靜地什麼都不發生**：①後端擋下與斷線只是 promise rejected（存檔鍵、排序、設定、詢問單、申請單、轉址全部沒接住）②錯誤落在沒被打開的語系分頁 ③子項（規格列／版塊／製程步驟）根本沒驗。現在：`lib/errors.ts` 把 `code` 翻成中文訊息、存檔失敗的紅色區塊留在表單頂端、分頁列標紅點並自動切過去、子項一起驗。另外補三條規則——看不到的欄位（`visibleWhen`）不驗、`email`／`url`／`color` 檢查格式、**至少要有一個語系是完整的**（原本兩個語系都空白也存得下去，列表上就多一列「（未命名）」） |
| 前後台 favicon | 品牌「V」標記（幾何量自 `public/brand/vicround-mark-purple.png`，切角方塊呼應 `--chamfer-*`）。前台 `apps/web/app/` 的 `icon.svg`／`favicon.ico`／`apple-icon.png`（Next.js 檔案慣例），後台 `apps/admin/public/` 同一顆的 `.svg`＋`.ico`，兩邊同一張圖 |

### 已處理的跨畫面規則

| 規則 | 實作位置 |
| --- | --- |
| 雙語編輯與**翻譯缺漏標示**（分頁黃點、清單語系欄、「缺 zh-Hant」篩選） | `components/EntityForm.tsx`、`components/ResourceList.tsx`、`lib/format.ts` |
| 改 slug 會寫 301 的提示 | `screens/EntityEditor.tsx` |
| 未存變更離開攔截（站內導覽 + 關閉分頁） | `useBlocker` + `beforeunload`，見 `lib/draft.ts` |
| 發布／取消發布／刪除的具體後果寫在確認框裡（刪除是真刪，用實心 danger 鈕）| `components/RecordActions.tsx` |
| Editor 角色看不到 `adminOnly` 項目 | `components/Shell.tsx` |
| 測試環境標示 | `components/Shell.tsx`（假資料模式時顯示） |

## 六、後端與部署

`Api/` 是單一 Azure Functions 專案，形狀對齊 NTI 的施工標準（見 [docs/architecture.md](docs/architecture.md)）。

| 項目 | 狀態 | 說明 |
| --- | --- | --- |
| `Api/` 專案 | ✅ | `VicRound.slnx`：`Api/VicRound.Api.csproj` + `tests/Api.Tests`；namespace `VicRound.Api` |
| Router 與授權 | ✅ | `RouterFunction` catch-all + `AppRouter` 三張表：公開白名單（未登記 404）、會員 JWT（強制 no-store）、後台 80 個權限碼（**預設拒絕**，未登記 403） |
| 背景工作 | ✅ | `BackupFunction`（Timer `0 */1 * * * *`）：資料備份，`RouterFunction` 之外唯一的 Function；`host.json` 的 `functionTimeout` 為 1 小時（2026-12-18） |
| 回應信封 / 例外 | ✅ | `ApiResponse<T>` + `ErrorCodes` + `AppException`；`ExceptionMiddleware` 把 SQL 約束違反轉成 409 而非 500 |
| JWT | ✅ | `JwtService`（HS256、雙 issuer/audience/金鑰）；後台與會員的登入／換發端點都已上線 |
| EF Core 模型 | ✅ | 14 個功能單元 → **81 張表**，schema 權威為 `Api/Data/Migrations/` |
| 首次 migration | ✅ | `InitialCreate`；已套用於本機 SQL Server，`has-pending-model-changes` 為 no changes |
| 三層 seeder / 匯入 | ✅ | A 層 `HasData`、B 層 `BootstrapSeeder`、C 層 `ContentImportSeeder` 與 `LegacyImportSeeder`，全部冪等 |
| **Content API** `/api/v1/**` | ✅ | **21 支已上線並實跑驗證**（下表）。中英雙語、分頁、快取標頭、404/400 錯誤碼皆已驗；reference block 由後端解析成強型別資料；`GET /v1/search` 是 §19.5 的 Phase 1（`LIKE` 掃七張翻譯表，跳脫萬用字元） |
| Account API `/api/v1/account/**` | ✅ | 16 支端點上線（`AccountAuthService` + 三支 handler）；登入前的 8 支在 Router 白名單裡跳過 token 檢查，其餘一律驗 member token 並 `no-store`。**寄信已接**（`IMemberNotifier` / `ISampleRequestNotifier` 走 SMTP），會寄信的端點與登入都有限流 |
| **Admin API** `/api/admin/**` | ✅ | 登入（**帳號 `Username`，不是 Email**；access 15 分鐘 + httpOnly refresh、重放偵測、鎖定）、27 個單元的 CRUD（登記表驅動）、改 slug 寫 301／刪除寫 410（真刪，被參照時回 409）、發布打 revalidate webhook、媒體上傳、會員與樣品申請的狀態機、資料備份（`/admin/settings/backups`，只給 Admin）。後台「使用者」單元可直接設定／重設密碼（新帳號必填，至少 6 字元，下限在 `Api/Common/AdminPasswords.cs`） |
| CI | ✅ | `.github/workflows/api.yml`：建置（0 warning 閘）、106 項測試、publish、檢查產物不含 `local.settings.json`、檢查 migration 與模型同步 |
| 部署 | ✅ | `api.yml`：建置→測試→套 migration（臨時放行 runner IP）→部署→實打 health；`web.yml`：後台 SPA 先建→自建 standalone（`pack-standalone` 壓平＋`check-size` 250MB 閘）→`skip_app_build` 上傳→實打 `/en`、樣式表與 `/admin/` |
| Azure 資源 | ✅ | 見 [docs/azure-deployment.md](docs/azure-deployment.md) 的「已建立的資源」 |

### 已上線的公開端點

| 端點 | 回傳 |
| --- | --- |
| `GET /api/v1/health` | 存活檢查，刻意不碰 DB |
| `GET /api/v1/categories?type=` | 3 條產品線 |
| `GET /api/v1/categories/{slug}` | 產品線詳情：規格 6、版塊 4、產品 8、關聯產業 6 |
| `GET /api/v1/products?category=&solution=&featured=&page=` | 分頁產品（18 筆，只取 family 層） |
| `GET /api/v1/products/{slug}` | 產品詳情 + 規格 |
| `GET /api/v1/solutions` | 7 個產業 |
| `GET /api/v1/solutions/{slug}` | 產業詳情：規格 5、版塊 4、產品線 chip 3 |
| `GET /api/v1/pages/{slug}` | 頁面 + 版塊（privacy 走長文 Body）；reference block 另帶 `reference` 強型別資料 |
| `GET /api/v1/sitemap` | 53 個已發佈網址 + lastmod + **真的有翻譯的語系** |
| `GET /api/v1/redirects` | 241 條啟用中的轉址規則（middleware 用；先前這支不存在，等於轉址全部沒生效） |
| `GET /api/v1/navigation?location=` | 導覽樹（header 3 層 36 項）；`Ref*Id` 已解析成公開路徑 |
| `GET /api/v1/technologies?kind=` | 7 條製程流程（共 27 步）+ 4 條產品法規符合 |
| `GET /api/v1/articles?type=&tag=&category=&solution=&page=` | 分頁文章（12 篇）+ 產品線／產業／標籤 chip |
| `GET /api/v1/articles/{slug}` | 內文、作者、chips、展會側欄、同前綴內的上下篇 |
| `GET /api/v1/news` | `articles?type=news` 的別名（新聞家族四種 Type，6 篇） |
| `GET /api/v1/exhibitions?upcoming=` | 3 場展會，未來場次由近到遠、已結束的由新到舊 |
| `GET /api/v1/faq?category=` | 5 個分類 / 13 題，每題的延伸連結已解析成路徑 |
| `GET /api/v1/certifications?category=` | 9 張認證，含證書 PDF（依 accessLevel 決定回不回網址） |
| `GET /api/v1/downloads?kind=&product=&category=&solution=` | 目前回空陣列——**規格書檔案待客戶提供**（第七節） |
| `POST /api/v1/contact` | 建立詢問單，回 `202` + `INQ-2026-000001`；蜜罐＋IP 限流＋anti-bot 三道防線 |

### 資料層細節

| 項目 | 內容 |
| --- | --- |
| 實體 | `Api/Models/Entities/`（24 檔）；Routable / Addressable / Embedded 三種基底類別 |
| 組態 | `Api/Data/Configurations/`；`SluggedEntityConfiguration` 與 `TranslationConfiguration` 兩個基底吸收掉 70 幾張表的樣板 |
| 已落實的慣例 | slug 用 `Latin1_General_100_CS_AS` + CHECK + 全域 unique；翻譯表 PK `(擁有者Id, Culture)` 且 FK → `Cultures`；enum 存 `tinyint`；時間 `datetime2(3)` 預設 `SYSUTCDATETIME()`；owner triple 的「恰一非 NULL」CHECK；`Members.EmailDomain` 為 PERSISTED 計算欄位 |
| 時間戳 | `AuditingSaveChangesInterceptor`（不用 trigger —— 會與 EF 的 `OUTPUT` 衝突） |
| 密碼 | `Pbkdf2PasswordHasher`：PHC 單欄位字串，支援逐使用者漸進升級（**刻意不跟 NTI 用 BCrypt**，理由見 database.md §14.2） |
| 翻譯 fallback | 列表缺該語系時回退預設語系並回報 `hasRequestedCulture = false`（前台據此不宣告 hreflang）；詳情缺該語系直接 404（§0.2） |
| 種子 | A 層：`Cultures`(2)、`Roles`(2)。B 層：super admin（帳號 `sa@system.local`）、產品線 3、Solutions 7、Pages 11、Locations 3、ContactChannels 3、封鎖網域 27、SiteSettings 9、NavigationItems 36 |
| 內容匯入 | `import-content`（來源 `confirmed-copy.json`，隨 build 複製）：認證 9、FAQ 5/13、產品系列 18、規格列（含系列 chip 與等級表）、製程 7/27、文章 12、展會 3、版塊（含 reference block 的查詢參數） |
| 產品資料匯入 | `import-products`（2026-09-30；`product-catalog.json` 與原始檔都在 `reference/product-docs/`，不進版控）：產品 7、規格列 47、下載 30、媒體 32、客戶案例 4、GRS 證號與效期。重跑零新增 |
| 舊站匯入 | `import-legacy`：212 張圖 → Blob + `MediaAssets`、4 篇 blog → `Articles`(Draft)、241 條 301 |
| 舊站轉址工具 | `tools/crawl-legacy-site.mjs` 爬真實網址；`check-redirects` 報覆蓋率（**241/241 = 100%**，全部導首頁） |
| 測試 | `tests/Api.Tests` **112 項**（2026-09-30 加 `product-catalog.json` 守門 6 項，檔案不在時略過）：慣例守門（EF 模型）、密碼雜湊、後台帳號格式與正規化、語系解析與分頁、公開網址組裝、詢問表單限流、後台登記表與權限表對照 |
| DB 層約束實測 | slug CHECK 擋大寫／底線、unique 擋重複、**刪除後 slug 可重用**、owner triple 擋雙 owner 與零 owner、`EmailDomain` 自動算出、`Cultures` FK 擋未登錄語系 —— 7 項皆如文件所述 |

## 七、擋住的事項

| 項目 | 擋在哪 | 影響 |
| --- | --- | --- |
| ⛔ 認證清單與證書明細 | 等客戶提供 | `Certifications` 多數欄位待補（`IsPlaceholder` 的那張顯示待提供樣式），About／Sustainability／Technologies 三頁共用同一批 |
| ⛔ 版位照片與 partner logo | 等客戶提供 | 目前顯示 mockup 自己的虛線佔位框。舊站 212 張圖已在 Blob，但**內文引用的 2863 個檔名只有約 10% 在匯出裡**，其餘須另外取得 |
| ⛔ 公司歷程（Milestones） | 等客戶提供 | 確認稿是「[Add …]」佔位文字且無年份，`Milestones.Year` 必填，因此沒有建列 |
| ⛔ 規格書檔案（Downloads） | 等客戶提供 | 3 份規格書沒有實際檔案，`Downloads.MediaAssetId` 必填，因此沒有建列 |
| ⛔ 正式環境的 SMTP 設定 | 已定用 **Brevo**（2026-11-27），等 Brevo 帳號的 SMTP key 與寄件網域驗證（SPF／DKIM／DMARC） | 程式已就緒（本機實測通過），正式環境未設 `Mail:*` 之前信寄不出去，只會記 Warning |
| ⛔ `Site:BaseUrl` | 等正式網域定案 | 信裡的連結需要絕對網址；沒設就不寄信（寧可不寄，也不要寄出壞連結） |
| ⛔ 繁中文案校稿 | 等客戶 | 翻譯表的 zh-Hant 為暫譯；校稿在後台改，不動程式 |
| ⚠️ 本機 `pnpm lint` 跑不起來 | 開發環境（2026-12-08 發現） | `eslint-config-next` 載入時模組解析失敗，與程式改動無關；未修好前改用 `npx tsc --noEmit -p apps/web` 做型別檢查 |
| ⛔ 訓練型 AI 爬蟲政策 | 等客戶決策 | `app/robots.ts` 目前只放行檢索型，訓練型不列 |

---

## 八、下一步的合理順序

1. ~~建 `src/` 的 .NET solution 與 EF Core 模型~~ ✅ 2026-09-08
2. ~~在能跑的 SQL Server 上套用 migration 與 seeder~~ ✅ 2026-09-08（本機 container）
2b. ~~把確認稿文案與舊站資料匯入資料庫與 Blob~~ ✅ 2026-09-08
2c. ~~後端形狀對齊 NTI 的施工標準（Router / ApiResponse / EF+Dapper 雙軌）~~ ✅ 2026-09-08
3. ~~Content API 的 `categories` / `products` / `solutions` / `pages` / `sitemap`~~ ✅ 2026-09-08
3b. ~~補完其餘公開端點：`articles`、`exhibitions`、`faq`、`certifications`、`downloads`、
   `navigation`、`technologies`、`POST /contact`~~ ✅ 2026-09-08
3c. ~~前台改吃 API，刪掉 `apps/web/content/`~~ ✅ 2026-09-08
4. ~~Admin API~~ ✅ 2026-09-08（後台開發時設 `VITE_ADMIN_MOCK=0` 即打真的後端）
4b. ~~後台在瀏覽器逐畫面驗收（27 個畫面 × 建立／編輯／發布／刪除）~~ ✅ 2026-09-15，
   驗收過程修掉四個缺陷（見第五節）。`legacy-import/run` **決定不做**（2026-09-15）：
   來源檔不在版控、雲端讀不到，而 241 條 301 已在正式庫；要重跑就用本機 CLI，
   個別轉址在後台改（見 [docs/cms-api.md](docs/cms-api.md)）
5. ~~CI/CD 與 Azure 佈署~~ ✅ 2026-09-08
5b. 上線前的收尾：
   - ~~版位素材進 `public-media` + 設 repo 變數 `MEDIA_BASE` + 重跑 `web.yml`~~ ✅ 2026-09-15 複驗
   - 綁 `www.vicround.com`（DNS + SWA 自訂網域）
   - 把 repo 變數 `SITE_URL` 改成正式網域（robots 才會開放索引；現在 canonical
     與 `sitemap.xml` 仍指向 SWA 預設網域）
   - 預覽網域 `vicround.4webdemo.com`（測試 DNS）：頁面已由 `lib/seo.ts` 強制
     `noindex`（非正式站一律如此）。**但 Cloudflare 的 managed robots.txt 仍是
     `Allow: /`**，蓋掉我們的 `Disallow: /` —— 要在 Cloudflare 關掉它才算兩道防線都在
   - 舊站 301 已在正式環境：**對正式站實打 241 條全量驗過，241/241 回 301**，
     狀態碼與目標路徑都與轉址表一致 ✅ 2026-09-15。先前只驗到 `/v1/redirects`
     回得出 241 筆，沒驗站台真的會轉 —— 而當時 middleware 的 matcher 正把
     238 條 `.html` 擋在外面，全部 404
6. ~~Account API 與會員專區~~ ✅ 2026-09-11
6b. ~~客戶產品資料匯入正式站~~ ✅ 2026-09-30（程式經 CI 上線並套用 `AddCaseStudies`；
   `import-products` 對正式 DB 與 `stvicroundprod` 實跑，7 個產品、4 則案例、GRS 證號皆已驗證；
   限會員報告直連私有容器回 404）。**仍待客戶校稿 §19 第 13 項的 9 處疑點**、補實品照與案例成果
6d. 第二批客戶產品資料（83 項）🔧 2026-10-20：依客戶 xlsx 分類重建 family（光學膜 12、紡織 3），佔位
   family 改草稿；83 項產品（12 項草稿）、213 份下載、47 則不具名案例、65 張主圖已在**本機**匯入並逐頁驗過。
   `import-products` 支援 `status` 與 `retire`。**待辦**：與客戶逐筆確認後匯入正式站（含 6c 的清理）；
   146 筆疑點待客戶校稿（`reference/product-docs/資料疑點.md`）；產品線頁的確認稿文案（「八大量產系列」等）需改寫
6c. 客戶案例改為不具名 🔧 2026-10-20：客戶對 OEM／ODM 客戶有保密義務，不能揭露客戶名稱、
   不能展示帶客戶 Logo 的成品。程式已改（`ClientName` → 不具名的 `ClientProfile`，migration
   `ReplaceCaseStudyClientName` 套用時就清掉已存的名稱）。**正式站資料另需清理**：四則案例的
   slug、標題與內文裡的客戶產品名、帶客戶 Logo 的成品照，以及檔名帶客戶名的三個 Blob
7. ~~把前台剩下的五個缺口補完~~ ✅ 2026-09-12：Header 詢問 dialog 真的送出、站內搜尋
   （端點 + `/{locale}/search`）、會員信件流程三頁（verify／forgot／reset）、會員專區的
   變更密碼與新增樣品申請、寄信管道（會員信 + 詢問單通知信與回執）
8. ~~補完寄信的覆蓋範圍與濫用防線~~ ✅ 2026-09-12：會員審核結果通知、樣品申請的
   送出／核准／出貨／拒絕通知、會寄信端點的限流（IP + Email 雙鍵）

---

## 九、怎麼維護這份文件

- **完成一項就改一格**，不要另開新章節堆疊歷史。
- 「擋住的事項」解除時刪掉那一列，並在對應章節改成 ✅／🟡。
- 數量（幾條路由、幾支元件）用指令重數，不要憑印象寫：

  ```bash
  find 'apps/web/app/[locale]' -name page.tsx | wc -l          # 路由檔
  grep -rl 'Todo' 'apps/web/app/[locale]' | wc -l              # 仍是鷹架的
  ls 'mockup/Rounded Design'/*.dc.html | wc -l                 # 確認稿檔案（含 6 個共用元件）
  ```

  ⚠️ **路由檔數 ≠ 頁面數**：動態路由一支服務多個網址，而會員專區的路由在確認稿裡沒有對應頁。
- 狀態與設計分開：**怎麼做**寫在 `docs/`，**做到哪**寫在這裡。

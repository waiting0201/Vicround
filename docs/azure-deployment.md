# Azure Deployment

## 已建立的資源（2026-09-08）

一個資源群組 **`VicRoundUS`**（West US 2），命名比照姊妹專案 `NTIUS`：

| 資源 | 名稱 | 方案 | 位址 |
| --- | --- | --- | --- |
| Function App | `func-vicround-prod` | Flex Consumption FC1、Linux、.NET 10 isolated | `https://func-vicround-prod.azurewebsites.net/api` |
| Static Web Apps | `stapp-vicround-prod` | **Free** | `https://green-desert-0eeb2ce1e.3.azurestaticapps.net` |
| SQL Database | `vicround-sql-prod` / `VicRound` | Basic（5 DTU / 2GB） | 防火牆只開「允許 Azure 服務」 |
| Storage | `stvicroundprod` | StorageV2 LRS | 容器 `public-media`（公開讀）、`member-documents`（私有） |
| Application Insights | `ai-vicround-prod` | 隨用隨付 | Functions 遙測 |

**尚未建立**（刻意）：Key Vault（密鑰放 Function App 應用程式設定）、staging 環境與部署插槽
（Flex Consumption 沒有插槽）、Front Door / WAF。

**自訂網域**：SWA 已綁預覽網域 `vicround.4webdemo.com`（2026-09-11，狀態 Ready），
DNS 代管在 Cloudflare 且開啟 proxy——見下方「CDN 在 SWA 前面時」。正式網域
`www.vicround.com` 尚未綁定，repo variable `SITE_URL` 也還停在 SWA 預設網域，
因此 canonical 與 `sitemap.xml` 目前仍指向 `green-desert-…azurestaticapps.net`。

**部署身分**：Entra 應用程式 `github-vicround-deploy` + GitHub OIDC 同盟認證，
對 `VicRoundUS` 有 Contributor。GitHub 端只存 `AZURE_CLIENT_ID` / `AZURE_TENANT_ID` /
`AZURE_SUBSCRIPTION_ID` 三個非機密值，**沒有任何長期憑證**；SWA 的部署 token 與
DB 連線字串都在流程中現拿現用。

⚠️ GitHub 現在送的 OIDC subject 是「不可變識別碼」格式
（`repo:<owner>@<ownerId>/<repo>@<repoId>:...`），與傳統的 `owner/repo` 不同——
兩種都要建同盟認證，否則會得到 `AADSTS700213`。

## Resources

| Component | Azure service | Notes |
| --- | --- | --- |
| Public site + admin (Next.js, SSR) | **Static Web Apps — Free plan (hybrid Next.js)** | runs SSR on SWA's managed Node backend; locale-prefixed routes `/{en,zh-Hant}/...`; **built-in global CDN + free managed TLS** |
| CMS API (.NET 10, Azure Functions) | **Function App (Linux, isolated)** | `fn-public` + `fn-admin`; deployment slots `staging` + `production` |
| Database | **Azure SQL Database** | General Purpose; geo-backup |
| Media | **Blob Storage** (public read container) | served via direct Blob URL at launch; add Azure CDN later if needed |
| Secrets | **Key Vault** | DB connection, **JWT signing key**, email creds, revalidate secret |
| Monitoring | **Application Insights** + Log Analytics | Functions + Next.js; alerts on errors/latency |
| Identity (admin) | **self-built JWT** in the Admin API (`Users`/`Roles` in SQL) | no Entra ID dependency |
| Edge / WAF (later) | **Azure Front Door** | deferred — adds WAF, SLA, advanced cache purge once traffic/security warrant |

**SWA Free + Next.js hybrid SSR — verified against Microsoft Learn (`deploy-nextjs-hybrid`,
updated 2026-01):**

- **SSR works on Free.** A managed backend that runs SSR is provided automatically for every
  hybrid Next.js deployment on **all plans**, Free included.
- ⚠️ **Hybrid Next.js support is in _Preview_** — no GA SLA, behavior may change. This is the
  main risk to weigh for a production site; if unacceptable, go **SWA Standard** or host Next.js
  on **App Service / Container Apps** (non-preview).
- **250 MB app-size cap.** 因此 `next.config.ts` 設 `output: 'standalone'`，CI 自建產物後以
  `skip_app_build: true` 上傳（`app_location: apps/web`）。產物由
  `apps/web/scripts/pack-standalone.mjs` 收尾，`check-size.mjs` 在 build 當下擋 250MB。

  ⚠️ **2026-09-08 踩坑（結論已修正）。** 自建 standalone 一開始三次都停在
  `Web app warm up timed out`，當時誤判成「SWA 只吃 Oryx 建的產物」而改走 Oryx。
  對照姊妹專案 NTI／EuniceMed 後，真正的原因是產物形狀，共三件事：

  1. pnpm workspace 下 Next 會把入口放在 `.next/standalone/apps/web/server.js`，
     而 SWA 找的是根目錄的 `server.js` —— 找不到入口就是 warm up timeout，沒有其他訊息。
  2. `.next/static` 與 `public/` Next **不會**自己放進 standalone。少了它們，
     部署會顯示成功而 CSS、字型與整個 `/admin` 全部 404。
  3. 壓平巢狀時只能搬 app 自己的檔案；`node_modules` 已經在 standalone 根，一起搬會變成
     `Cannot find module 'styled-jsx/package.json'`（第一次修時就是這樣壞的）。

  另外 CI 必須以 `NPM_CONFIG_NODE_LINKER=hoisted` 安裝 —— SWA 的打包器不跟隨符號連結。
  **不要**改用 `outputFileTracingRoot` 來避開巢狀：那會讓相依變成指向 standalone 之外的
  符號連結，體積下降看起來像優化，SWA 打包時卻以 `Could not find file .../node_modules/react`
  失敗（見 `apps/web/next.config.ts` 的註解）。
- **Linked backends (SWA-integrated Azure Functions/App Service) need Standard + ≥S1** — we do
  **not** use that feature. The Next.js SSR server calls the Functions API directly over HTTPS,
  so Free is sufficient.
- Other Free limits: no SLA, ~100 GB/month bandwidth, up to 2 custom domains, no
  private endpoints/WAF. ISR *image* caching is unsupported (we use SSR + `revalidateTag`, so
  this doesn't bite).

**Function hosting plan:** start on **Flex Consumption** (scales to zero, cheapest). Move
`fn-admin` to **Premium** later only if cold starts on the editor experience or VNet/private-
endpoint access to SQL become necessary.

Group everything in one resource group per environment (`rg-vicround-prod`,
`rg-vicround-stg`). Prefer infrastructure-as-code (Bicep) checked into `infra/`.

## Environments

`dev` (local) → `staging` → `production`. Staging mirrors prod and is the place to validate
migrations and content imports before go-live. Production deploys via **slot swap** (deploy to
`staging` slot, warm up, swap) for zero-downtime.

## CI/CD

GitHub Actions (or Azure DevOps). Two pipelines:

- **API (Functions)** — `dotnet build` → `dotnet test` → `func`/`dotnet publish` → deploy to
  Function App `staging` slot → run `dotnet ef database update` against the target DB → swap to
  production.
- **Web (Next.js)** — `npm ci` → `npm run lint` → `npm test` → `npm run build` → deploy to
  **Static Web Apps** (Azure SWA deploy action / Oryx build).

Migrations run as an explicit, gated pipeline step (never auto-run on Function startup in
prod). After a deploy that changes templates, trigger a `revalidateTag` sweep / redeploy so new
markup is served.

## Configuration & secrets

- No secrets in source, `appsettings.json`, or `local.settings.json`. The Function App reads
  from **Key Vault references**; pipelines use OIDC federated credentials (no stored publish
  profiles).
- Per-environment settings: DB connection (Key Vault), **JWT signing key + issuer/audience**
  (Key Vault), allowed CORS origins (the Next.js site domain only), `Culture` defaults, Blob
  base URL, App Insights key, the **Next.js `revalidateTag` secret** shared by `fn-admin`,
  and the **SMTP 設定**（下一節）。
- Restrict SQL access via the firewall (allow Azure services + the Function App outbound IPs;
  private endpoint only once on a VNet-capable Functions plan). Connect with a least-privilege
  SQL login.

## 資料備份（後台「網站設定」，2026-12-18）

後台按「建立備份」只寫一個狀態檔，真正的打包由 **`BackupFunction`（Timer，每分鐘一次）** 在背景跑，
把整個資料庫（JSON）與 `public-media`、`member-documents` 的原檔串流寫進私有容器 **`backups`**。
規格見 [cms-api.md](cms-api.md)「網站設定 → 資料備份」。部署上要注意：

- ⚠️ **`ConnectionStrings:BlobStorage` 必須帶 `AccountKey`。** 下載連結是 Function 自己簽的 SAS；
  改用受控識別或 SAS 形式的連線字串時簽不出來，`/link` 會回 500，訊息寫明「沒有帳戶金鑰」。
  日後若要拿掉帳戶金鑰，得把 `BackupBlobStore.CreateReadLink` 改成 user delegation key。
- **`backups` 容器第一次備份時自動建立，存取層級為私有**，不要改成公開——zip 內含會員個資與密碼雜湊。
- **Timer 需要 `AzureWebJobsStorage`**（單例鎖放在那裡）。Flex Consumption 本來就要求這個設定；
  本機 `local.settings.json` 指向 Azurite 即可。排程寫死在程式裡（`0 */1 * * * *`），沒有對應的 app setting。
- **`host.json` 的 `functionTimeout` 是 `01:00:00`。** 這是整個 App 的上限（包含 HTTP，但 HTTP 仍會在
  約 230 秒被前端負載平衡切斷，不受影響）。備份超過 1 小時會被砍；狀態檔停在 running，
  2 小時後在後台顯示為失敗，不會擋住下一次。
- **不要改用 QueueTrigger**：`Microsoft.Azure.Functions.Worker.Extensions.Storage.Queues` 5.4.0～5.5.6
  會讓 Core Tools 4.8.0 的 host 起不來（姊妹專案 NTI 實測）。
- **lifecycle 規則當第二道防線**（✅ 2026-12-18 已在 `stvicroundprod` 建立 `expire-backups-30d`；
  建立前該帳戶沒有任何規則）：程式只留最近 5 份，但清理失敗時舊 zip 會留著。
  30 天自動刪除（`jobs/` 狀態檔一起，免得清單出現指向已刪 zip 的列）：

  ```bash
  az storage account management-policy create -g VicRoundUS --account-name stvicroundprod --policy '{
    "rules": [{
      "name": "expire-backups-30d", "enabled": true, "type": "Lifecycle",
      "definition": {
        "filters": { "blobTypes": ["blockBlob"], "prefixMatch": ["backups/"] },
        "actions": { "baseBlob": { "delete": { "daysAfterModificationGreaterThan": 30 } } }
      }
    }]
  }'
  ```

  ⚠️ `management-policy create` 會**整份取代**帳戶既有的規則；先用
  `az storage account management-policy show` 看有沒有別的規則，有的話合併後再送。
- Azure SQL 預設開啟 `ALLOW_SNAPSHOT_ISOLATION`，備份會在同一個快照裡讀完所有表
  （manifest 的 `consistentSnapshot: true`）。Basic 5 DTU 下讀完整個資料庫約數秒，不必另排離峰時段。

## 寄信（會員信與詢問單通知）

全部的交易信都走 **SMTP**（`Api/Services/IEmailSender.cs`）。押在 SMTP 而不是
Communication Services 的 SDK，是因為 ACS Email 本身就提供 SMTP relay，SendGrid、M365 與
客戶自己的郵件主機也都是 SMTP —— 一套實作涵蓋所有候選管道，也不必多背一個 Azure SDK 相依。

會寄出的信共 **10 封**（三個 notifier）：

| 觸發 | 收件人 | 實作 |
| --- | --- | --- |
| 註冊、重寄驗證信 | 會員 | `EmailMemberNotifier` |
| 忘記密碼 | 會員 | 同上 |
| 後台核准／拒絕會員 | 會員（拒絕信附後台必填的理由） | 同上 |
| 詢問單送出 | 收件窗口（Reply-To＝客戶）＋ 客戶回執 | `InquiryNotifier` |
| 樣品申請送出 | 收件窗口（Reply-To＝申請人）＋ 會員回執 | `SampleRequestNotifier` |
| 樣品申請核准／出貨／拒絕 | 會員（出貨信附物流資訊） | 同上 |

**樣品申請的其餘狀態（審核中、已送達、已取消）刻意不寄信**：一張單走完流程有六次狀態
變動，每次都寄只會讓人把我們設成垃圾郵件。收信的人沒有要做的事，就不該收到信。

| 設定鍵 | 說明 |
| --- | --- |
| `Mail:Host` | SMTP 主機。**與 `Mail:From` 兩者缺一就不寄信**（記一筆 Warning，不擋流程） |
| `Mail:Port` | 預設 `587` |
| `Mail:User` / `Mail:Password` | 留空則匿名寄送（內網 relay 的常見設定）。密碼放 Key Vault |
| `Mail:From` / `Mail:FromName` | 寄件位址與顯示名稱（預設 `VicRound`） |
| `Mail:UseStartTls` | 預設 `true`，設 `false` 才關掉 |

**正式環境用 Brevo 的 SMTP relay**（2026-11-27 決定）：

> Azure App Settings 的名稱**不能有冒號**：在 Portal／`az` 一律寫成雙底線（`Mail__Host`、
> `Site__BaseUrl`），.NET 設定系統會自動把 `__` 對應回 `Mail:Host`。下表左欄就是要填進 Azure 的名稱。

| Azure 設定名稱 | 值 |
| --- | --- |
| `Mail__Host` | `smtp-relay.brevo.com` |
| `Mail__Port` | `587`（**不能用 465**：`System.Net.Mail.SmtpClient` 只支援 STARTTLS，不支援隱式 TLS；587 被擋時改 `2525`） |
| `Mail__UseStartTls` | `true` |
| `Mail__User` | Brevo 後台「SMTP & API → SMTP」頁顯示的 **SMTP login**（形如 `xxxxxx@smtp-brevo.com`），**不是**登入 Brevo 的帳號 |
| `Mail__Password` | 同一頁產生的 **SMTP key**（不是 API key），放 Key Vault |
| `Mail__FromName` | 寄件人顯示名稱（預設 `VicRound`） |
| `Site__BaseUrl` | 正式網域（例：`https://<正式網域>`），信裡的連結靠它 |
| `Mail__From` | 已在 Brevo 驗證過網域的位址；寄件網域要先在 Brevo 完成 SPF／DKIM／DMARC，否則會進垃圾信匣 |

另外需要 **`Site:BaseUrl`**（`SiteSettings` 的 `site.baseUrl` 若有值會優先，但站台設定
已不開放後台編輯，2026-10-23）：信裡的連結是絕對網址，沒有它就**不寄**並把連結寫進
遙測——寧可不寄，也不要寄出一封連結是壞的信。

同理，發布後通知前台更新快取的 webhook 網址設在 **`Revalidate:WebhookUrl`**（密鑰是
`Revalidate:Secret`），`SiteSettings` 的 `revalidate.webhookUrl` 有值時優先。

寄信失敗永不讓業務動作失敗：帳號已經建好、詢問單已經落庫，失敗只記 Error。

**本機驗證**（不需要真的郵件主機）：起一個收件槽（任何 SMTP sink 皆可），在
`Api/local.settings.json` 設 `Mail:Host=localhost`、`Mail:Port=1025`、`Mail:UseStartTls=false`、
`Mail:From`、`Site:BaseUrl=http://localhost:3000`，就能把註冊 → 驗證 → 忘記密碼 → 重設
整條流程走完。

## 前台的 build-time 變數（GitHub repo variables）

`web.yml` 會把下列 repo variable **內嵌進建置產物**，所以改了變數必須重跑 workflow 才生效。

| Variable | 用途 | 沒設定時的行為 |
| --- | --- | --- |
| `SITE_URL` | canonical、`hreflang`、`sitemap.xml`、`llms.txt` 的絕對網址 | 退回 SWA 預設網域，且 `app/robots.ts` 判定為非正式站 → 整站 `Disallow: /` |
| `MEDIA_BASE` | 版位素材（banner、產品照）的根位址 | 空字串 → 圖片輸出相對路徑 `/assets/...` |
| `MEMBERS_ENABLED` | 前台會員區的總開關（`lib/features.ts`） | 關閉：入口不渲染、會員網址一律 404 |
| `TURNSTILE_SITE_KEY` | 詢問表單（`/contact` 與聯絡 dialog）的 Cloudflare Turnstile site key | 不顯示驗證元件 |

⚠️ **`TURNSTILE_SITE_KEY` 要與 Function App 的 `AntiBot:TurnstileSecret` 成對設定。**
只設 secret：前台送不出 token，**所有詢問都會被擋下**；只設 site key：後端照樣放行，
驗證等於沒開。上線順序是先設 site key 並重跑 web workflow，確認表單出現驗證元件，再設 secret：

```bash
gh variable set TURNSTILE_SITE_KEY --body "<site key>"
gh workflow run web.yml --ref master
az functionapp config appsettings set -g VicRoundUS -n func-vicround-prod \
  --settings "AntiBot__TurnstileSecret=<secret key>"
```

Turnstile 小工具的「網域」要列入實際對外的網域（`vicround.4webdemo.com`，正式上線再加
`www.vicround.com`）；不在清單上的網域會顯示錯誤、拿不到 token。

⚠️ **`MEDIA_BASE` 是三處綁在一起的開關**，只改一邊就是整站版位圖 404：

1. [page-assets.ts](../apps/web/lib/page-assets.ts) 用它組出圖片網址（`{MEDIA_BASE}/assets/xxx.jpg`）；
2. [pack-standalone.mjs](../apps/web/scripts/pack-standalone.mjs) 在它**有值**時把 `public/assets`
   排除在產物外（250MB 額度不花在圖片上）；
3. `apps/web/public/assets/` 本來就不進版控（客戶素材，見 `.gitignore`），
   因此 CI 的 checkout **從來就沒有**這些檔案。

→ 正式環境沒有「不設 `MEDIA_BASE`」這個選項：素材必須先進 `public-media` 的 `assets/`
前綴，再設這個變數。兩者缺一，首頁 hero、22 個內頁 banner 與產品照全部 404
（2026-09-11 實際踩到——變數從未設定，而檔案不在版控，兩邊同時落空）。

```bash
az storage blob upload-batch --account-name stvicroundprod --auth-mode login \
  --destination public-media --destination-path assets \
  --source apps/web/public/assets --pattern "*.jpg" \
  --content-cache-control "public, max-age=31536000, immutable" --overwrite

gh variable set MEDIA_BASE --body "https://stvicroundprod.blob.core.windows.net/public-media"
gh workflow run web.yml --ref master          # build-time 變數，必須重新 build
```

驗證：`curl -o /dev/null -w '%{http_code}' https://<站台>/assets/banner-brand.jpg` 應為 200。
回 404 而 `/brand/*.png`、`/fonts/*.woff2` 正常，就是這一節描述的故障。

## CDN 在 SWA 前面時（Cloudflare）

自訂網域若代管在 Cloudflare 並開啟 proxy，**有些回應不再由本站決定**，排查時要先排除：

- **Scrape Shield → Email Address Obfuscation** 會把頁面裡的 email 改寫成
  `[email protected]` + `__cf_email__` 解碼腳本。爬蟲與無 JS 環境看到的就是那串佔位字。
- **Managed robots.txt** 會蓋掉 `app/robots.ts` 產生的內容。這會與「非正式站整站
  `Disallow: /`」的策略直接衝突：Cloudflare 那份是 `Allow: /`。
  → 因此 `lib/seo.ts` 在 `IS_PRODUCTION_SITE` 為 false 時**一律輸出 meta `noindex`**：
  robots.txt 可能根本不是我們回的，但 meta 標籤在頁面裡，CDN 蓋不掉。判準綁在
  `SITE_URL` 上，正式網域上線那天自己失效。
- 兩者疊加時最危險的組合是：CDN 網域開放索引，但頁面的 canonical 仍指向
  `SITE_URL` 設定的另一個網域——等於把權重導向一個被 robots 封鎖的位址。

## Scaling & resilience

- Functions scale automatically; public pages are SSR but their upstream data is tag-cached in
  Next.js, so the API is hit on cache miss / after a publish `revalidateTag` — load stays
  modest. SWA's built-in CDN serves visitors.
- Azure SQL: start General Purpose, scale DTU/vCore as needed; geo-redundant backups.
- Health-check function wired to platform probes; App Insights availability tests on key
  public URLs in **both locales**.
- The SWA CDN + Next.js Data Cache are the first line of defense — ensure the publish-time
  **`revalidateTag`** (both locales) fires so editors see changes promptly while anonymous
  traffic stays on cached HTML.

## Go-live checklist

- [x] `ConnectionStrings:BlobStorage` 帶 `AccountKey`（2026-12-18 確認）；`stvicroundprod` 已有
      `backups/` 的 30 天 lifecycle 規則 `expire-backups-30d`（2026-12-18 建立）。
- [ ] 後台「網站設定」建一份備份並下載成功（zip 內含個資，由管理員自己按）。

- [ ] DNS `www.vicround.com` → SWA custom domain; SWA-managed TLS validated; apex redirect set.
- [ ] Every legacy `*.html` / `/store/*` URL 301s to its `/{locale}/...` equivalent (verify
      against the legacy sitemap — see [sitemap.md](sitemap.md)); `/` redirects to default locale.
- [ ] Content + redirect seeder run against prod DB; spot-check both locales (`/en`, `/zh-Hant`).
- [ ] `sitemap.xml` lists both locale URLs with `hreflang`; `robots.txt` correct; Admin + draft
      routes disallowed.
- [ ] Submit new sitemap to Search Console; monitor 404s/redirects post-launch.

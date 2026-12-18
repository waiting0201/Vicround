# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Communication

- **一律使用繁體中文回應。** 無論使用者用什麼語言提問，Claude Code 在本專案中的所有回覆都必須使用繁體中文（程式碼、指令、檔案路徑、專有名詞等可保留原文）。

## Project

VicRound (盈絲實業有限公司) corporate + product-catalog website rebuild. VicRound is a
materials manufacturer with three product lines — **Optical Film**, **Textile & Foam** and
**Acoustic** — plus industry **Solution** pages (7 industries; the entity formerly called
*Application*), a **Technologies** section, a **Resources** hub (News & Exhibitions, Insights,
Technical articles, FAQ, Downloads), ESG/sustainability + certifications, **Partnership**, and a
gated **member area** for spec sheets and sample requests. The public site is bilingual
(English `en`, Traditional Chinese `zh-Hant`) and SEO-critical (~118 indexed pages today).
Content is editor-managed through a headless CMS.

> Information architecture follows **Sitemap-0819**, i.e. the version implemented in
> `mockup/Rounded Design/` (32 pages).

> Status: greenfield. This repo currently holds planning docs only — no application code yet.
> Build the solution to match the architecture in [docs/](docs/) before writing features.

## Stack

- **Backend / CMS API** — **Azure Functions (.NET 10 isolated worker + ASP.NET Core Integration)**，
  單一 `Api/` 專案（namespace `VicRound.Api`）。**唯一 HTTP entry point 是 `RouterFunction`（catch-all）**，
  分派與授權集中在 `AppRouter`；**EF Core 寫入 + Dapper 讀取雙軌**，schema 權威為
  `Api/Data/Migrations/`。形狀對齊姊妹專案 NTI 的 `docs/10-backend-design.md`（2026-09-08 決定）
- **Frontend** — **Next.js (App Router, React/TypeScript)**, **SSR** for SEO, **locale-prefixed
  routing** (`/en`, `/zh-Hant`, default `en`)
- **CMS** — **self-built** admin app: a **Vite + React SPA** (`apps/admin`) built into
  `apps/web/public/admin` and served at `/admin` on the same origin, calling the Admin Functions
  API; no third-party/headless CMS product. It is deliberately *not* part of the Next.js route
  tree — the front-of-site bundle carries none of the editor's weight, and the admin carries no
  SEO machinery (2026-09-06 決定，作法對齊 EuniceMed)
- **Database** — Azure SQL Database (SQL Server)
- **Auth** — self-built **JWT** (access + refresh); two fully separate identities: Admin API
  (`Users`, roles `Admin`/`Editor`) and front-of-site members (`Members`, `/api/v1/account/**`)
- **Hosting** — Azure (Functions for the API, **Azure Static Web Apps — Free plan** hybrid-
  Next.js for the site, Blob Storage). SWA Free runs SSR on its managed backend and provides the
  built-in CDN + TLS. Caveats: hybrid Next.js is **Preview**, 250 MB app cap → build with
  `output: 'standalone'`. Azure Front Door / WAF is a **later upgrade**. See
  [docs/azure-deployment.md](docs/azure-deployment.md).

## Documentation index (the "檢索" / retrieval map)

Read the relevant doc before touching a subsystem — these capture the cross-cutting design
that no single source file makes obvious.

| Doc | Read it when |
| --- | --- |
| [STATUS.md](STATUS.md) | 想知道**做到哪裡了**（各子系統狀態、擋住的事項、下一步順序） |
| [docs/architecture.md](docs/architecture.md) | Understanding overall layout, projects, request flow, i18n & caching strategy |
| [docs/cms-api.md](docs/cms-api.md) | Adding/changing API endpoints — public Content API, member Account API, authenticated Admin API |
| [docs/cms.md](docs/cms.md) | The self-built CMS — admin UI stack, JWT auth flow, publish→revalidate |
| [docs/admin-ui.md](docs/admin-ui.md) | 動後台介面時 —— 7 種畫面型別、清單／編輯頁樣式、狀態色彩對照、文案語氣 |
| [docs/database.md](docs/database.md) | Schema（依 14 個功能單元分章）, the translation-table i18n pattern, migrations, seeding, super-admin seed |
| [docs/sitemap.md](docs/sitemap.md) | URL/route map, dynamic `sitemap.xml`, hreflang, JSON-LD, legacy `/store/*` + `/application` redirects |
| [docs/azure-deployment.md](docs/azure-deployment.md) | Provisioning, CI/CD, environments, secrets, scaling |

## Conventions (the "規範" / standards)

These are project-specific decisions a future instance can't infer from the code alone.

- **Three API surfaces, never mixed.** Public Content API (`/api/v1/**`) is read-only,
  anonymous, and cacheable. Account API (`/api/v1/account/**`) is member-authenticated and writes
  only member-owned rows (`no-store`, never cached). Admin API (`/api/admin/**`) is authenticated
  CRUD for editors. Separate DTOs and validation throughout — the public app has **no content
  write path** at all.
- **The CMS is ours.** The admin UI is a self-built Next.js area calling the Admin Functions
  API; don't pull in a third-party CMS. Content modeling lives in our SQL schema. See
  [docs/cms.md](docs/cms.md) for the CMS stack and JWT auth flow.
- **i18n via translation tables, not duplicated rows.** Every content entity has a base row
  + an `*Translation` row per culture (see [docs/database.md](docs/database.md)). Culture comes
  from the URL's `[locale]` segment — `Accept-Language` is only a fallback when no locale is in
  the path (default `en`). Never hard-code UI strings or content in source.
- **URLs are content, not derived.** Each entity carries an editor-set `Slug`; public paths are
  `/{locale}/{slug}` (locale ∈ `en`, `zh-Hant`). Changing a slug — or a legacy `.html`/`store`
  URL — must resolve via a 301 in the `Redirects` table; never silently break an indexed URL.
- **Locale lives in the URL.** Every public route is under a `[locale]` segment; the locale
  segment is the source of truth for culture (not `Accept-Language`). Root `/` redirects to the
  default locale. Each page links its other-locale counterpart via `hreflang`.
- **SEO is a feature, not an afterthought.** Every public page exposes title/description/
  canonical/hreflang via Next.js Metadata. Public routes are **server-rendered (SSR)** so
  crawlers get fully-rendered HTML. Upstream API fetches use the Next.js **Data Cache with
  tags**; on publish the Admin API calls a Next.js `revalidateTag` webhook (both locales) so
  content refreshes without hitting the DB on every request. The sitemap is generated from the
  DB, not hand-maintained.
- **Members are not CMS users.** The front-of-site member system (`Members`, `SampleRequests`)
  is fully isolated from the admin identity (`Users`, `Roles`): separate tables, separate JWT
  issuer/audience/signing key/cookie. A token from one surface is always `401` on the other. The
  Account API (`/api/v1/account/**`) lives on `fn-public` but can only touch the member tables —
  it has no content write path. See [docs/database.md](docs/database.md) §14.
- **No audit tables.** We keep business data (inquiries, sample requests and their per-stage
  timestamps) but build no `AuditLogs` / `ContentVersions` / `LoginAttempts` / download-history
  tables. Every table still carries `CreatedAt` / `UpdatedAt` / `PublishedAt`.
- **Strongly-typed table vs content block** is a judgement call with three written criteria
  (cross-page reuse, queryable/structured-data, own lifecycle) — see
  [docs/database.md](docs/database.md) §09. Don't add a table or a block type without checking them.
- **設計 token 的真相來源是 mockup。** 客戶已確認 `mockup/Rounded Design/` 的視覺，其
  `_ds/` 設計系統由 `pnpm sync:tokens` 逐字複製進 `apps/web/app/ds/` 與 `apps/admin/src/ds/`；
  要改視覺就改 mockup 再同步，不要直接改 app 裡的副本。根目錄 `design-system/tokens.css` 是更早
  的 CIS 推導版（另一套命名與色值），只作溯源，**不可**拿來接程式。前台全站為深色底（#0a0a12）。
- **Media lives in Blob Storage**, referenced by URL in the DB — never store binaries in SQL.
  Two containers: `public-media` (CDN URL) and `member-documents` (private, SAS-only).
- **Migrations are the only way to change schema.** Add an EF Core migration; never edit the
  DB by hand or check in ad-hoc ALTER scripts.

## Common commands

```bash
# ── 後端 — 從 repo 根目錄 ────────────────────────────────────────────
dotnet build VicRound.slnx
dotnet test  VicRound.slnx
dotnet test  VicRound.slnx --filter "FullyQualifiedName~Pbkdf2PasswordHasherTests"   # 單一組測試

# EF Core：-p 是 migration 所在的專案，-s 是提供設定的 startup 專案
dotnet ef migrations add <Name> -p Api -s Api
dotnet ef database update       -p Api -s Api
dotnet ef migrations has-pending-model-changes -p Api -s Api

# 連線字串一律走環境變數，永不進版控。本機（SQL Server container，資料庫 VicRound）：
export VICROUND_SQL_CONNECTION='Server=localhost,1433;Database=VicRound;User Id=sa;Password=<local-password>;TrustServerCertificate=True'

# 三層 seeder / 匯入（全部冪等，只補缺不覆寫）。VR=Api/bin/Debug/net10.0/VicRound.Api.dll
dotnet $VR seed [--migrate]        # B 層：super admin、產品線、Solutions、Pages、導覽…
dotnet $VR import-content          # C 層：確認稿文案進翻譯表
                                   #（來源：Api/Data/Seeding/ContentImport/confirmed-copy.json）
dotnet $VR import-products         # C 層：客戶產品資料（規格書／報告／證書／客戶案例）→ Blob + DB
                                   #（文字與原始檔都在 reference/product-docs/，含客戶資料、不進 GitHub；
                                   #  需 Azurite，--root 可改）
dotnet $VR import-legacy           # C 層：舊站圖片→Blob、blog→Articles、舊網址→301
                                   #（需 Azurite；reference/ 不在版控，本機才跑得動）

# Functions host（需 Core Tools 與 Azurite；設定放 Api/local.settings.json）
azurite --silent --skipApiVersionCheck --location ~/.azurite &   # 本機 Azurite 版本較舊，需略過 API 版本檢查
cd Api && func start                         # GET http://localhost:7071/api/v1/health

# ── 前台與後台 — 從 repo 根目錄（pnpm workspace）─────────────────────
pnpm install
pnpm dev                                     # 前台 apps/web（Next.js）
pnpm dev:admin                               # 後台 apps/admin（Vite SPA）
pnpm build                                   # 先 build admin 進 apps/web/public/admin，再 build web
pnpm lint                                    # ⚠️ 本機目前跑不起來（eslint-config-next 模組解析），暫用
                                             #    npx tsc --noEmit -p apps/web 做型別檢查
pnpm sync:tokens                             # 從 mockup 同步設計 token 進兩個 app

node scripts/check-content-language.mjs      # 擋輸入法誤植與英文欄位混入中文
node scripts/check-admin-links.mjs           # 後台的關聯欄位都要在 AdminResources.cs 有登記
```

## 前台頁面現況（2026-12-08）

**客戶確認稿的 25 個頁面已全數實作**（版型、色彩、字級、間距逐項對照
`mockup/Rounded Design/`），對應 `apps/web` 的 19 條路由檔。另有 **14 條功能頁**路由——
確認稿沒有這幾頁，所以版型沿用既有語彙（會員專區走殼層的 Tailwind、其餘走內頁的
Container／卡片），不自創第二套視覺：

- `/{locale}/products/{category}/{slug}` 產品詳情 —— 接 `GET /v1/products/{slug}`
- `/{locale}/insights`｜`/{locale}/blog` 洞察與技術文章列表（`ArticleIndex`）—— 接
  `GET /v1/articles?type=`；文章內頁麵包屑經過對應列表頁
- `/{locale}/search?q=` 站內搜尋 —— 接 `GET /v1/search`，原生 GET form，`noindex`
- `/{locale}/member/forgot`｜`/member/verify?token=`｜`/member/reset?token=` 信件流程三頁
  —— **網址與 `EmailMemberNotifier` 組出的連結一致**，改一邊就要改另一邊
- `/{locale}/account/**`（7 條，含變更密碼與新增樣品申請）會員專區 —— 接 Account API，
  **資料一律在瀏覽器端取**（`no-store` + 會員 JWT，不得進 Data Cache）。例外是新增樣品申請
  的產品選單：那是公開內容，在伺服器端用 `/v1/products` 取好再傳下去

**文章內文的目錄錨點由前台補**（2026-12-08）：後台 TipTap 產出的是裸 `<h2>`，
`components/ArticleBody.tsx` 的 `withHeadingIds` 在渲染時補 `id`，內文與 `tableOfContents`
共用同一支，兩邊錨點必然一致。**不要要求編輯者手填錨點，也不要在寫入端另補一套**；
已自帶 `h2 id`／`section id` 的內文（隱私權條文）原樣不動。

**寄信管道已接上**（2026-09-12）：`SmtpEmailSender`（SMTP，一套涵蓋 ACS relay／SendGrid／
M365／自架主機）+ 三個 notifier —— `EmailMemberNotifier`（驗證、重設密碼、審核結果）、
`InquiryNotifier`（詢問單）、`SampleRequestNotifier`（樣品申請的送出與狀態變動）。
信裡的連結需要 `Site:BaseUrl`（設定檔）；**沒設定 `Mail:Host`/`Mail:From` 或 base URL 時
不寄、不擋、只記 Warning**，本機與未配置的環境照樣能把流程走完。10 封信的清單與設定鍵見
[docs/azure-deployment.md](docs/azure-deployment.md) 的「寄信」。

**會寄信的端點一定要限流**（`AccountAuthHandler.RequireQuota`）：以 IP 為鍵擋連打、
以 **Email** 為鍵擋「拿別人的信箱來洗」，兩個鍵缺一不可——換 IP 就繞過前者。
登入只以 IP 為鍵：以 Email 計數等於給攻擊者一個把人鎖在門外的開關。

**資料備份走背景工作**（2026-12-18）：後台「網站設定」（只給 Admin，權限碼 `settings.*`）按下去只寫
`backups/jobs/{id}.json`，由 `BackupFunction`（Timer，每分鐘）打包成 zip 串流進私有容器 `backups`。
**不要在 HTTP 請求裡組 zip**（約 230 秒就斷），**不要改用 QueueTrigger**（Storage.Queues 擴充套件會讓
host 起不來）。表清單取自 EF 模型，新增的表自動納入；新增上傳容器時要加進 `BackupContainers.Sources`。
`settings` 有權限碼、沒有 CRUD 單元——列在 `PermissionCodes.NonResourceUnits` 與 `menu.ts` 的 `STANDALONE_TYPES`。

進度明細見 [STATUS.md](STATUS.md)。

**文案全部來自 Content API**（2026-09-08 起）：頁面拿 `/v1/pages/{slug}` 的 banner、CTA 與版塊，
清單頁拿各實體端點；`apps/web/content/` 已刪除。UI 標籤（按鈕、表單欄位、篩選鈕）留在
`apps/web/messages/{locale}.json`，**內容**一律進翻譯表。
繁中仍是暫譯，**待客戶校稿**——校稿改的是資料庫，不再改程式碼。
`node scripts/check-content-language.mjs` 會擋掉輸入法誤植與英文欄位混入中文。

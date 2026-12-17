# 環境部溫室氣體盤查代碼速查器（`code-lookup-web`）| 晧脈元素庫 · 17 `Cl` 氯

獨立靜態 Web 工具箱（無後端、零留存、可單獨部署至 Cloudflare Pages 或任何靜態主機），核心資料 100% 程式化萃取自環境部《溫室氣體盤查作業相關代碼檔V2.ods》`[C-MOENV-CODES-V2]`：

- **附表七**：設備代碼表（358 筆）
- **附表八**：原(燃)物料代碼表（6,222 筆）
- **附表四**：行政院主計總處行業統計分類（第11次修正）之行業代碼（522 筆）
- **附表五**：臺灣地區郵遞區號前3碼一覽表（371 筆）
- **交叉參考**：附表十 溫暖化潛勢（GWP，297 筆：129 筆對照至附表八、168 筆標示停用且未列於附表八）

## 目錄結構

```text
code-lookup-web/
├── index.html                    # 雙分頁主頁（代碼速查器 / 指南與來源依據）
├── package.json                  # npm 腳本與 TypeScript 依賴
├── tsconfig.json                 # TypeScript 嚴格編譯設定
├── public/
│   ├── _headers                  # Cloudflare Pages 快取與安全標頭
│   └── _redirects                # /guide 路由重導至 /index.html
├── refs/
│   ├── 溫室氣體盤查作業相關代碼檔V2.ods
│   └── 113年2月5日公告溫室氣體排放係數.ods
├── scripts/
│   ├── extract_codes.py          # ODS 程式化萃取腳本（處理重複儲存格與 text:s）
│   ├── verify_codes.py           # 15 項自動驗證閘門 + 別名目標檢查
│   └── build.mjs                 # 編譯 TypeScript 並輸出 dist/
├── src/
│   ├── types.ts                  # 資料型別定義
│   ├── search.ts                 # 檢索與別名比對引擎
│   ├── links.ts                  # 附表七↔八雙向配對聯動引擎
│   ├── app.ts                    # 雙欄工作台、輔助參考頁、配對清單與指南
│   ├── styles.css                # 淺／深色主題、置頂表頭與響應式樣式
│   └── data/
│       ├── citations.json        # 權威來源登錄表
│       ├── codes_master.json     # 7,473 筆主資料（含 source_row 與 citation_id）
│       ├── search_aliases.json   # 獨立檢索別名層（is_official: false）
│       ├── equipment_material_links.json # 設備↔物料配對建議規則（is_official: false）
│       └── v2_changelog.json     # V2 表單說明 R3–R4 新增 20 筆 GG 物質
├── data/audit/
│   ├── extraction_report.md      # 萃取與欄位錯位稽核報告
│   └── gwp_table10_raw.json      # 附表十原始 297 筆存證
└── dist/                         # npm run build 產出之獨立可發布靜態站點
```

## 本機建置與預覽

1. 安裝開發依賴（僅 `typescript`）：
   ```bash
   cd code-lookup-web
   npm install
   ```
2. （選配）重新自 `refs/` ODS 萃取資料並執行 15 項驗證閘門：
   ```bash
   npm run extract
   npm run verify
   ```
3. 編譯 TypeScript 並產出 `dist/`：
   ```bash
   npm run build
   ```
4. 本機預覽（`http://localhost:4173`）：
   ```bash
   npm run preview
   ```

## Cloudflare Pages 獨立發布設定

- **GitHub Repository**：`whaochen/code-lookup-web`
- **Production branch**：`main`
- **Build command**：`npm run build`
- **Build output directory**：`dist`
- **Root directory**：留空（獨立 repo 根目錄即為本專案）
- 靜態站點無後端、無資料庫、無使用者資料留存。

## 晧脈元素庫整合與外部連動

- **元素識別**：第 17 號 **`Cl`（氯，Chlorine）**，屬鹵素族「檢測驗證與合規」（主題色 `#ffd740`），已透過 `<script src="https://hao-element-matrix.pages.dev/badge.js" defer></script>` 與 `<hao-element-badge symbol="Cl" theme="auto" compact="false">` 接入回航徽章與自動 Favicon。
- **獨立 GWP 工具箱連動**：已於 `index.html` 的 `<body data-gwp-toolbox-url="https://gwp-toolbox.pages.dev/">` 啟用跳轉至 `F` 氟工具箱。

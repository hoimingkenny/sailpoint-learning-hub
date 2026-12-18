# Identity Request 頁面以 Plugin 形式重製計畫（草案）

## 簡介（5 分鐘版）

**這份文件講什麼**：早期「自訂端點全面取代原廠端點」的完整重製計畫。
**結論**：後端路線已不採用；目標、痛點對照、路由與返回策略、風險登記簿仍可參考。
**你需要知道**：不要依 §3.1 與 §6.1 的端點分工實作。
**狀態**：歷史紀錄，已被取代。

> ⚠️ **狀態：部分已被取代（2026-12-18）**
> 本文件的**後端路線（L2：自訂端點全面取代原廠端點）已不採用**。現行決策為**混合方案**：資料與授權一律走原廠 `/ui/rest/*`，plugin 只加 1 支委派原廠 resource 的聚合端點（`identity-request-plugin-api-spec.md` §2.3）。仍可參考的部分：§1 目標與非目標、§2 痛點對照、§4 路由與返回策略、§8 風險登記簿、§9 待驗證清單。**不要**依 §3.1、§6.1 的端點分工實作。

> 狀態：**草案**。技術路線已由混合方案取代（見上方標註），本文件把「要做成什麼樣」與「怎麼驗收」寫清楚，不含程式碼。
> 依據：`analysis/` 下 8 份分析文件（已 commit `96baafe`），全部結論來自 `identityiq.war` 的檔案實證。

---

## 0. 一頁摘要

| 項目 | 內容 |
| --- | --- |
| 目標頁面 | `/identityiq/identityRequest/identityRequest.jsf`（列表 `#/requests` + 詳情 `#/request/{id}`） |
| 交付形式 | IdentityIQ plugin（zip），含 fullPage 頁面 + 自訂 REST 端點 + React SPA |
| 後端 | ~~**L2**：自訂 JAR 呼叫原廠 `sailpoint.service.identityrequest.*` service 層~~ → **已改為混合方案**：原廠端點為主 + 1 支委派原廠 resource 的聚合端點（API 規格 §2.3） |
| 前端 | React SPA（自帶 build pipeline），沿用 IIQ 的樣式與設定（UIConfig 欄位、messageCatalog i18n） |
| 不動的部分 | 審批、供應、稽核、通知、工作項目 → 全在伺服器端 LCM request engine |
| 里程碑 | 4 個 spike（見 `7），預估 5–7 週（含 QA 與升級演練） |

---

## 1. 目標與非目標

### 1.1 目標

1. **資訊密度**：詳情頁把「這張 request 到底發生了什麼」講清楚 —— 誰要、為什麼、審批走到哪、供應引擎做了什麼、哪裡失敗。
2. **描述可見**：item 的 entitlement / role 描述直接顯示（現在要點連結才看得到），這是最初的使用者抱怨。
3. **可自訂欄位**：使用者可自行勾選／排序欄位（現在 AngularJS 版沒有欄位選擇器）。
4. **保持等價**：功能與原頁等價（下拉視窗、取消、附件、留言、催審信、導航歷史全部保留）。
5. **不依賴原頁**：新頁不依賴 IIQ 的 AngularJS 元件與模板，可獨立升級。

### 1.2 非目標

- 不重做「送出存取請求」流程（Request Access 主流程）—— 那是另一頁、另一個決策。
- 不改審批決策、供應邏輯、稽核行為。
- 不取代工作項目頁（`manage/workItems`）—— 只從這裡導過去。
- 不做手機版專屬設計（但要能響應式可用）。
- 不在第一階段支援多語言自訂（沿用原廠 message key；介面文案先中／英）。

---

## 2. 痛點對照

| 現況（已驗證） | 重製後 |
| --- | --- |
| item 描述只在點開 dialog 才看得到 | 描述直接顯示在列表／詳情，且可截斷展開 |
| 欄位選擇器關閉（`columnsBtnEnabled` 預設 false 且 identity request 未傳入） | 開啟，使用者可自訂欄位與排序 |
| 欄位設定寫死在 `init-lcm.xml` 的 UIConfig，React 版讀同一份 | 保留：管理員改設定 → 新 UI 跟著變 |
| 審批互動只是摘要（description + owner + status） | 保留欄位，並加入審批人清單、留言、催審信入口的統一呈現 |
| 供應項目表（changeItems）資訊密度高但無分組 | 保留全部欄位 + 依供應引擎分組 |
| 返回按鈕依賴 `document.referrer`，深連結易失效 | 明確的返回策略（見 `4.2） |

---

## 3. 技術決策

### 3.1 整體架構

```
使用者 ──► /identityiq/plugins/pluginPage.jsf?pn=<plugin>&pid=<id>#/requests
              │
              ├─ IIQ shell（ngAppPage）：選單、header、quicklink、session、XSRF
              ├─ ui/page.xhtml → <div id="ir-root"> + bundle.js
              │
              └─ React SPA
                    │
                    ├─ GET {ctx}/ui/rest/configuration/uiconfig/entries?key=...  （欄位設定）
                    ├─ GET {ctx}/ui/rest/messageCatalog                                  （i18n）
                    └─ GET/POST {ctx}/plugin/rest/identityRequests*                  （自訂端點，L2）
```

**關鍵：自訂端點掛在 `/plugin/rest/*`（plugin REST application），資料端點在 `/ui/rest/*`（產品）。** 前端不直接打產品端點（避免 description 缺失與 N+1），只打 plugin 端點；欄位設定與 i18n 則直接讀產品的。

> ⚠️ **此段已不採用。** 混合方案下前端**直接打原廠端點**（列表、附件、留言、角色 / MA 詳情、表單、取消、提醒全部走 `/ui/rest/*`），plugin 只留 1 支詳情聚合端點，且內部委派原廠 resource。見 `identity-request-plugin-api-spec.md` §2.2。

### 3.2 Plugin 組成

```
plugin.zip
├── manifest.xml          fullPage / snippets / resourceClassNames / min-maxSystemVersion
├── build.xml + build.properties    Ant：javac → .jar → .zip
├── ui/page.xhtml         fullPage 宿主（React mount point）
├── lib/ir-plugin.jar     L2 的 REST resource（自訂端點）
├── app/bundle.js         React build 產物
├── app/style.css         樣式覆寫
└── README.md             部署與版本說明
```

### 3.3 後端：L2 的職責邊界

**做**：組裝資料、enrich 欄位、權限過濾、統一錯誤格式。
**不做**：業務規則、UI 邏輯、不回傳 HTML、不做寬度／排序等前端邏輯。

enrich 的欄位（第一階段）：

| 欄位 | 來源 | 備註 |
| --- | --- | --- |
| item `description` | `ManagedAttribute.description` / `Role.description` | 解決核心痛點；一次請求回傳 |
| item `owner` | ManagedAttribute / Role 的 owner | 決策者比對 |
| item `riskScore` / `classificationNames` | ManagedAttribute | 原廠 DTO 已有 classificationNames |

### 3.4 前端：React 的取捨（已接受）

放棄 IIQ 的 `sp-card-list` / `sp-data-table` / `sp-modal` / `sp-more-less-toggle` / `spTranslate` / `spDate` / `sp-column-data` / `sp-classification-icon`，自己實作（見 `5.5）。
保留：IIQ 的 CSS class 語彙、UIConfig 欄位設定、`messageCatalog` i18n、`SailPoint.*` 執行環境變數。

---

## 4. 架構設計

### 4.1 頁面託管與導向

| 面向 | 設計 |
| --- | --- |
| 進入點 | 舊頁 `identityRequest.jsf` 由 snippet 導向 plugin 頁，**保留 hash**（`#/requests` / `#/request/{id}`） |
| 導向來源 | 必須覆蓋 3 個：certification 頁的 `AccessRequestStatusGrid.js`、work item 模組完成後的導回、使用者手輸網址 |
| 逃生門 | 新頁固定提供「檢視原版頁面」連結（開新分頁），避免新頁有問題時無路可退 |
| 開關 | plugin 設定提供「新舊頁切換」boolean，IT 可隨時回退 |
| 右鍵權限 | `rightRequired` 與原廠對齊（現況 `rights="*"`），避免權限收緊造成回歸 |

### 4.2 路由設計

| 舊 hash | 新 route | 說明 |
| --- | --- | --- |
| `#/requests` | `/requests` | 列表（分頁、搜尋、排序、篩選） |
| `#/request/0000008951` | `/requests/:requestId` | 詳情（8 位數 requestId，保留前導零） |
| （原頁的 back） | 返回策略見下 | |

**返回策略**（原頁依 `document.referrer` 決定回首頁或詳情，容易失效）：
1. 從列表進詳情 → 返回列表（用內部 history state）。
2. 直接貼深連結進詳情 → 返回按鈕顯示「回首頁」，導向 IIQ 首頁。
3. 從 work item 頁過來 → 返回 work item 頁（讀 `document.referrer` 的 `workItems` 特徵）。
→ 明確三種情境，不再依賴模糊的 referrer 判斷。

### 4.3 狀態管理

- **伺服器狀態**：React Query 式的 query layer（列表、詳情、各子表、篩選器、欄位設定、訊息字典），自帶 cache 與失效策略。
- **使用者狀態**：欄位偏好（勾選／排序）、分頁大小、預設排序 → 存 `uiSessionStorageService` 對應的 session storage 或使用者偏好端點（沿用原廠 per-user 偏好機制）。
- **純 UI 狀態**：dialog 開關、展開／收合、載入骨架。

### 4.4 錯誤處理

| 情況 | 處理 |
| --- | --- |
| 401 / session 過期 | 導回 IIQ 登入頁（沿用 IIQ session timeout 流程） |
| 403（權限不足） | 顯示權限不足訊息 + 隱藏對應動作按鈕 |
| 404（request 不存在） | 顯示「找不到這張 request」+ 返回列表 |
| 5xx / 網路 | 顯示可重試的錯誤狀態（不要白屏） |
| 部分子表失敗 | **單獨降級**：某一張表掛掉不影響其他區塊顯示（這是原頁沒做的改進） |
| 逾時 | 列表與子表各自有逾時上限，超時顯示「載入逾時，重試」 |

---

## 5. UI 設計

### 5.1 設計原則

1. **視覺沿用，不重造**：使用 IIQ 既有 class（`panel`、`panel-heading`、`bg-light lter`、`data-table`、`sp-page-header`、`btn btn-white btn-sm` 等），讓新頁看起來像 IIQ 的一部分。CSS 以「覆寫／補上」為主，不重寫整套。
2. **資訊優先**：一張 request 的關鍵事實（誰、為什麼、狀態、下一步）要在第一屏看見。
3. **漸進揭露**：描述、留言、附件明細在需要時展開，不佔據預設版面。
4. **可自訂**：欄位由 UIConfig 決定、且使用者可再勾選。
5. **可稽核**：任何「誰在何時做了什麼」都要有時間戳與來源標示。

### 5.2 資訊架構

```
列表頁 /requests
├─ 頁首：標題 + 筆數 badge + 篩選列 + 搜尋 + 排序 + 欄位選擇
├─ 主體：卡片列表（原頁為卡片）—— 或提供「表格／卡片」切換
└─ 底部：分頁

詳情頁 /requests/:requestId
├─ 頁首：返回 + 類型 + 對象 + requestId + 外部工單號 + 優先序 + 狀態列 + 動作列
├─ 基本資料（2 欄）
├─ Request items（主表，含描述）
├─ Filtered items（次表）
├─ Interactions（審批互動）
├─ Provisioning items（供應引擎，依引擎分組）
├─ Messages（訊息／錯誤）
└─ 政策違規（若有，顯示醒目提示 + dialog）
```

### 5.3 列表頁版面

```
┌────────────────────────────────────────────────────────────────────┐
│ Identity Requests                                   [ 128 ]  ⟳      │
│ [🔍 搜尋 request]  [Status ▾][Type ▾][Priority ▾]   [⊞ 欄位] [▦/▤] │
├────────────────────────────────────────────────────────────────────┤
│ ▸ 高優先序旗標                                                   │
│ ┌────────────────────────────────────────────────────────────────┐ │
│ │ Access Request: Alice Chen                                     │ │
│ │ Requested by Bob Lee, 2026-12-14 | Request ID: 00008951        │ │
│ │ | Priority: High | Completed: 2026-12-15                       │ │
│ │ ┌────────────────────────────────────────────────────────────┐ │ │
│ │ │ ✓ Success   已完成                                           │ │ │
│ │ │ ├─ Add  HR-Benefits ▸ Health Insurance                      │ │ │
│ │ │ │      描述：…（3 行截斷，點擊展開）                       │ │ │
│ │ │ │      Status: Waiting for approval (Bob Lee, 2 days)       │ │ │
│ │ │ ├─ Remove VPN-Access ▸ GlobalProtect                        │ │ │
│ │ │ │      Status: Provisioning failed (RETRY)                  │ │ │
│ │ │ └────────────────────────────────────────────────────────────┘ │ │
│ │ [Cancel request]                            [Details ▸]        │ │
│ └────────────────────────────────────────────────────────────────┘ │
│ … 更多卡片 …                                                        │
├────────────────────────────────────────────────────────────────────┤
│ ◀ 1 2 3 ▶          10 / page ▾                                     │
└────────────────────────────────────────────────────────────────────┘
```

### 5.4 詳情頁版面

```
┌────────────────────────────────────────────────────────────────────┐
│ ‹ Back   Access Request: Alice Chen                                │
│          Request ID 00008951 | External Ticket CHG-4471 | High     │
│ [✓ Success]                          [Cancel] [Refresh] [⋯]        │
├───────────────────────────────┬────────────────────────────────────┤
│ Request ID      00008951      │ Current step       Provisioning    │
│ Type            Access        │ Request date       2026-12-14     │
│ Requester       Bob Lee       │ Completion date    2026-12-15     │
│ Requestee       Alice Chen    │ Verification date  —              │
│ Status          Completed     │ Execution status   Completed      │
│ Priority        High          │ External ticket    CHG-4471        │
├────────────────────────────────────────────────────────────────────┤
│ Request items                          [⊞ 欄位]  ⓘ 12 items      │
│ ┌────────────────────────────────────────────────────────────────┐ │
│ │ Operation │ Item │ Value │ Description │ App │ Account │Status│ │
│ │ Add       │ HR-B..│…     │ 說明文字…    │ ADP  │ —       │Wait │ │
│ └────────────────────────────────────────────────────────────────┘ │
├────────────────────────────────────────────────────────────────────┤
│ Filtered items (2)                                                 │
│  （被編譯政策濾掉的項目，顯示原因）                                  │
├────────────────────────────────────────────────────────────────────┤
│ Interactions                                                      │
│  Owner        Description              Open     Complete  Status  │
│  Bob Lee      Manager approval         12-14    12-15    Done    │
│                                        💬 2 comments   [Open ▸]   │
├────────────────────────────────────────────────────────────────────┤
│ Provisioning items                            ⓘ grouped by engine  │
│  ADP          Set  HR-Benefits  …      Finished                    │
│  GlobalProt   Remove VPN-Access …      Failed (retry 2)             │
├────────────────────────────────────────────────────────────────────┤
│ Messages                                                          │
│  Warning  Provisioning failed for VPN-Access (retry in 15m)        │
├────────────────────────────────────────────────────────────────────┤
│ ⚠ Policy violations (1)  [View details]                            │
└────────────────────────────────────────────────────────────────────┘
```

### 5.5 React 元件清單

| 元件 | 對應原廠 | 複雜度 | 備註 |
| --- | --- | --- | --- |
| `IrAppShell` | — | 低 | 讀 `SailPoint.*`、錯誤邊界、路由 |
| `IrToolbar` | `sp-card-list` header | 低 | 搜尋／篩選／排序／欄位選擇／檢視切換 |
| `IrCardList` | `sp-card-list` | 中 | 分頁、排序、篩選、空狀態、載入骨架 |
| `IrCard` | `sp-identity-request-card` | 中 | 標題列、可設定欄位、狀態列、item 摘要 |
| `IrStatusBar` | `sp-identity-request-status-bar` | 低 | 成功／部分成功／失敗／取消／執行中 |
| `IrItemRow` | `sp-identity-request-item` | 中 | operation 描述 + 狀態 + 審批人 |
| `IrDescription` | `sp-more-less-toggle` | 低 | 截斷 + 展開（沿用 200/400 字規則） |
| `IrDataTable` | `sp-data-table` | 中高 | 排序、分頁、欄位偏好、匯出 CSV |
| `IrColumnChooser` | Angular 18 的 column-chooser | 中 | 勾選 + 排序 + 儲存 per-user |
| `IrModal` | `sp-modal` | 中 | 通用對話框（取消／留言／明細／違規） |
| `IrFilterPanel` | `sp-filter-panel` | 中 | 多條件篩選 |
| `IrAttachmentList` | `sp-identity-request-item-attachments` | 中 | 上傳／下載／權限 |
| `IrCommentThread` | `approval/comment/*` | 中 | 留言列表 + 發送 + 必填規則 |
| `IrClassificationChip` | `sp-classification-icon` | 低 | 分類色點 + 名稱 |
| `IrErrorState` / `IrEmptyState` / `IrSkeleton` | — | 低 | 空／錯／載入 |

### 5.6 互動規格

| 互動 | 行為 | 對應 API |
| --- | --- | --- |
| 搜尋 | 輸入後 300ms debounce，query 參數 | 列表端點 `query` |
| 排序 | 欄位表頭點擊切換；卡片頁提供排序選單 | 列表端點 `sort` |
| 篩選 | Status / Type / Priority / 日期區間；顯示已套用數 | 列表端點 + `/filters` |
| 欄位選擇 | 勾選欄位 + 拖曳排序；存 per-user | `uiconfig/entries` + 偏好儲存 |
| 分頁 | 預設 10／25／50；切換頁大小記住 | 列表端點 `start`/`limit` |
| 檢視詳細資料 | 導到詳情 route | — |
| 取消 request | 開 dialog（必填原因）→ 提交 → 列表 refresh | `POST /{id}/cancel` |
| 描述展開 | 點擊展開／收合 | — |
| 催審信 | 開 dialog（範本預填）→ 寄出 | `/email/{workItemId}/reminder` |
| 留言 | 開 dialog（依 `commentsRequiredOnApprovalDecision` 決定是否必填） | `/approvals/.../comments` |
| 附件 | 開 overlay，上傳／下載 | `/attachment`、`/export/attachment/*` |
| 明細 dialog | 點 item value 開 entitlement／role 明細 | `managedAttributeDetails`、`/roleDetails` |
| 跳工作項目 | 有權限才顯示 | `hasWorkItemAccess` |

### 5.7 欄位設定如何驅動 UI

1. 前端讀 `GET /ui/rest/configuration/uiconfig/entries?key=<key>`。
2. 8 個 key 對應：卡片欄位、items（一般／密碼／身分三種）、filtered items、interactions、provisioning items、messages、policy violations。
3. 每個欄位定義含：`property` / `dataIndex` / `headerKey` / `renderer` / `sortable` / `hidden` / `width` / `percentWidth`。
4. **`renderer` 的處理**：原廠是 AngularJS renderer 名稱，React 版無法執行 → 需建立**對應表**，把已知 renderer 映射到 React 元件（明細連結、more-less、分類圖示、狀態 badge…）。未知 renderer → 退化成純文字 + tooltip，並記 log。
5. **items 表用哪個 key 由請求類型決定**（密碼類／建立身分／一般）→ 前端依 `request.type` 選擇。
6. 使用者的欄位偏好覆蓋 UIConfig 的 `hidden` 預設，但**不覆蓋管理員設定的欄位集合**（避免使用者看到管理員刻意隱藏的欄位）。

### 5.8 響應式

- 桌面：卡片列表 + 完整表格；詳情頁兩欄（基本資料左／右）。
- 平板：單欄，表格可水平捲動，卡片改為緊湊版。
- 手機：卡片列表 + 詳情頁單欄；表格改為「每列一張小卡」（key-value 堆疊）。

### 5.9 無障礙

- 沿用原廠慣例：`sr-only` 標題、`aria-label`、`role`、`aria-live` 通知區、`translate-cloak`。
- 表格：`scope="col"`、`th` 可排序時有 `aria-sort`。
- 狀態不只用顏色：加文字或圖示。
- 鍵盤：dialog 焦點陷阱、Esc 關閉、Tab 順序合理；展開／收合有 `aria-expanded`。
- 對比：沿用 IIQ 主題變數。

### 5.10 國際化

- 介面文案沿用原廠 message key（`ui_identity_requests_*` 等）→ 讀 `/messageCatalog`。
- 新增的文案（例如「Policy violations (1)」）→ 在 plugin 內自帶 i18n 資源，與原廠字典合併。
- 日期／數字格式沿用 `SailPoint.DateFormat` / `DateTimeFormat` / `DateTimeZoneFormat` 與 `CURR_USER_LOCALE`。

### 5.11 樣式來源

| 選項 | 說明 | 建議 |
| --- | --- | --- |
| A. 引用 IIQ 的 CSS | 直接 link `/identityiq/ui/css/theme.css`、`application.css`、`ui-custom.css`、`/css/brand/style.css` | **採用**：視覺一致性最佳、維護成本最低 |
| B. 自帶 design system | 自己寫一套 token + 元件 | 不採用（成本高、脫節） |
| C. 混合 | A + 少量 plugin 覆寫 | **採用**：A 為底，覆寫只針對新頁需要的地方 |

---

## 6. API 設計

### 6.1 Plugin 自訂端點（歷史，已由混合方案取代）

> 現行只保留 1 支：`GET /plugin/rest/identity-requests/{requestId}`（聚合詳情 5 支，委派原廠 resource）。下表其餘端點一律改打原廠 `/ui/rest/*`。

| 方法 | 路徑 | 用途 | 對應原廠端點 |
| --- | --- | --- | --- |
| GET | `/plugin/rest/identityRequests` | 列表 | `/ui/rest/identityRequests` |
| GET | `/plugin/rest/identityRequests/{id}` | 詳情 | `/ui/rest/identityRequests/{id}` |
| GET | `/plugin/rest/identityRequests/{id}/items` | 項目 | `/ui/rest/identityRequests/{id}/items` |
| GET | `/plugin/rest/identityRequests/{id}/changeItems` | 供應項目 | `/ui/rest/identityRequests/{id}/changeItems` |
| GET | `/plugin/rest/identityRequests/{id}/interactions` | 審批互動 | `/ui/rest/identityRequests/{id}/interactions` |
| GET | `/plugin/rest/identityRequests/{id}/messages` | 訊息 | `/ui/rest/identityRequests/{id}/messages` |
| POST | `/plugin/rest/identityRequests/{id}/cancel` | 取消 | `/ui/rest/identityRequests/{id}/cancel` |
| GET | `/plugin/rest/identityRequests/{id}/items/{itemId}/details` | **enrich 版的 item 明細** | 原廠無（新增） |

> 附件、留言、催審信**不另做端點**，前端直接用產品的 `/ui/rest/attachment*`、`/ui/rest/approvals/*`，避免重寫上傳與留言流程。

### 6.2 參數

列表與各子表沿用原廠參數集：`start`、`limit`、`sort`、`query`、`groupBy`、`colKey`、以及篩選參數（`compilationStatus` 等）。**前端只學一套參數，兩邊一致。**

### 6.3 回應形狀

- 列表／子表：**`{ count, objects[] }`**（與原廠 `ListResult` 一致，**沒有 `total` 欄位**）。
- 單筆：request DTO 加上 enrich 欄位。
- item DTO：原廠 29 個欄位 **+ `description` + `owner`**。
- 欄位名沿用原廠命名（camelCase），前端不需要對照表。

### 6.4 enrich 規則

| 情況 | 行為 |
| --- | --- |
| item 是 role | 取 Role 的 description 與 owner |
| item 是有 ManagedAttribute 的 entitlement | 取 ManagedAttribute 的 description 與 owner |
| 其他 | `description` 為空字串（前端顯示空白，不顯示 null） |
| 單筆 rich item | 一次請求內批次取得，不做 N+1 |
| 大量 items | 超過門檻時只 enrich 前 N 筆（建議 50），其餘前端按需點擊時再取 |

### 6.5 設定與 i18n（直接用產品端點）

| 用途 | 端點 |
| --- | --- |
| 欄位設定 | `GET /ui/rest/configuration/uiconfig/entries?key=<key>` |
| i18n 字典 | `GET /ui/rest/messageCatalog` |
| 附件設定 | `GET /ui/rest/configuration/uiconfig/accessRequest/attachment` |
| 留言設定 | `GET /ui/rest/configuration/uiconfig/accessRequest/comment` |

### 6.6 權限與授權

| 動作 | 權限來源 |
| --- | --- |
| 頁面本身 | 原廠 `rights="*"` → 新頁沿用，或改用明確 SPRight |
| 取消 request | 原廠取消權限 |
| 查看附件 | `canViewAttachments`（item 層級） |
| 跳工作項目 | `hasWorkItemAccess`（summary 層級） |
| 催審信 | 原廠審批權限 |
| plugin 端點 | `@RequiredRight` / `@SystemAdmin` / `@AllowAll` 宣告 |

### 6.7 HTTP 狀態與錯誤格式

| 狀態 | 用途 |
| --- | --- |
| 200 / 201 / 204 | 成功 |
| 400 | 參數錯誤（缺 `requestId`、非法篩選） |
| 401 | session 過期 |
| 403 | 權限不足 |
| 404 | request / item 不存在 |
| 409 | 衝突（例如已被取消） |
| 500 / 503 | 伺服端錯誤 / 暫時不可用 |

錯誤回應統一格式：`{ code, message, detail }`，message 可直接顯示給使用者（已 i18n）。

---

## 7. 里程碑與工作分解

| Spike | 目標 | 範圍 | 驗收條件 | 工期 |
| --- | --- | --- | --- | --- |
| **1. Plugin 骨架** | manifest 與頁面託管打通 | manifest、`ui/page.xhtml`、最小 Ant build、hello 頁 | plugin 可安裝、頁面可開、**manifest 元素名與 plugin 頁網址釘死** | 1–2 天 |
| **2. L2 後端** | 自訂端點可用 | 1 支 REST resource、列表 + 詳情、權限、錯誤格式 | 端點回傳與原廠**同形同值**（同一筆 request 逐一比對） | 3–5 天 |
| **3. React 列表** | 列表頁可用 | App shell、工具列、卡片列表、欄位設定驅動、欄位選擇器、per-user 偏好 | 篩選／排序／分頁／搜尋與原廠行為一致；改 UIConfig 後重新整理即生效 | 5–8 天 |
| **4. 詳情頁 + enrich + 導向** | 全功能 | 詳情頁 6 區塊、5 種 dialog、附件、留言、催審信、取消、返回策略、snippet 導向 | 功能與原頁等價 + 描述欄出現 + 深連結可運作 | 8–12 天 |
| **5. 品質與上線** | 可上線 | 無障礙、響應式、i18n、效能、錯誤狀態、文件、回退演練 | 內部 UAT 通過、回退演練完成、部署文件 | 4–6 天 |

**合計約 5–7 週**（1 名前端 + 0.5 名後端並行）。若只有 1 人，約 8–10 週。

### 7.1 工作分配

| 角色 | Spike 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| 後端（Java） | ○ manifest／build | ● 端點 | ○ 支援 | ○ 支援 | ○ |
| 前端（React） | ○ | ○ | ● | ● | ● |
| QA | | | ○ | ○ | ● |

### 7.2 上線策略

1. **內部試用**：plugin settings 的「新舊頁切換」只對管理員開啟。
2. **分組開放**：依 population／身分逐步開放，每組觀察 1 週。
3. **全量**：預設導向新頁；保留「檢視原版」逃生門至少 2 個版本。
4. **回退**：關閉切換即回到原頁（不需重新部署）。

---

## 8. 風險登記簿

| # | 風險 | 影響 | 緩解 |
| --- | --- | --- | --- |
| R1 | `sailpoint.service.identityrequest.*` 是內部服務層，9.x 升級可能改簽章 | L2 編譯/執行失敗 | manifest 設 `minSystemVersion`/`maxSystemVersion`；升級時先在測試實例驗證 |
| R2 | manifest 元素名不確定（jar 無 DTD） | Spike 1 卡住 | Spike 1 就是為了打掉它；用最小 manifest 試裝 |
| R3 | plugin classloader 隔離 → 取不到某些產品類 | L2 寫不出來 | Spike 2 先驗；不可用就退回 L1（原廠端點 + 描述另覓） |
| R4 | 權限／scoping 行為與原頁不一致 | 越權或看不到資料 | 端點沿用原廠 service 的 UserContext；以「同筆 request 兩邊比對」驗收 |
| R5 | React 缺 IIQ 元件 → 視覺脫節或 a11y 不足 | 使用者抱怨 | 引用 IIQ CSS；a11y 列入 Spike 5 驗收 |
| R6 | N+1 enrich 造成詳情頁慢 | 效能差 | 批次 enrich + 門檻上限；效能指標納入驗收 |
| R7 | 深連結（`#/request/{id}`）導向遺失 | 舊連結全壞 | 導向保留 hash；列 3 個導向來源的回歸測試 |
| R8 | 審批／供應語意理解錯誤（例：filtered / expansion） | 顯示錯誤 | 語意一律取原廠 DTO，不由前端推導 |
| R9 | 描述資料不存在（未啟用 GenAI Descriptions） | 描述欄空白 | 資料面是前置條件，需另案推動 |
| R10 | 升級後 plugin 無法安裝／載入 | 新頁失效 | 版本區間 + 逃生門 + 回退開關 |

---

## 9. 待驗證清單

| # | 項目 | 在哪個 spike 解決 |
| --- | --- | --- |
| V1 | `<snippets>` 內部元素名、`fullPage`/`resourceClassNames` 巢狀層級 | Spike 1 |
| V2 | plugin 頁實際網址與 `pn`/`pid` 參數格式 | Spike 1 |
| V3 | `UserContext` / `BaseListServiceContext` / `ListServiceColumnSelector` 的建立方式 | Spike 2 |
| V4 | `/plugin/rest/*` 的授權行為（session + OAuth filter） | Spike 2 |
| V5 | `uiconfig/entries` 與 `messageCatalog` 的實際回應格式 | Spike 3 |
| V6 | hash 導向是否完整保留（舊頁是 `#` 開頭不是 `#!`） | Spike 4 |
| V7 | `renderer` 名稱 → React 元件的完整對應清單 | Spike 3 |

---

## 10. 交付物清單

| 類別 | 項目 |
| --- | --- |
| Plugin | `ir-plugin.zip`（manifest、page.xhtml、jar、bundle、style） |
| 原始碼 | plugin-java/（Ant）、plugin-ui/（Vite/webpack + React）、共用的 API 型別定義 |
| 文件 | 部署手冊、版本相容矩陣、欄位 renderer 對應表、回退操作手冊 |
| 測試 | 端點契約測試（與原廠端點逐欄比對）、前端元件測試、跨瀏覽器與 a11y 檢查 |
| 營運 | 監控（plugin 端點錯誤率）、使用者反饋管道 |

---

## 附錄：與本計畫相關的分析文件

| 文件 | 用途 |
| --- | --- |
| `analysis/identity-request-feature-inventory.md` | 35 個功能點盤點、完整端點清單、重做成本 |
| `analysis/react-plugin-implementation-spec.md` | React plugin 實作規格、L2 決策、4 個 spike 細節 |
| `analysis/plugin-callable-api-reference.md` | 可呼叫的原廠 API 清單（byte 級驗證） |


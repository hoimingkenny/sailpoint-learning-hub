# Identity Request 頁面功能盤點（重做可行性基準表）

## 簡介（5 分鐘版）

**這份文件講什麼**：原廠頁面功能盤點與重做可行性。
**結論**：功能幾乎可以 100% 重做，因為這一頁幾乎沒有業務邏輯；真正的工作量在 21 個元件的呈現與互動。
**你需要知道**：§4「重用 IIQ 元件」的結論已不採用，改為完全自創 design system。
**狀態**：部分取代；功能與端點盤點仍有效。

> ⚠️ **狀態：部分已被取代（2026-12-18）**
> **§4「重用 IIQ 元件」的結論已不採用** —— 現行決策為完全自創 design system（只保留 IIQ 四個品牌色），React 元件全部自寫。端點清單（§1）與功能盤點（§2、§3）仍有效，可直接當作功能對照基準。

用途：回答「如果重新開發一個 identity request 頁面，能不能做到跟原本相同功能」。

驗證基礎：`~/Downloads/identityiq-9/identityiq.war`（2026-10 build）。以下每一列都對應到實際檔案／端點。

---

## 0. 一句話結論

**功能上幾乎可以做到 100% 相同，因為這一頁幾乎沒有業務邏輯——它是既有 REST 的視圖層。**

- 審批、供應、稽核、通知、工作項目**全在伺服器端**（LCM request engine），重做 UI 完全碰不到 → 這是最安全的地方。
- 真正的工作量是**重做 21 個 component 的呈現與互動**，而不是後端流程。
- 因此務必比較的是「重做整頁」vs「用 D′/E′ 保留原廠元件、只換呈現」：後者成本約是前者的 5–10%。

---

## 1. 依賴的 REST 端點（完整清單）

| 端點 | 方法 | 用途 | 誰在用 |
| --- | --- | --- | --- |
| `/ui/rest/identityRequests` | GET | 列表（start/limit/sort/query/filter） | 列表頁 |
| `/ui/rest/identityRequests/filters` | GET | 篩選器定義 | 列表頁 |
| `/ui/rest/identityRequests/{id}` | GET | 單筆（含 policyViolations） | 詳情頁 |
| `/ui/rest/identityRequests/{id}/cancel` | POST | 取消請求（body: comments） | 列表卡片 footer、詳情頁 |
| `/ui/rest/identityRequests/{id}/items` | GET | 項目（compilationStatus 區分 unfiltered / filtered） | 詳情頁 2 張表 |
| `/ui/rest/identityRequests/{id}/changeItems` | GET | 供應項目（支援 groupBy） | 詳情頁 |
| `/ui/rest/identityRequests/{id}/messages` | GET | 訊息 | 詳情頁 |
| `/ui/rest/identityRequests/{id}/interactions` | GET | 審批互動 | 詳情頁 |
| `/ui/rest/identityRequests/{id}/items/{itemId}/managedAttributeDetails` | GET | entitlement 明細（含 **description**） | item 值連結 |
| `/ui/rest/identityRequests/{id}/items/{itemId}/roleDetails` | GET | role 明細 | item 值連結 |
| `/ui/rest/identityRequests/{id}/items/{itemId}/roleDetails/{roleId}/hierarchy` | GET | role 階層 | role 明細 dialog |
| `/ui/rest/identityRequests/{id}/email/{workItemId}/reminder` | GET | 催審信範本 | 審批互動 |
| `/ui/rest/identityRequests/{id}/email/{workItemId}/reminder/send` | POST | 寄出催審信 | 審批互動 |
| `/ui/rest/approvals/{id}/comments` | GET | 審批留言 | 留言 dialog |
| `/ui/rest/approvals/{id}/items/{itemId}/comments` | GET/POST | 項目審批留言 | 留言 dialog |
| `/ui/rest/attachment` | — | 附件（讀寫） | 附件 overlay |
| `/ui/rest/configuration/uiconfig/accessRequest/attachment` | GET | 附件設定 | 附件 overlay |
| `/ui/rest/export/attachment/*` | GET | 附件下載 | 附件 overlay |

**伺服器端完全不動**：審批決策、供應執行、稽核軌跡、email 通知、request 物件生命週期，全部走 IdentityIQ 的 LCM request engine。

---

## 2. 列表頁功能盤點（`#/requests`）

| # | 功能 | 原廠實作 | 重做難度 | 備註 |
| --- | --- | --- | --- | --- |
| L1 | 卡片列表 + 分頁 | `sp-card-list` + `CardListConfig`（itemsPerPage 10） | 易 | 重用元件即得 |
| L2 | 搜尋 | `searchEnabled: true`，placeholder `ui_identity_requests_search` | 易 | 走 query 參數 |
| L3 | 排序 | `sortEnabled: true`，預設 `createdDate desc` | 易 | |
| L4 | 篩選 | `GET /filters` + `filterValueService` | 易 | |
| L5 | 排序偏好記憶 | `uiSessionStorageService`（`accessRequestSortOrder`） | 易 | |
| L6 | 卡片標題（類型 + 對象 + 高優先序旗標） | `ui_identity_request_item_add_role_operation` 等 | 易 | |
| L7 | 卡片可設定欄位 | `uiIdentityRequestCardColumns`（6 個 ColumnConfig） | 易 | **純設定即可** |
| L8 | request id / 外部工單號 | 固定綁定 + 可設定欄位 | 易 | |
| L9 | 狀態列（成功／部分成功／失敗／已取消／執行中） | `sp-identity-request-status-bar` | 易 | |
| L10 | 卡片內項目清單 + 各項目狀態 badge | `sp-identity-request-item` → `sp-identity-request-item-status` | 中 | 需重現審批人清單與等待天數 |
| L11 | 審批人清單（more-less 展開） | `sp-more-less-list` + `sp-identity-request-item-approval-item` | 中 | |
| L12 | 審批互動摘要 | `sp-identity-request-interaction` | 中 | |
| L13 | 分類圖示 | `sp-classification-icon`（共用元件） | 易 | 重用元件 |
| L14 | 附件數量 + 附件 overlay | `sp-identity-request-item-attachments` → `AttachmentAPIService` | 中 | 需重現上傳/下載/權限 |
| L15 | 取消請求（含填寫原因 dialog） | `spModal` + `IdentityRequestCancelDialogCtrl` → `POST /{id}/cancel` | 中 | |
| L16 | 點 item 值 → entitlement / role 明細 dialog | `sp-identity-request-item-details-link` | 中 | 每個 item 一次請求（N+1） |
| L17 | 「檢視詳細資料」導頁 + 保留瀏覽歷史 | `navigationService.push()` + `go({state:'request.details'})` | 中 | |
| L18 | 分頁/篩選狀態同步網址 | ui-router | 中 | |

---

## 3. 詳情頁功能盤點（`#/request/{requestId}`）

| # | 功能 | 原廠實作 | 重做難度 | 備註 |
| --- | --- | --- | --- | --- |
| D1 | 頁首 + 返回按鈕 | `navigationService.back()`，fallback 依 `document.referrer` | **中偏高** | 漏做會讓使用者卡住 |
| D2 | 基本資料 panel（12 欄） | requestId / type / requester / requestee / completionStatus / priority / state / createdDate / endDate / verificationDate / executionStatus / externalTicketId | 易 | 純顯示 |
| D3 | Unfiltered items 表格 | `sp-data-table` + `getRequestItemsColumnConfigKey()` | 易 | 欄位純設定 |
| D4 | Filtered items 表格 | 同上（compilationStatus = Filtered） | 易 | |
| D5 | 欄位可設定（gear） | **目前關閉**（`columnsBtnEnabled` 預設 false 且未傳入） | 中 | 需自己接 per-user 偏好 |
| D6 | Interactions 表格 | description / owner / openDate / completeDate / status / comments | 中 | |
| D7 | 審批留言 dialog（含必填規則） | `ApprovalCommentService` → `/ui/rest/approvals/.../comments` | 中 | `commentsRequiredOnApprovalDecision` |
| D8 | 催審信（讀範本 / 寄出） | `GET/POST /{id}/email/{workItemId}/reminder[/send]` | 中 | |
| D9 | 跳到工作項目頁 | `goToWorkItemPage()` → work item 頁 | 中 | 需有權限才顯示按鈕 |
| D10 | Provisioning items 表格（12 欄 + groupBy） | `sp-data-table` + `uiIdentityRequestChangeItemsColumns` | 中 | 支援分組 |
| D11 | Messages 表格 | `uiIdentityRequestMessagesColumns` | 易 | |
| D12 | Policy violations dialog | `uiIdentityRequestPolicyViolationsColumns` + request payload | 易 | 資料在 payload 內 |
| D13 | 每 item 的 operation details（role / entitlement / 一般） | `sp-identity-request-item-operation-details` | 中 | 三種分支 |
| D14 | 每 item 的狀態 + 審批人 + 等待天數 | `sp-identity-request-item-status` | 中 | |
| D15 | 每 item 的分類圖示 | `sp-identity-request-item-classifications-icon` | 易 | |
| D16 | 每 item 的附件按鈕 | `sp-identity-request-item-attachments` | 中 | `canViewAttachments` 控制 |
| D17 | 取消請求 | `POST /{id}/cancel` | 中 | |

---

## 4. 三個分級結論

### 4.1 完全保得住（重用既有 REST + 重用 IIQ 元件）

L1–L9、L11–L13、L17–L18、D2–D4、D6、D11–D12、D15–D16、D17

原因：這些功能的資料都已經在既有 payload 裡，呈現層用 IIQ 既有的 `sp-card-list` / `sp-data-table` / `sp-modal` / `sp-more-less-*` / `spTranslate` 重組即可。

### 4.2 要多花功夫，但做得到

L10、L14–L16、D1、D5、D7–D10、D13–D14

原因：要重現權限分支、per-user 偏好、附件流程、留言必填規則、導航歷史語意。這些是**邊界行為**，也是最容易漏、漏了最容易被回報的 bug。

### 4.3 做不到／需要後端配合

| 功能 | 原因 |
| --- | --- |
| **item 描述（description）直接顯示在表格** | `IdentityRequestItem` DTO **沒有 description 欄位** → 需要 plugin 自訂 REST（Java，`jakarta.*`）一次回傳 enriched items，或逐筆呼叫既有 `managedAttributeDetails`（N+1） |
| **entitlement 的完整 metadata / role hierarchy 一次取得** | 現有 endpoint 是 per-item 的 → 大量 items 時效能差 |
| **審批 / 供應 / 稽核 / 通知的行為** | 不在 UI 層，在 LCM request engine → 重做 UI **不會動到**，這是安全區不是缺口 |
| **單一權限控管** | 頁面本身 `rights="*"`，但每個動作各自授權（cancel、view work item、view attachments、view provisioning transaction）→ 重做時要逐項照抄，漏一項就是越權 |

---

## 5. 重做整頁的真實成本（不含後端）

| 項目 | 估計 | 說明 |
| --- | --- | --- |
| 21 個 component 的 template + controller + 互動 | 2–4 週 | 含列表 + 詳情 + 5 個 dialog |
| 權限與 edge case 重現 | 3–5 天 | 最易漏、 bug 最多 |
| i18n | 1–2 天 | 沿用既有 message key 則幾乎免費；自帶翻譯則另計 |
| 無障礙 | 2–3 天 | 原廠的 `sr-label` / `aria-label` / keyboard / focus 管理很細 |
| 測試 | 3–5 天 | 需要一個可用的 IIQ 實例 + 多種請求類型（一般 / 密碼 / 建立身分） |
| **合計** | **3–5 週** | |

**對照組：G′（plugin fullPage 新頁面）= 3–5 週。D′/E′（保留原廠元件、只換呈現）= 3–10 天。**

---

## 6. 務必先做的盤點

重做前先用一張表逐項標記（原頁 21 個 component × 每個互動 = 約 35 個功能點，上面的 L1–L18 / D1–D17）：

| 標記 | 意義 |
| --- | --- |
| **保留** | 原樣沿用（多半能重用既有元件） |
| **重做** | 需求與原廠不同 → 自己寫 |
| **放棄** | 明確不做 → 要有替代說明（例如沒有描述欄就接受） |

**每個「重做」都會讓成本翻倍**，因為要連同權限、edge case、無障礙一起重現。建議先用 D′/E′ 驗證「哪些重做點真的有價值」，再決定要不要投入整頁重做。

---

## 7. 決定「重做 vs 換皮」的三個判準

1. **需求是否只在呈現層？** 如果只是想多幾欄、多描述 → D′/E′ 就夠，別重做。
2. **是否需要原廠沒有的資料？** 如果需要（例如 item 描述）→ 那是後端／plugin REST 的問題，重做前端也不會自動解決。
3. **是否要長期跟著 IIQ 升級？** 重做頁面升級時不會壞（也不會自動獲得新功能）；換皮方案則會壞。兩種都要付出代價。
---

## 8. 如果要寫全新的前端（React / Angular 18）：能重用什麼

### 8.1 Backend logic：**100% 可重用**

identity request 的所有行為都在 `/identityiq/ui/rest/*`（同源），plugin 頁面與它同源 → 無 CORS 問題。

| 需要什麼 | 怎麼拿 |
| --- | --- |
| 認證 | session cookie（plugin 頁面在 IIQ 內開啟就自動帶） |
| CSRF | `SailPoint.XSRF_TOKEN`（`ui/scriptData.xhtml` 寫入全域）或 `CSRF-TOKEN` cookie；每個請求帶 `X-XSRF-TOKEN` header |
| 權限旗標 | `SailPoint.configData.*`（`VIEW_PROVISIONING_TRANSACTION_ACCESS`、`ALLOW_REQUEST_FOR_OTHERS`…） |
| 日期格式 | `SailPoint.DateFormat` / `SailPoint.DateTimeFormat` / `SailPoint.DateTimeZoneFormat` |
| i18n | `GET /ui/rest/messageCatalog`（原廠 `$translate` 的 urlLoader 就是它） |
| **欄位設定** | **`GET /ui/rest/configuration/uiconfig/entries?key=<columnConfigKey>`**（例：`uiIdentityRequestItemsColumns`） |
| per-user 欄位偏好 | `configService.getTablePreferences(tableId)` |

**最關鍵的是最後兩行**：新前端用同一組 REST 讀 **同一份 UIConfig 欄位定義** → 管理員改 UIConfig，新 UI 跟著變，零改碼。這代表「欄位」這類需求**根本不需要重寫頁面**。

### 8.2 React 會失去的東西

identity request 頁現在用的元件全部是 **AngularJS 1.9.10** 的：

`sp-card-list`（分頁/搜尋/排序/篩選）、`sp-data-table`（欄位設定/排序/分頁）、`sp-modal`、`sp-more-less-toggle`（長文截斷）、`spTranslate` / `spDate`（i18n + 日期格式）、`sp-column-data`、`sp-classification-icon`、`sp-identity-request-item-*` 系列。

→ React 版要自己重寫這 8 類元件 + IIQ 的 CSS class（`.panel` / `.data-table` / `.sp-page-header` / `.bg-light`…）→ **視覺不會自動像 IIQ**。

### 8.3 但 9.0 已經有 Angular 18 stack

| 證據 | 內容 |
| --- | --- | --- |
| `SailPointClassicBundle.js` | **Angular 18.2.11**（`bootstrapApplication` / `provideRouter` / `provideClientHydration`） |
| `ui/jspm.config.js` | 已映射 `@angular/core`、`@angular/material`、`@angular/cdk`、`@ngrx/store`、`@ngrx/effects`、`rxjs` |
| `common/components/ngx-datatable/**` | Angular 18 的資料表，含 **`column-chooser.component.js`**（欄位選擇器）與 `table-preferences.service.js`（per-user 偏好） ⚠️ 校正（2026-12-17）：此路徑**在 WAR 內沒有對應檔案**，實體是以 `System.register(...)` 模組形式打包在 `ui/js/bundles/SailPointClassicBundle.js`（12.8 MB）內；模組名如 `applicationDefinition/application-definition.routing.module.js` 會 import `"../common/components/ngx-datatable/constants/ngx-datatable.constants"`。對應 CSS（`.ngx-datatable`、`sp-column-chooser`）則確實存在於 `ui/css/theme.css` 與 `ui/css/application.css` |
| Release notes | 「Application Definition Modernization」— 連接器 Add/Edit/View 已由 ExtJS 遷到 Angular 18 |

**注意**：AngularJS 的 `sp-data-table` **沒有** 欄位選擇器（`columnsBtnEnabled` 預設 false 且 identity request 未傳入）；但 **Angular 18 的 `ngx-datatable` 內建 `column-chooser`**。

→ **所以：同樣是寫新前端，用 Angular 18 可以直接拿到 IIQ 自己那套（含欄位選擇器、per-user 偏好、material 設計）的元件；用 React 全部要自己來。**

### 8.4 建議架構

```
plugin fullPage:  page.xhtml  (IIQ shell 內，保有 session / menu / 外觀)
                 + 自帶 SailPointBundleLibrary.js（同版本，文件要求）
                 + 你的 SPA bundle（Angular 18 優先）
                 + 自己的 REST（若要描述等 enriched 欄位）
snippet:         regexPattern 命中 identityRequest.jsf → 導向 plugin 頁
```

- **不要**把 React 塞進 `identityRequest.jsf` 裡跟原廠 AngularJS app 共存 → 兩套 router、兩個狀態機、而且 `.sp-ui-app` 必須唯一（`AppInitializer` 會直接 throw）。
- 導向時要自己處理 hash：`#/requests` → 新頁 route、`#/request/0000008951` → 新頁 route + requestId。

### 8.5 成本對照

| | 換皮（D′/E′） | 新寫 Angular 18 plugin 頁 | 新寫 React plugin 頁 |
| --- | --- | --- | --- |
| 表格/分頁/排序/篩選 | 免費（沿用） | 沿用 `ngx-datatable` | **自己寫** |
| 欄位設定（UIConfig） | 免費 | 沿用同一 REST | 沿用同一 REST |
| 欄位選擇器 + per-user 偏好 | 開一個開關（成本約 1 行） | 內建 | **自己寫** |
| i18n / 日期格式 | 免費 | 沿用 | 沿用 REST，但 filter/format 要自己接 |
| modal / more-less / 分類圖示 | 免費 | 沿用 | **自己寫** |
| 權限 / edge case / 無障礙 | 少 | 中 | 中（不會更少） |
| 視覺一致性 | 最高 | 高 | **低（要自帶 design system）** |
| 長期不綁死 IIQ 的 AngularJS | 否 | 是 | 是 |


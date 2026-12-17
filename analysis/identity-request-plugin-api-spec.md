# Identity Request Plugin — API 規格（簡化版）

> 狀態：Draft · 2026-12-17
> 目的：先用這 5 支 API 驗證「Identity Request 頁面的資料能不能拿得到」，驗證通過再談其他。

---

## 1. 本次要做的 API

| # | Method | Path | 參數 | 回應 | 對應畫面 |
| --- | --- | --- | --- | --- | --- |
| 1 | GET | `/ui/rest/identityRequests/{requestId}` | — | IdentityRequestDTO | 詳情基本資料 |
| 2 | GET | `/ui/rest/identityRequests/{requestId}/items` | start, limit, sort, colKey, filters | ListResult | Request items / Filtered items |
| 3 | GET | `/ui/rest/identityRequests/{requestId}/interactions` | start, limit, sort | ListResult | Interactions |
| 4 | GET | `/ui/rest/identityRequests/{requestId}/messages` | start, limit, sort | ListResult | Messages |
| 5 | GET | `/ui/rest/identityRequests/{requestId}/changeItems` | start, limit, sort, groupBy=provisioningEngine | ListResult | Provisioning items |

### 1.1 Request items 與 Filtered items 是同一支

URL 和參數完全相同，只差 `filters`：

| 表格 | filters |
| --- | --- |
| Request items | `compilationStatus ≠ Expansion` |
| Filtered items | `compilationStatus = Filtered` |

### 1.2 查詢參數

全部來自 `sailpoint.rest.BaseListResource` 的 `@QueryParam` 欄位（javap 讀註解確認）：

| 參數 | 型別 | 說明 |
| --- | --- | --- |
| `start` | int | 起始索引（0-based），預設 0 |
| `limit` | int | 每頁筆數，預設 10；伺服器端會用 `WebUtil.getResultLimit()` 截斷上限 |
| `query` | string | 關鍵字搜尋 |
| `sort` | string(JSON) | 排序。格式 `[{"property":"name","direction":"ASC"}]`，`direction` 為 `ASC` / `DESC` |
| `dir` | string | 排序方向（另一條解析路徑） |
| `colKey` | string | 欄位設定 key |
| `groupBy` | string | 分組欄位 |
| `selected` | string | 已選取的 id（批次操作） |
| `excludedIds` | string | 排除的 id |
| `selectAll` | string | 全選旗標 |
| `filters` | Filter[] | 篩選條件（`property` / `operation` / `value`）。**wire 格式待實測** |

### 1.2.1 各端點用到的參數

| 端點 | 參數 |
| --- | --- |
| #1 `{requestId}` | 無 |
| #2 `/items` | start, limit, sort, colKey, filters, groupBy |
| #3 `/interactions` | start, limit, sort |
| #4 `/messages` | start, limit, sort |
| #5 `/changeItems` | start, limit, sort, groupBy |

### 1.2.2 colKey 可用值

| colKey | 用在哪 |
| --- | --- |
| `uiIdentityRequestItemsColumns` | #2 一般請求 |
| `uiIdentityRequestItemsPasswordColumns` | #2 密碼類請求（ForgotPassword / ExpirePassword / PasswordsRequest） |
| `uiIdentityRequestItemsIdentityColumns` | #2 身份類請求（IdentityCreateRequest / IdentityEditRequest） |
| `uiIdentityRequestChangeItemsColumns` | #5 |
| `uiIdentityRequestInteractionsColumns` | #3 |
| `uiIdentityRequestMessagesColumns` | #4 |
| `uiIdentityRequestPolicyViolationsColumns` | policy violations dialog（本次不做） |
| `uiIdentityRequestCardColumns` | 列表頁（本次不做） |

### 1.2.3 sort 的 property 名

取自欄位設定的 `property`，**不是** `dataIndex`。items 表可用：`id` / `operation` / `name` / `value` / `nativeIdentity` / `application` / `instance` / `approvalState` / `provisioningState`。

### 1.3 回應格式

兩種外殼：

`
{
  "count": 42,
  "objects": [ { ... }, { ... } ]
}
`

- #1 回應單一物件（IdentityRequestDTO）
- #2～#5 回應 `{count, objects[]}`（ListResult）
- **沒有 total 欄位**

---

## 2. 重點：這 5 支**就是原廠端點**，可以先用原生的

這 5 個 path 與 IIQ 9.0 既有端點完全一致（已用 javap 讀過 `@Path` 註解確認）。所以有兩種做法：

### 方案 A — 前端直接打原廠端點（建議先做這個）

| | |
| --- | --- |
| 要寫的 Java | **零** |
| plugin 內容 | 只有頁面（fullPage）+ 導向 snippet + React bundle |
| 驗證成本 | 最低 |
| 風險 | 原廠端點的授權行為未知（見 §4） |

做法：React 頁直接 `fetch('/identityiq/ui/rest/identityRequests/' + id)`，完全不碰後端。

### 方案 B — plugin 提供 facade

在方案 A 的基礎上，plugin 加一支 `/plugin/rest/identity-requests/{requestId}` 聚合端點，一次回傳整頁（取代 5 支瀑布式請求），並把描述欄 enrich 進去。

| | |
| --- | --- |
| 要寫的 Java | 1～2 支 resource |
| 為什麼要 | 消除瀑布式請求、補 description |
| 什麼時候做 | 等方案 A 驗證完、確定缺什麼再說 |

**建議：先 A，驗證完再決定要不要 B。**

---

## 3. 驗證方法

### 3.1 先用瀏覽器直接打（不用寫任何程式）

在已登入 IIQ 的瀏覽器開 devtools，或用 curl 帶 cookie：

| 探測 | 請求 |
| --- | --- |
| P1 | `GET /identityiq/ui/rest/identityRequests?limit=2` |
| P2 | `GET /identityiq/ui/rest/identityRequests/filters` |
| P3 | `GET /identityiq/ui/rest/identityRequests/0000008951` |
| P4 | `GET /identityiq/ui/rest/identityRequests/0000008951/items?limit=5` |
| P5 | `GET /identityiq/ui/rest/identityRequests/0000008951/items?colKey=uiIdentityRequestItemsColumns&limit=5&sort=["{"property":"name","direction":"ASC"}"]` |
| P6 | `GET /identityiq/ui/rest/identityRequests/0000008951/interactions` |
| P7 | `GET /identityiq/ui/rest/identityRequests/0000008951/messages` |
| P8 | `GET /identityiq/ui/rest/identityRequests/0000008951/changeItems?groupBy=provisioningEngine` |

### 3.2 驗收點

- [ ] 5 支都能用一般使用者身分打通
- [ ] 打別人的 requestId 拿不到資料（403/404，不是 200）
- [ ] #2 的回應欄位記錄下來（看有沒有 description）
- [ ] colKey 換成另外兩組，回應欄位會跟著變
- [ ] filters 的實際格式確認
- [ ] 附件、email 提醒、角色詳情這類「點擊才打」的端點本次不驗證

---

## 4. 未知的事

| # | 項目 | 影響 |
| --- | --- | --- |
| 1 | 原廠 `/ui/rest/*` 對一般使用者的授權規則 | 決定 React 頁能不能直接呼叫 |
| 2 | `filters` 的 wire 格式未定。已確認 `processForm` 只讀 start/limit/query/sort/dir/colKey/selected/excludedIds/selectAll 九個 key，`filters` 由另一條路徑帶入，需實測 |
| 3 | #2 回應列的 JSON key 名（由 UIConfig 的 dataIndex/property 決定） | 影響前端欄位對接 |
| 4 | item 有沒有 description | 決定要不要做方案 B |
| 5 | 頁面本身要不要 CSRF header | 影響 fetch 呼叫方式 |

---

## 5. Plugin manifest（最小版）

| key | 值 |
| --- | --- |
| `fullPage` | title = "Identity Requests" |
| `resourceClassNames` | 方案 A：不需要；方案 B：再加 |
| `scriptPackageNames` | React bundle 路徑 |
| `snippets` | 導向舊頁 → plugin 頁（保留 hash） |
| `rightRequired` | 對應原頁的權限 |
| `minSystemVersion` | 9.0 |

> `<snippets>` 內部的元素名尚未實例驗證（jar 內無 DTD）。

---

## 附錄：原廠完整端點（參考，本次不全部用）

| Method | Path | 用途 | 本次 |
| --- | --- | --- | --- |
| GET | identityRequests | 列表 | ✗ |
| GET | identityRequests/filters | 篩選器 | ✗ |
| GET | identityRequests/suggest | 搜尋建議 | ✗ |
| GET | identityRequests/{requestId} | 詳情 | ✓ |
| GET | identityRequests/{requestId}/items | items 表 | ✓ |
| GET | identityRequests/{requestId}/items/{itemId} | item 細節 | ✗ |
| GET | identityRequests/{requestId}/items/{itemId}/managedAttributeDetails | 描述 | ✗ |
| GET | identityRequests/{requestId}/items/{itemId}/roleDetails | 角色詳情 | ✗ |
| GET | identityRequests/{requestId}/items/{itemId}/roleDetails/{roleId}/hierarchy | 角色階層 | ✗ |
| GET | identityRequests/{requestId}/changeItems | provisioning items | ✓ |
| GET | identityRequests/{requestId}/interactions | 審批紀錄 | ✓ |
| GET | identityRequests/{requestId}/messages | 訊息 | ✓ |
| POST | identityRequests/{requestId}/cancel | 取消 | ✗ |
| GET | identityRequests/{requestId}/email/{workItemId}/reminder | 提醒信範本 | ✗ |
| POST | identityRequests/{requestId}/email/{workItemId}/reminder/send | 寄出提醒 | ✗ |
| GET | messageCatalog | i18n | ✗ |
| GET | configuration/uiconfig/entries?key= | 欄位設定 | ✗ |

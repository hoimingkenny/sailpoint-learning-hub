# Identity Request Plugin — API 規格（簡化版）

## 簡介（5 分鐘版）

**這份文件講什麼**：plugin 頁面要用的 API 契約，以及架構決策本身（§2）。
**結論**：決策已定——原廠端點為主，plugin 只加 1 支聚合端點，授權一律委派原廠。
**你需要知道**：代價是多一支 Java 要維護；實測若發現委派拿不到資料、授權沒跑、user context 不對，就退回零 Java 方案。
**狀態**：權威文件；多數契約已從產品檔案驗證，部分待實例確認。

> 狀態：Draft · 2026-12-18
> 目的：先用這 5 支 API 驗證「Identity Request 頁面的資料能不能拿得到」，驗證通過再談其他。
> 補充：表單類 work item（Form work item）另需一組 `/ui/rest/forms/*` 端點，完整契約見 §6；附件、留言、角色詳情、取消、Email 提醒等原廠功能見 §7。
> 決策：**混合方案** — 資料與授權一律走原廠 `/ui/rest/*`，plugin 只加 1 支委派原廠 resource 的聚合端點（§2）；預期行為見 `analysis/identity-request-expected-behaviour.md`。

---

## 1. 本次要做的 API

| # | Method | Path | 參數 | 回應 | 對應畫面 |
| --- | --- | --- | --- | --- | --- |
| 1 | GET | `/ui/rest/identityRequests/{requestId}` | — | IdentityRequestDTO | 詳情基本資料 |
| 2 | GET | `/ui/rest/identityRequests/{requestId}/items` | start, limit, sort, colKey, groupBy + filter 參數（見 §1.2.4） | ListResult | Request items / Filtered items |
| 3 | GET | `/ui/rest/identityRequests/{requestId}/interactions` | start, limit, sort | ListResult | Interactions |
| 4 | GET | `/ui/rest/identityRequests/{requestId}/messages` | start, limit, sort | ListResult | Messages |
| 5 | GET | `/ui/rest/identityRequests/{requestId}/changeItems` | start, limit, sort, groupBy=provisioningEngine | ListResult | Provisioning items |

> 這 5 支是**原廠端點**。混合方案下，詳情頁改由 1 支 plugin 聚合端點一次取得（§2.3）；該端點內部委派原廠 resource，契約與授權行為不變。

### 1.1 Request items 與 Filtered items 是同一支

URL 完全相同，只差一個以 property 名命名的 query param（見 §1.2.4）：

| 表格 | query param |
| --- | --- |
| Request items | `compilationStatus={"operation":"NotEquals","value":["Expansion"]}` |
| Filtered items | `compilationStatus={"operation":"Equals","value":"Filtered"}` |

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

**只有這 10 個。** `STANDARD_PARAMS` 常數就是這 10 個，**沒有 `filters` 這個參數**。其餘 query param 全部由 `getOtherQueryParams()` 收成 `Map<String,String>`，再交給 `ListFilterService.convertQueryParametersToFilters(map, true)` 轉成 `Filter`——filter 的實際格式見 §1.2.4。

### 1.2.1 各端點用到的參數

| 端點 | 參數 |
| --- | --- |
| #1 `{requestId}` | 無 |
| #2 `/items` | start, limit, sort, colKey, groupBy + filter 參數（§1.2.4） |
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

### 1.2.4 filter 的 wire 格式（已確認）

**`filters` 不是 query param。** 每個 filter 是**一個以 property 名命名的頂層 query param**，值是 JSON 序列化的 `FilterValue`：

| 表格 | query param |
| --- | --- |
| Request items | `compilationStatus={"operation":"NotEquals","value":["Expansion"]}` |
| Filtered items | `compilationStatus={"operation":"Equals","value":"Filtered"}` |

- 參數名 = property。值裡的 `property` 欄位可能省略（items 端點的原廠程式碼建 `FilterValue` 時就沒設），以參數名為準
- `operation` 前端 model 16 種：`Equals` `GreaterThan` `GreaterThanOrEqual` `LessThan` `LessThanOrEqual` `NotEquals` `StartsWith` `EndsWith` `Between` `Contains` `NotContains` `Changed` `NotChanged` `Before` `After` `TodayOrBefore`；後端 enum 另有 `ChangedTo` / `ChangedFrom`
- 值的轉換（`filterValueService.getQueryParams(filters, ["id","name"])`）：
  - 陣列 → 逐項映射後保持陣列
  - 物件 → 取 `id` / `name` 中第一個有定義的 key
  - Date → `"<當日 00:00 epoch>|<當日 23:59:59.999 epoch>"`
  - 日期區間 → `"s|e|s|e"` 四段
- 只送出 `hasValidValue()` 為 true 的 filter
- `ListFilterService` 另認得這些參數／前綴：`accessType` `applicationIds` `attributes` `filterAccessType` `filterEntitlement` `filterEntitlementApplication` `filterEntitlementAttribute` `filterEntitlementOwner` `filterIdentity` `filterPopulation` `filterRole` `filterRoleOwner` `filterRoleType` `identityIds` `ownerId` `ownerName` `type`

可篩選屬性：

| 端點 | FilterContext | property |
| --- | --- | --- |
| 列表 | `IdentityRequestListFilterContext` | requester / requestee / created / type / priority / status / executionStatus / completionStatus |
| items | `IdentityRequestItemListFilterContext` | compilationStatus / approvalState |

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
- `/filters` 回 `ListFilterDTO[]`（不是 ListResult），欄位見 §7.6
- #2 的 row 實際欄位見 §1.5

### 1.4 表單類 work item 另需的端點

詳情頁的 Interactions 可能是 `workItemType = Form` 的 work item，使用者要在同一頁填完表單，請求才會繼續走完。這需要另一組端點（`/ui/rest/workItems/*` + `/ui/rest/forms/*` + `/ui/rest/electronicSignature/*`），完整契約見 §6。

### 1.5 item row 的實際欄位（已確認）

`identityRequest/model/IdentityRequestItem.js` 從 row 建物件，實際欄位如下（**沒有 `description`**）：

`id` · `applicationName` · `role` · `entitlement` · `hasManagedAttribute` · `name` · `value` · `displayableValue` · `operation` · `accountName` · `provisioningState` · `approvalState` · `approvalItemSummaries[]` · `displayableAccountName` · `provisioningEngine` · `retries` · `startDate` · `endDate` · `compilationStatus` · `instance` · `requesterComments` · `provisioningRequestId` · `attachments[]` · `attachmentConfigList[]` · `canViewAttachments` · `classificationNames`

- 沒有 `description`，但 `displayableValue` / `requesterComments` / `name` / `value` 可當描述來源
- `attachments[]` 每項是 `AttachmentFile`：`id` · `name` · `owner` · `created` · `modified` · `description`
- `approvalItemSummaries[]` 每項是 `ApprovalItemSummary`（含 `workItemId` / `approvalItemId` / `commentCount`），留言對話框靠它（§7.2）
- `classificationNames` 非空才顯示分類圖示；點擊走 roleDetails / managedAttributeDetails（§7.3）
- `operation` 值：`Set` `Add` `Remove` `Revoke` `Retain` `Create` `Modify` `Delete` `Disable` `Enable` `Unlock` `Lock`
- 顯示文字靠 `TranslateEnum` 的 message key（如 `work_item_state_finished`、`provisioning_plan_op_set`），多語系需 `GET /ui/rest/messageCatalog`（§7.7）

---

## 2. 決策：混合方案 — 原廠端點為主 + 1 支委派原廠 resource 的聚合 endpoint

**已決定採用混合方案。** 資料與授權一律走原廠 `/ui/rest/*`；plugin 只加**一支**聚合端點，內部委派原廠 resource，讓原廠授權器照跑。

這 5 個 path 與 IIQ 9.0 既有端點完全一致（已用 javap 讀過 `@Path` 註解確認），表單端點同理（見 §6.8）。

### 2.1 為什麼 plugin endpoint 不能自己判斷授權

| 理由 | 說明 |
| --- | --- |
| facade 只能做端點層級授權 | `@AllowAll` / `@RequiredRight` / `@SystemAdmin` 只能決定「能不能打這支 API」，無法表達「能不能看**這一筆**請求」 |
| 物件層級規則在原廠授權器裡 | `IdentityRequestAccessAuthorizer` / `IdentityRequestCancelAuthorizer` / `WorkItemAuthorizer` 是逐端點、逐物件套用，每支端點掛的組合還不同 |
| 要正確就得在 facade 內重跑原廠授權器 | 等於自己維護一份授權邏輯，還要跟著原廠版本走 |
| 授權一旦放寬就是資安事件 | 沿用原廠已驗證的行為，風險最低 |
| 沒標註就拒絕 | `PluginAuthorizationFilter` → `PluginResourceUtil.authorizeEndpoint()`：plugin resource 的方法沒有授權註解時直接拒絕（fail-closed） |

原廠授權分布與逐角色預期行為見 **`analysis/identity-request-expected-behaviour.md`**；該文件的預期行為矩陣是授權驗收的基準。

### 2.2 分工：哪些走原廠、哪些走 plugin

| 功能 | 端點 | 為什麼 |
| --- | --- | --- |
| 列表 / filters / suggest | 原廠 `/ui/rest/identityRequests*` | 原廠授權器 + service 層查詢條件已決定看得到什麼 |
| 附件、審批留言、角色 / MA 詳情 | 原廠（§7.1～§7.3） | 各自有授權與旗標，plugin 沒有理由介入 |
| 表單 12 支（F1–F12） | 原廠 `/ui/rest/forms/*`（§6） | 表單狀態（`formBeanState`）在原廠，重做等於重做表單引擎 |
| 取消、Email 提醒、審批動作 | 原廠（§7.4、§7.5） | 逐物件授權器 |
| **詳情 5 支（§1 的 #1～#5）** | **plugin 聚合端點（1 支，§2.3）** | 一次請求回傳整頁、減少瀑布式請求 |

### 2.3 plugin 聚合端點的規則

`GET /plugin/rest/identity-requests/{requestId}` → 一次回傳詳情頁需要的 5 段資料（§1 的 #1～#5）。

| 規則 | 內容 |
| --- | --- |
| **只做聚合 / 轉換 / 補充** | 不做業務判斷、不改既有欄位語意、不新增授權規則 |
| **授權必須委派** | 內部用 `new IdentityRequestResource(this, requestId)`、`new IdentityRequestItemListResource(request, this)`、`new IdentityRequestChangeItemListResource(request, this)`（三者都有接受 `BaseResource` 的建構子）讓原廠授權器照跑；**不要**自己呼叫 `IdentityRequestService` / `IdentityRequestItemListService` |
| 授權標註 | `@AllowAll`（端點層級放行，物件層級由委派的原廠授權器決定）；**不得**用 `@AllowAll` 搭配自組查詢 |
| filter 參數 | 原廠 `getItems()` 從 `uriInfo` 讀 query param，plugin endpoint 必須用**同名參數**轉發（§1.2.4），否則 filter 會失效 |
| 失敗處理 | 委派丟出的 `UnauthorizedAccessException` 原樣往外拋 → 403；不得 catch 後改回 200 |

### 2.4 驗證與退回條件（Phase 2 的診斷端點）

Phase 2 的診斷端點要釘死三件事（分階段計畫見 `identity-request-plugin-endpoint-implementation-plan.md` §3.3）：

1. 委派後**拿不拿得到資料**（原廠 resource 在 plugin classloader 下可否正常運作）
2. **原廠授權器有沒有真的跑**（旁觀者帳號打同一支 endpoint 必須 403 / 404，不是 200）
3. 手動 `new` 的 resource 有沒有**正確的 user context / locale / sessionStorage**

**退回條件**：任一項不成立 → 放棄 plugin endpoint，退回純方案 A（前端直接打原廠 5 支端點，零 Java）。此時 §2.3 整節作廢，§1 的 5 支端點由前端平行呼叫。

### 2.5 混合方案的代價

- 前端仍要自己推導狀態（`isXxx()` 不在回應裡）
- item 沒有 `description`，改用 `displayableValue` / `requesterComments`；需要完整描述時再打 `roleDetails` / `managedAttributeDetails`（原廠也是這樣做，見 §1.5、§7.3）
- 多一支 Java resource 要維護，且依賴原廠 resource 的建構子簽章（升級時要驗；manifest 設 `minSystemVersion` / `maxSystemVersion`）

---

## 3. 驗證方法

### 3.1 先用瀏覽器直接打（不用寫任何程式）

在已登入 IIQ 的瀏覽器開 devtools，或用 curl 帶 cookie：

| 探測 | 請求 |
| --- | --- |
| P1 | `GET /identityiq/ui/rest/identityRequests?limit=2` |
| P2 | `GET /identityiq/ui/rest/identityRequests/filters`（記錄 `ListFilterDTO` 全部欄位，見 §7.6） |
| P3 | `GET /identityiq/ui/rest/identityRequests/0000008951` |
| P4 | `GET /identityiq/ui/rest/identityRequests/0000008951/items?limit=5` |
| P5 | `GET /identityiq/ui/rest/identityRequests/0000008951/items?colKey=uiIdentityRequestItemsColumns&limit=5&sort=[{"property":"name","direction":"ASC"}]`（URL 編碼後送出） |
| P6 | `GET /identityiq/ui/rest/identityRequests/0000008951/interactions` |
| P7 | `GET /identityiq/ui/rest/identityRequests/0000008951/messages` |
| P8 | `GET /identityiq/ui/rest/identityRequests/0000008951/changeItems?groupBy=provisioningEngine` |
| P9 | `GET /identityiq/ui/rest/workItems/{workItemId}` |
| P10 | `GET /identityiq/ui/rest/forms/workItem/{workItemId}` |
| P11 | `POST /identityiq/ui/rest/forms/postback`（body 帶 P10 回來的 formBeanClass / formBeanState / data） |
| P12 | `POST /identityiq/ui/rest/forms/validate`（body 同上 + formId + button） |
| P13 | `POST /identityiq/ui/rest/forms/dynamicAllowedValues` |
| P14 | `GET /identityiq/ui/rest/identityRequests/0000008951/items?compilationStatus={"operation":"Equals","value":"Filtered"}` |
| P15 | `GET /identityiq/ui/rest/attachment/{attachmentId}` |
| P16 | `GET /identityiq/ui/rest/approvals/{approvalId}/items/{approvalItemId}/comments` |
| P17 | `GET /identityiq/ui/rest/identityRequests/0000008951/items/{itemId}/roleDetails` |
| P18 | `GET /identityiq/ui/rest/identityRequests/0000008951/items/{itemId}/managedAttributeDetails` |
| P19 | `POST /identityiq/ui/rest/identityRequests/0000008951/cancel`（body `{"comments":"..."}`） |
| P20 | `GET /identityiq/ui/rest/identityRequests/0000008951/email/{workItemId}/reminder` |
| P21 | `POST /identityiq/ui/rest/sessionStorage`（body `{"accessRequestSortOrder":...}`） |

### 3.2 驗收點

- [ ] 5 支都能用一般使用者身分打通
- [ ] 打別人的 requestId 拿不到資料（403/404，不是 200）
- [ ] #2 的 row 欄位記錄下來，確認沒有 `description` 但有 `displayableValue` / `requesterComments` / `attachments` / `approvalItemSummaries` / `classificationNames`（§1.5）
- [ ] colKey 換成另外兩組，回應欄位會跟著變
- [ ] P14 確認 filter 參數生效，且省略 `property` 欄位時伺服器仍接受（§1.2.4）
- [ ] P2 記錄 `ListFilterDTO` 的 `dataType` / `allowedOperations` / `allowedValues` / `attributes`（§7.6）
- [ ] P15～P18 附件下載、留言、角色詳情、MA 詳情都能打通
- [ ] P19 取消請求：非可取消狀態或無權限時回 403（`IdentityRequestCancelAuthorizer` + `LcmEnabledAuthorizer`）
- [ ] P20 / P21 提醒信範本與排序偏好持久化可用
- [ ] P9 回應含 `workItemType`，且能分辨 `Form` 與 `Approval`
- [ ] P10 以 work item owner 身分成功；非 owner 得到 403（`WorkItemAuthorizer`）
- [ ] P11 改一個欄位值後，回應的 `items` 跟著變（確認連動重算可用）
- [ ] P12 / P13 的 400 錯誤格式確認（預期 `{items:{name:msg}}`）
- [ ] `allowedValues` 的實際 JSON 形狀確認
- [ ] `esigMeaning` 是否為空（決定要不要做電子簽章流程）

---

## 4. 未知的事

| # | 項目 | 影響 |
| --- | --- | --- |
| 1 | 原廠 `/ui/rest/*` 對一般使用者的授權規則 | 決定 React 頁能不能直接呼叫；逐角色預期行為見 `identity-request-expected-behaviour.md` §4 |
| 2 | #2 回應列的 JSON key 名（由 UIConfig 的 dataIndex/property 決定） | 影響前端欄位對接 |
| 3 | 頁面本身要不要 CSRF header | 影響 fetch 呼叫方式 |
| 4 | `identity` / `checkboxgroup` / `multiselect` 三種 type 是否真的會出現（原廠靠 Field 的 `xtype` 覆寫） | 決定 React 要不要補實作 |
| 5 | `/ui/rest/forms/workItem/{id}` 的實際授權邊界（`WorkItemAuthorizer`） | 決定詳情頁能不能直接內嵌表單 |
| 6 | `formBeanState` 送出時是否需要 CSRF header | 影響 POST 呼叫方式 |
| 7 | `allowedValues` 的實際 JSON 形狀 | 影響選項渲染 |
| 8 | 是否啟用 SAML 電子簽章 | 決定要不要做跳轉原廠頁的 fallback |
| 9 | filter 值省略 `property` 欄位時，伺服器是否仍接受 | 影響 filter 參數組法（§1.2.4） |
| 10 | `/rest/attachment` 上傳是否需要 CSRF header、`attachmentContext` 格式為何 | 決定附件上傳要不要做（詳情頁原廠為唯讀） |
| 11 | `canViewAttachments = false` 時 API 層是否也擋 | 決定附件按鈕的 gating |
| 12 | plugin 聚合端點委派原廠 resource 後，是否拿得到資料 | 決定混合方案成立與否（§2.4） |
| 13 | 委派時原廠授權器是否真的執行 | 決定 §2.3 的授權規則是否有效；不成立就退回純方案 A |
| 14 | 手動 `new` 的原廠 resource 是否繼承正確的 user context / locale / sessionStorage | 決定聚合端點能不能用（§2.4） |

---

## 5. Plugin manifest（最小版）

| key | 值 |
| --- | --- |
| `fullPage` | title = "Identity Requests" |
| `resourceClassNames` | **需要**（1 支聚合 resource，§2.3）；退回純方案 A 時才不需要 |
| `scriptPackageNames` | React bundle 路徑 |
| `snippets` | 導向舊頁 → plugin 頁（保留 hash） |
| `rightRequired` | 對應原頁的權限 |
| `minSystemVersion` | 9.0 |

> `<snippets>` 內部的元素名尚未實例驗證（jar 內無 DTD）。

---

## 6. 表單類 work item（Form work item）

詳情頁的 Interactions 可能是 `workItemType = Form` 的 work item，使用者要在同一頁填表單才能讓請求繼續走完。這一組端點讓 React 頁可以自己渲染表單，不需導向原廠頁。

### 6.1 原廠就是這樣做的（可重做的依據）

| 依據 | 內容 |
| --- | --- |
| 常數 | `common/form/FormModule.js`：`FORMS_BASE_URL = "/ui/rest/forms/"`、`FORM_BASE_URL = "/rest/form/"` |
| 取得表單 | `WorkItemFormCtrl` → `formService.getWorkItemForm(workItem)` → `GET /ui/rest/forms/workItem/{id}` → `{config, data}` |
| 渲染 | `FormWorkItemRegistrar` 註冊 `FORM_WORKITEM_TEMPLATE` = `<sp-work-item-form>`，純 Angular template，無 JSF |
| 型別支援 | `WorkItemService.isSupportedWorkItemType()` = `Approval` / `ViolationReview` / `Form` |
| 伺服器端 | `sailpoint.rest.ui.form.FormResource`（`@Path("forms")`）回 `sailpoint.service.form.renderer.FormDTO` |
| 連動重算 | `POST /ui/rest/forms/postback` → `new FormOptions(map)` → `FormService.refresh()` → 回傳整份重算後的 FormDTO |
| JSF 只在 | `workitem/workItemForm.xhtml` 僅在 `forceClassicApprovalUI = true` 時使用 |

### 6.2 需要的端點

| # | Method | Path | Body | 回應 | 用途 |
| --- | --- | --- | --- | --- | --- |
| F1 | GET | `/ui/rest/workItems/{workItemId}` | — | WorkItemDTO | 判斷 `workItemType` 是否為 `Form`（`ApprovalSummaryDTO` 沒有 type 欄位） |
| F2 | GET | `/ui/rest/forms/workItem/{workItemId}` | — | FormDTO | 取得表單定義 + 目前值 |
| F3 | POST | `/ui/rest/forms/postback` | `{formBeanClass, formBeanState, data, button}` | FormDTO | 欄位連動重算（整份重算） |
| F4 | POST | `/ui/rest/forms/validate` | `{formBeanClass, formBeanState, data, formId, button}` | 200 / 400 `{items:{name:msg}}` | 只驗證（wizard 下一步） |
| F5 | POST | `/ui/rest/forms/submit` | `{formBeanClass, formBeanState, data, formId, button, electronicSignature}` | WorkItemResult | 送出並完成 work item |
| F6 | POST | `/ui/rest/forms/dynamicAllowedValues` | `{fieldName, formBeanClass, formBeanState, data, formId, query, start, limit, filterString}` | ListResult | `dynamic = true` 欄位的選項 |
| F7 | POST | `/ui/rest/forms/suggest/object/{suggestClass}` | `{query, start, limit, filterString, extraParams:{context, suggestId}, fieldName, formBeanClass, formBeanState, data, formId}` | ListResult | `suggest` 欄位 |
| F8 | POST | `/ui/rest/forms/suggest/column/{class}/{column}` | 同 F7 | ListResult | 欄位建議 |
| F9 | POST | `/ui/rest/electronicSignature/check` | `{signaturePassword, signatureAccountId}` | — | 密碼式電子簽章驗證 |
| F10 | GET | `/ui/rest/electronicSignature/samlAuth` | — | `{samlEnabled}` | 是否啟用 SAML 簽章 |
| F11 | POST | `/ui/rest/electronicSignature/esigSamlInfo` | — | esigSamlInfo | SAML 簽章資訊 |
| F12 | POST | `/ui/rest/electronicSignature/forceAuth` | `{samlRedirect, samlApprovalId}` | — | SAML 強制重新驗證 |

- `button` = ButtonDTO 序列化：`{text, action, actionParameter, actionParameterValue, skipValidation}`，`action` ∈ `next` / `cancel` / `back` / `refresh`
- `data` = `FormData.getValuesForSubmission()`：物件取 `valueField`（預設 `id`）、陣列逐一映射、Date 轉 epoch ms
- F5 另有 SAML 簽章變體（`completeAndSign`）：body 加 `approvalId`、`workItemState`、`electronicSignature`，同樣打 `/submit`
- F3 的 body **不含** `formId`；原廠把 `currentFieldName` / `formId` 存在前端 service 狀態，回應後才套用 focus

### 6.3 FormDTO

`id` · `name` · `workItemId` · `title` · `subtitle` · `items[]` · `readOnly` · `wizard` · `formBeanState` · `formBeanClass` · `esigMeaning` · `buttons[]`

`buttons[]` 每項：`text` · `action` · `actionParameter` · `actionParameterValue` · `skipValidation`

### 6.4 FormItemDTO

`type` · `itemId` · `name` · `fieldLabel` · `disabled` · `value` · `valueField` · `previousValue` · `helpText` · `allowedValues` · `datasourceUrl` · `baseParams` · `suggestClass` · `filter` · `required` · `hidden` · `columnSpan` · `postBack` · `allowValueClick` · `height` · `dynamic` · `sortable` · `items[]`（section 的子項）

`allowedValues` 前端預期 `[[id, displayName], ...]`。

#### 可渲染的 14 種 type

`fieldset`（section）· `htmltemplate` · `textfield` · `textarea` · `number` · `secret` · `checkbox` · `date` · `radiogroup` · `select` · `label` · `multitext` · `suggest` · `multisuggest`

伺服器 enum 有 17 種，其中 `identity` / `checkboxgroup` / `multiselect` 在原廠模板表沒有對應項（`getFormItemTemplate` 會 throw），實務上靠 Field 的 `xtype` 屬性覆寫成上面 14 種之一。React 版可自行補實作。

### 6.5 互動流程

1. #3 interactions 拿到 `workItemId` 與 `hasWorkItemAccess`
2. `hasWorkItemAccess = false` → 「開啟表單」按鈕 disabled
3. F1 確認 `workItemType = Form`（不是就走審批端點）
4. F2 取表單；`readOnly = true` 時全部欄位 disabled
5. 編輯中：`postBack = true` 的欄位 onChange → F3 → 整份表單換掉，focus 回到 `currentFieldName`
6. wizard：`next` 先呼叫 F4；`refresh` 按鈕 → F3 帶 `button`
7. 送出 → F5 → `WorkItemResult`：`{nextWorkItemId, nextWorkItemType, cancelled, returnPage, messages[]}`；有 `nextWorkItemId` 要接著開下一個 work item

### 6.6 前端要實作的行為

- 12 欄網格：section `columns`（最多 4）+ item `columnSpan` → 換算欄寬
- 必填前端預檢；400 回應的 `items` 依 `name` 回填到對應欄位
- `previousValue` 顯示
- suggest / multisuggest 分頁查詢、`valueField` 物件映射
- `esigMeaning` 非空 → 需要電子簽章對話框
- 送出鎖定，避免重複送出（`SubmitLocked`）

### 6.7 不能重做的三種情況（必須 fallback 到原廠頁）

| 情況 | 原因 | 處理 |
| --- | --- | --- |
| `forceClassicApprovalUI = true` | 伺服器旗標，原廠導向 `viewWorkItem?id=..&reset=true`（JSF） | 照樣跳轉 |
| SAML 電子簽章 | `forceAuth()` 的 `samlRedirect` 硬編碼 `/workitem/commonWorkItem.jsf#/commonWorkItem/{id}`，之後 `location.reload()` | 跳轉原廠頁完成簽章 |
| 非 work item owner / assignee | `WorkItemFormStore.getAuthorizer()` 用 `WorkItemAuthorizer`，會丟 `UnauthorizedAccessException` | 用 `hasWorkItemAccess` 當開關 |

密碼式簽章（`signaturePassword` / `signatureAccountId`）不受限，可在 React 頁內完成。

### 6.8 對混合方案的影響

表單端點全部是原廠既有端點，**plugin 端點不碰表單**（表單狀態與授權都在原廠，聚合只會增加風險）。plugin 聚合端點（§2.3）只涵蓋詳情 5 支，不包含表單。

---

## 7. 其他原廠功能的端點（附件 / 留言 / 詳情對話框 / 取消 / 提醒）

原廠詳情頁還有幾組功能，全部有現成端點，React 可直接重做。

### 7.1 附件（唯讀檢視）

資料來自 item row 的 `attachments[]` / `attachmentConfigList[]` / `canViewAttachments`；原廠呼叫 `openAttachmentOverlay(..., true)`，即**唯讀**。

| 用途 | Method | Path | 備註 |
| --- | --- | --- | --- |
| 下載 | GET | `/ui/rest/attachment/{id}` | arraybuffer |
| 上傳 | POST | `/rest/attachment` | multipart：`file` + `attachmentContext`（JSON） |
| 刪除 | DELETE | `/rest/attachment/{id}` | |
| 改描述 | PATCH | `/rest/attachment/{id}` | body `{description}` |
| 匯出 | GET | `/ui/rest/export/attachment` | |
| 設定 | GET | `/ui/rest/configuration/uiconfig/accessRequest/attachment` | |

### 7.2 審批項目留言

從請求詳情頁的 item 列就能開（`approvalCommentService.openCommentDialog(workItemId, approvalItemId, ...)`）。

| 用途 | Method | Path | Body |
| --- | --- | --- | --- |
| 讀留言 | GET | `/ui/rest/approvals/{approvalId}/items/{approvalItemId}/comments` | — |
| 新增留言 | POST | `/ui/rest/approvals/{approvalId}/items/{approvalItemId}/comments` | `{comment}` |
| work item 層級 | GET / POST | `/ui/rest/approvals/{approvalId}/comments` | `{comment}` |

- `approvalId` / `approvalItemId` 來自 item row 的 `approvalItemSummaries[]`
- `commentsRequiredOnApprovalDecision` 旗標會強制留言

### 7.3 角色 / Managed Attribute 詳情對話框

| Method | Path | 用途 |
| --- | --- | --- |
| GET | `/ui/rest/identityRequests/{requestId}/items/{itemId}/roleDetails` | 角色詳情 |
| GET | `.../roleDetails/{subRoleId}/hierarchy` | 角色階層 |
| GET | `.../roleDetails/{managedAttributeId}/managedAttributeDetails` | 角色內的 MA 詳情 |
| GET | `.../roleDetails/simpleEntitlements` | 簡單權限 |
| — | `.../roleDetails/classifications` | 分類 |
| GET | `/ui/rest/identityRequests/{requestId}/items/{itemId}/managedAttributeDetails` | MA 詳情 |
| — | `.../managedAttributeDetails/access` | 誰有這個權限 |
| — | `.../managedAttributeDetails/members` | 成員 |
| — | `.../managedAttributeDetails/inheritance` | 繼承 |
| — | `.../managedAttributeDetails/classifications` | 分類 |
| — | `.../managedAttributeDetails/roles` | 關聯角色 |
| GET | `.../managedAttributeDetails/cam/group` | CAM 群組 |
| GET | `.../managedAttributeDetails/cam/scope?uri=` | CAM scope |
| — | `.../managedAttributeDetails/cam/service?serviceType=&scopeUri=&limit=&token=` | CAM 服務 |

- 觸發條件：item row 的 `role` / `entitlement` / `hasManagedAttribute` / `classificationNames`
- 分類圖示點擊時帶 `{activeTab: Classifications, includeClassifications: true}`
- **`GET .../items/{itemId}` 本身不存在**——`IdentityRequestItemResource` 只有上面兩個子 resource，沒有自己的 `@GET`

### 7.4 取消請求

`POST /ui/rest/identityRequests/{requestId}/cancel`，body **`{comments}`**，回 `RequestResult`。

授權器：`IdentityRequestCancelAuthorizer` + `LcmEnabledAuthorizer`。列表卡片與詳情頁都有取消對話框。

### 7.5 Email 提醒

| Method | Path | Body / 回應 |
| --- | --- | --- |
| GET | `/ui/rest/identityRequests/{requestId}/email/{workItemId}/reminder` | `EmailTemplateDTO` |
| POST | `.../reminder/send` | `{emailTemplate}` |

按鈕顯示條件含 `isWorkItemArchived`。

### 7.6 Filter 定義（驅動 filter UI）

`GET /ui/rest/identityRequests/filters` 回 `ListFilterDTO[]`（不是 ListResult）：

`property` · `label` · `multiValued` · `dataType` · `allowedValues[]`（`{displayName, id}`）· `standard` · `isDefault` · `attributes`（含 `ATTR_SUGGEST_*` 系列）· `allowedOperations[]` · `additional` · `editable`

`dataType` 13 種：`String` `Number` `Boolean` `Date` `DateRange` `Identity` `Application` `Attribute` `AttributeValue` `SourceApplication` `SourceAttribute` `Column` `Object`

→ React 的 filter UI 可完全由 `/filters` 驅動，不需自己硬寫 9 個 filter 定義。

### 7.7 其他

| 用途 | Method | Path |
| --- | --- | --- |
| 排序偏好持久化 | POST / GET | `/ui/rest/sessionStorage`（key `accessRequestSortOrder`） |
| 多語系訊息 | GET | `/ui/rest/messageCatalog` |
| 欄位設定 | GET | `/ui/rest/configuration/uiconfig/entries?key=` |

### 7.8 授權器（gating 依據）

| 端點 | 授權器 |
| --- | --- |
| `/items` | `IdentityRequestAccessAuthorizer` |
| `/cancel` | `IdentityRequestCancelAuthorizer` + `LcmEnabledAuthorizer` |
| `/forms/workItem/{id}` | `WorkItemAuthorizer` |

---

## 附錄：原廠完整端點（參考，本次不全部用）

| Method | Path | 用途 | 本次 |
| --- | --- | --- | --- |
| GET | identityRequests | 列表 | ✗ |
| GET | identityRequests/filters | 篩選器 | ✗ |
| GET | identityRequests/suggest | 搜尋建議 | ✗ |
| GET | identityRequests/{requestId} | 詳情 | ✓ |
| GET | identityRequests/{requestId}/items | items 表 | ✓ |
| GET | identityRequests/{requestId}/items/{itemId}/managedAttributeDetails | MA 詳情 | ✓ §7.3 |
| GET | identityRequests/{requestId}/items/{itemId}/roleDetails | 角色詳情 | ✓ §7.3 |
| GET | identityRequests/{requestId}/items/{itemId}/roleDetails/{subRoleId}/hierarchy | 角色階層 | ✓ §7.3 |
| GET | identityRequests/{requestId}/items/{itemId}/roleDetails/{managedAttributeId}/managedAttributeDetails | 角色內 MA | ✓ §7.3 |
| GET | identityRequests/{requestId}/items/{itemId}/roleDetails/simpleEntitlements | 簡單權限 | ✓ §7.3 |
| — | identityRequests/{requestId}/items/{itemId}/roleDetails/classifications | 角色分類 | ✓ §7.3 |
| — | identityRequests/{requestId}/items/{itemId}/managedAttributeDetails/access | 誰有這個權限 | ✓ §7.3 |
| — | identityRequests/{requestId}/items/{itemId}/managedAttributeDetails/members | 成員 | ✓ §7.3 |
| — | identityRequests/{requestId}/items/{itemId}/managedAttributeDetails/inheritance | 繼承 | ✓ §7.3 |
| — | identityRequests/{requestId}/items/{itemId}/managedAttributeDetails/classifications | MA 分類 | ✓ §7.3 |
| — | identityRequests/{requestId}/items/{itemId}/managedAttributeDetails/roles | 關聯角色 | ✓ §7.3 |
| GET | identityRequests/{requestId}/items/{itemId}/managedAttributeDetails/cam/group | CAM 群組 | ✓ §7.3 |
| GET | identityRequests/{requestId}/items/{itemId}/managedAttributeDetails/cam/scope?uri= | CAM scope | ✓ §7.3 |
| — | identityRequests/{requestId}/items/{itemId}/managedAttributeDetails/cam/service | CAM 服務 | ✓ §7.3 |
| GET | identityRequests/{requestId}/changeItems | provisioning items | ✓ |
| GET | identityRequests/{requestId}/interactions | 審批紀錄 | ✓ |
| GET | identityRequests/{requestId}/messages | 訊息 | ✓ |
| POST | identityRequests/{requestId}/cancel | 取消（body `{comments}`） | ✓ §7.4 |
| GET | identityRequests/{requestId}/email/{workItemId}/reminder | 提醒信範本 | ✓ §7.5 |
| POST | identityRequests/{requestId}/email/{workItemId}/reminder/send | 寄出提醒（body `{emailTemplate}`） | ✓ §7.5 |
| GET | identityRequests/filters | filter 定義（ListFilterDTO） | ✓ §7.6 |
| GET | messageCatalog | i18n | ✓ §7.7 |
| GET | configuration/uiconfig/entries?key= | 欄位設定 | ✓ §7.7 |
| POST / GET | sessionStorage | 排序偏好持久化 | ✓ §7.7 |
| GET | attachment/{id} | 附件下載 | ✓ §7.1 |
| POST | /rest/attachment | 附件上傳 | △ §7.1 |
| DELETE | /rest/attachment/{id} | 附件刪除 | △ §7.1 |
| PATCH | /rest/attachment/{id} | 改附件描述 | △ §7.1 |
| GET | export/attachment | 附件匯出 | △ §7.1 |
| GET | configuration/uiconfig/accessRequest/attachment | 附件設定 | ✓ §7.1 |
| GET / POST | approvals/{approvalId}/items/{approvalItemId}/comments | 審批項目留言 | ✓ §7.2 |
| GET / POST | approvals/{approvalId}/comments | work item 留言 | ✓ §7.2 |
| GET | workItems/{workItemId} | work item 詳情 / 判斷型別 | ✓ 表單 |
| GET | forms/workItem/{workItemId} | 表單定義 + 目前值 | ✓ 表單 |
| POST | forms/postback | 欄位連動重算 | ✓ 表單 |
| POST | forms/validate | 只驗證 | ✓ 表單 |
| POST | forms/submit | 送出並完成 work item | ✓ 表單 |
| POST | forms/dynamicAllowedValues | 動態選項 | ✓ 表單 |
| POST | forms/suggest/object/{class} | 物件建議 | ✓ 表單 |
| POST | forms/suggest/column/{class}/{column} | 欄位建議 | ✓ 表單 |
| POST | electronicSignature/check | 密碼式簽章驗證 | ✓ 表單 |
| GET | electronicSignature/samlAuth | 是否啟用 SAML 簽章 | ✓ 表單 |
| POST | electronicSignature/esigSamlInfo | SAML 簽章資訊 | △ |
| POST | electronicSignature/forceAuth | SAML 強制重新驗證 | △ |
| GET | forms/form/{name} | 具名表單 | ✗ |
| GET | forms/session | session 表單 | ✗ |
| GET | forms/pluginConfig/{id} | plugin 設定表單 | ✗ |
| GET | forms/createContainer/{app} | container 建立表單 | ✗ |
| POST | /rest/form/preview | 表單預覽（不同 base） | ✗ |

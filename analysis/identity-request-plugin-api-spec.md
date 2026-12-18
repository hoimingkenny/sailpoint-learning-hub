# Identity Request Plugin — API 規格（簡化版）

> 狀態：Draft · 2026-12-18
> 目的：先用這 5 支 API 驗證「Identity Request 頁面的資料能不能拿得到」，驗證通過再談其他。
> 補充：表單類 work item（Form work item）另需一組 `/ui/rest/forms/*` 端點，完整契約見 §6。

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

### 1.4 表單類 work item 另需的端點

詳情頁的 Interactions 可能是 `workItemType = Form` 的 work item，使用者要在同一頁填完表單，請求才會繼續走完。這需要另一組端點（`/ui/rest/workItems/*` + `/ui/rest/forms/*` + `/ui/rest/electronicSignature/*`），完整契約見 §6。

---

## 2. 重點：這 5 支**就是原廠端點**，可以先用原生的

這 5 個 path 與 IIQ 9.0 既有端點完全一致（已用 javap 讀過 `@Path` 註解確認）。表單端點同理（見 §6.8）。所以有兩種做法：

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
| P9 | `GET /identityiq/ui/rest/workItems/{workItemId}` |
| P10 | `GET /identityiq/ui/rest/forms/workItem/{workItemId}` |
| P11 | `POST /identityiq/ui/rest/forms/postback`（body 帶 P10 回來的 formBeanClass / formBeanState / data） |
| P12 | `POST /identityiq/ui/rest/forms/validate`（body 同上 + formId + button） |
| P13 | `POST /identityiq/ui/rest/forms/dynamicAllowedValues` |

### 3.2 驗收點

- [ ] 5 支都能用一般使用者身分打通
- [ ] 打別人的 requestId 拿不到資料（403/404，不是 200）
- [ ] #2 的回應欄位記錄下來（看有沒有 description）
- [ ] colKey 換成另外兩組，回應欄位會跟著變
- [ ] filters 的實際格式確認
- [ ] 附件、email 提醒、角色詳情這類「點擊才打」的端點本次不驗證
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
| 1 | 原廠 `/ui/rest/*` 對一般使用者的授權規則 | 決定 React 頁能不能直接呼叫 |
| 2 | `filters` 的 wire 格式未定。已確認 `processForm` 只讀 start/limit/query/sort/dir/colKey/selected/excludedIds/selectAll 九個 key，`filters` 由另一條路徑帶入，需實測 |
| 3 | #2 回應列的 JSON key 名（由 UIConfig 的 dataIndex/property 決定） | 影響前端欄位對接 |
| 4 | item 有沒有 description | 決定要不要做方案 B |
| 5 | 頁面本身要不要 CSRF header | 影響 fetch 呼叫方式 |
| 6 | `identity` / `checkboxgroup` / `multiselect` 三種 type 是否真的會出現（原廠靠 Field 的 `xtype` 覆寫） | 決定 React 要不要補實作 |
| 7 | `/ui/rest/forms/workItem/{id}` 的實際授權邊界（`WorkItemAuthorizer`） | 決定詳情頁能不能直接內嵌表單 |
| 8 | `formBeanState` 送出時是否需要 CSRF header | 影響 POST 呼叫方式 |
| 9 | `allowedValues` 的實際 JSON 形狀 | 影響選項渲染 |
| 10 | 是否啟用 SAML 電子簽章 | 決定要不要做跳轉原廠頁的 fallback |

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

### 6.8 對方案 A / B 的影響

表單端點全部是原廠既有端點，**方案 A 仍然零 Java**。方案 B 只有在需要統一授權或補欄位時才需要。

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

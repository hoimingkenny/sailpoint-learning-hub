# Identity Request Plugin — 驗收計畫（Draft）

## 簡介（5 分鐘版）

**這份文件講什麼**：七層驗收計畫，從環境、API、畫面、授權、對拍到部署與效能。
**結論**：L0 環境或 L1 API 不過就全部停；共 94 個驗收項。
**你需要知道**：需要 3 組帳號加 1 個旁觀者、13 種測試資料；其中「含表單類 work item 的資料」最難準備。
**狀態**：權威文件；待執行。

> 狀態：Draft · 2026-12-18
> 對象：`/identityiq/identityRequest/identityRequest.jsf` 的 plugin 重製版（列表 + 詳情 + 表單類 work item）
> 依據：`analysis/identity-request-plugin-api-spec.md`
> 原則：每一項都要能產出「通過 / 不通過 / 阻塞」三種結論之一，並附上可重現的證據（URL、回應片段、截圖）。

---

## 0. 驗收分層

| 層 | 名稱 | 驗什麼 | 通過條件 | 建議時機 |
| --- | --- | --- | --- | --- |
| L0 | 環境前置 | plugin 能不能裝、測試資料齊不齊 | 清單全綠 | 最先 |
| L1 | API 契約 | 原廠端點能不能拿到資料、格式對不對 | 探測全通、欄位記錄完成 | 寫前端前 |
| L2 | 頁面行為 | React 頁的畫面與互動 | 情境全過 | 前端完成後 |
| L3 | 授權與資安 | 越權、CSRF、他人資料 | 該擋的都擋住 | 與 L2 並行 |
| L4 | 與原廠對拍 | 新舊頁結果一致 | 差異都有解釋 | L2 之後 |
| L5 | 部署與回歸 | 安裝 / 移除 / 升級不影響原廠 | 原廠頁仍正常 | 上線前 |
| L6 | 效能與分頁 | 大量資料、瀑布式請求 | 達到門檻 | 上線前 |

**阻斷規則**：L0 或 L1 不通過，後面全部不驗。L1 的授權項目不通過時，先停下來處理（見 `identity-request-expected-behaviour.md` §6）。

---

## 1. L0 環境前置

- [ ] 目標 IIQ 版本 ≥ 9.0，且已確認可上傳 plugin zip
- [ ] 具備可上傳 plugin 的帳號（系統管理員）
- [ ] 測試帳號至少 3 組：
  - A：一般使用者，有自己的 Identity Request
  - B：審批者，名下有 Approval work item 與 **Form work item**
  - C：系統管理員
- [ ] 測試資料至少涵蓋：
  - [ ] 一筆進行中的請求（`executionStatus = Executing`）
  - [ ] 一筆已完成且部分失敗（`completionStatus = Incomplete`）
  - [ ] 一筆已取消（`executionStatus = Terminated`）
  - [ ] 一筆含 Filtered items（`compilationStatus = Filtered`）
  - [ ] 一筆含 Provisioning items（`/changeItems` 有資料）
  - [ ] 一筆含 **表單類 work item**（`workItemType = Form`）
  - [ ] 一筆含 policy violations
  - [ ] 一筆密碼類請求（用 `uiIdentityRequestItemsPasswordColumns`）
  - [ ] 一筆身份類請求（用 `uiIdentityRequestItemsIdentityColumns`）
  - [ ] 一筆含附件的 item（`attachments[]` 非空、`canViewAttachments = true`）
  - [ ] 一筆含 `classificationNames` 的 item（測分類圖示與詳情對話框）
  - [ ] 一筆含 `approvalItemSummaries` 的 item（測留言對話框）
  - [ ] 一筆可取消的請求（測 `POST /cancel`）
- [ ] 已確認是否啟用 SAML 電子簽章（決定 L2.3 的簽章驗收範圍）
- [ ] 已確認測試環境是否會出現 `forceClassicApprovalUI = true`

---

## 2. L1 API 契約驗收

用已登入的瀏覽器 devtools，或帶 cookie 的 curl。每項記錄：URL、HTTP status、回應 JSON 片段。

### 2.1 列表

| # | 檢查 | 預期 |
| --- | --- | --- |
| 1 | `GET /ui/rest/identityRequests?limit=2` | 200，`{count, objects[]}` |
| 2 | `GET /ui/rest/identityRequests/filters` | 200，回 `ListFilterDTO[]`（不是 ListResult）；記錄 `property` / `label` / `multiValued` / `dataType` / `allowedValues` / `allowedOperations` / `attributes` / `standard` / `isDefault` / `additional` / `editable`（spec §7.6） |
| 3 | `GET /ui/rest/identityRequests/suggest?query=...` | 200 |
| 4 | `sort=[{"property":"name","direction":"ASC"}]` | 200，順序正確；`direction` 小寫時的行為要記錄 |
| 5 | `limit=99999` | 被 `WebUtil.getResultLimit()` 截斷，記錄實際上限 |
| 6 | 10 個 `@QueryParam` 逐一試（start / limit / query / sort / dir / colKey / groupBy / selected / excludedIds / selectAll） | 記錄哪些有效、哪些被忽略；**沒有 `filters` 參數**（spec §1.2） |
| 7 | `colKey=uiIdentityRequestCardColumns` | 200，欄位與其他 colKey 不同 |
| 8 | `GET ...?compilationStatus={"operation":"Equals","value":"Filtered"}` | 200，只回 Filtered；確認省略 `property` 欄位仍被接受（spec §1.2.4） |
| 9 | `GET ...?compilationStatus={"operation":"NotEquals","value":["Expansion"]}` | 200，不含 Expansion |
| 10 | `POST /ui/rest/sessionStorage`（`accessRequestSortOrder`） | 200；`GET` 讀回一致 |

### 2.2 詳情 5 支

| # | 檢查 | 預期 |
| --- | --- | --- |
| 1 | `GET /ui/rest/identityRequests/{id}` | 200，IdentityRequestDTO 18 個欄位齊全 |
| 2 | `GET .../items` | 200；`colKey` 換三組，欄位跟著變 |
| 3 | `GET .../items?compilationStatus={"operation":"Equals","value":"Filtered"}` | 200，只回 Filtered |
| 4 | `GET .../items?compilationStatus={"operation":"NotEquals","value":["Expansion"]}` | 200，不含 Expansion |
| 5 | `GET .../interactions` | 200；每列含 `workItemId` 與 `hasWorkItemAccess` |
| 6 | `GET .../messages` | 200；只有 `type` 與 `messageOrKey` 兩欄 |
| 7 | `GET .../changeItems?groupBy=provisioningEngine` | 200；預設每頁 5 筆 |
| 8 | filter 參數格式（spec §1.2.4） | 參數名 = property、值 = `FilterValue` JSON；確認 `property` 欄位省略時仍可用 |
| 9 | items 回應列的 JSON key | 記錄 `dataIndex` 與 `property` 誰勝出 |
| 10 | item row 欄位（spec §1.5） | 確認**沒有** `description`，但有 `displayableValue` / `requesterComments` / `attachments` / `attachmentConfigList` / `canViewAttachments` / `approvalItemSummaries` / `classificationNames` |

### 2.3 表單 12 支

| # | 檢查 | 預期 |
| --- | --- | --- |
| 1 | `GET /ui/rest/workItems/{workItemId}` | 200，含 `workItemType`；能分辨 `Form` 與 `Approval` |
| 2 | `GET /ui/rest/forms/workItem/{workItemId}` | 200，FormDTO 12 個欄位齊全 |
| 3 | 同上，但用**非 owner** 身分 | 403（`WorkItemAuthorizer`） |
| 4 | 記錄 FormDTO `items[].type` 的全部出現值 | 應只落在 14 種可渲染 type；若出現 `identity` / `checkboxgroup` / `multiselect` 要記錄 |
| 5 | `allowedValues` 的實際 JSON 形狀 | 記錄（前端預期 `[[id, displayName], ...]`） |
| 6 | `POST /ui/rest/forms/postback`（改一個 `postBack = true` 欄位） | 200，回傳整份重算後的 FormDTO |
| 7 | `POST /ui/rest/forms/validate`（故意缺必填） | 400，`{items:{name:msg}}` |
| 8 | `POST /ui/rest/forms/submit`（完整填寫） | 200，回 `WorkItemResult`；work item 狀態變為 Finished |
| 9 | `POST /ui/rest/forms/dynamicAllowedValues` | 200，`ListResult` |
| 10 | `POST /ui/rest/forms/suggest/object/{class}` | 200，`ListResult`；分頁參數有效 |
| 11 | `POST /ui/rest/forms/suggest/column/{class}/{column}` | 200 或 404，記錄結果 |
| 12 | `GET /ui/rest/electronicSignature/samlAuth` | 200，`{samlEnabled}` |
| 13 | `esigMeaning` 是否為空 | 空 → 不需簽章流程；非空 → 走 L2.3 簽章驗收 |
| 14 | POST 是否需要 CSRF header | 記錄不帶 header 的結果 |

### 2.4 其他原廠功能端點（spec §7）

| # | 檢查 | 預期 |
| --- | --- | --- |
| 1 | `GET /ui/rest/attachment/{id}` | 200，arraybuffer；`canViewAttachments = false` 時應被擋 |
| 2 | `GET /ui/rest/approvals/{approvalId}/items/{approvalItemId}/comments` | 200；id 來自 item row 的 `approvalItemSummaries[]` |
| 3 | `POST .../comments` body `{comment}` | 200；留言數 +1 |
| 4 | `GET .../items/{itemId}/roleDetails` | 200，RoleDetail；`item.role` 為 true 才有 |
| 5 | `GET .../items/{itemId}/roleDetails/{subRoleId}/hierarchy` | 200 |
| 6 | `GET .../items/{itemId}/managedAttributeDetails` | 200；`item.entitlement` / `hasManagedAttribute` 為 true 才有 |
| 7 | `GET .../items/{itemId}` | **404 / 405**（此端點不存在，spec §7.3） |
| 8 | `POST /ui/rest/identityRequests/{id}/cancel` body `{comments}` | 可取消時 200（`RequestResult`）；否則 403 |
| 9 | `GET .../email/{workItemId}/reminder` | 200，`EmailTemplateDTO` |
| 10 | `POST .../reminder/send` body `{emailTemplate}` | 200 |
| 11 | `GET /ui/rest/messageCatalog` | 200；enum message key 都查得到 |
| 12 | `GET /ui/rest/configuration/uiconfig/entries?key=uiIdentityRequestItemsColumns` | 200 |

### 2.5 plugin 聚合端點（混合方案，API 規格 §2.3）

| # | 檢查 | 預期 |
| --- | --- | --- |
| 1 | `GET /plugin/rest/identity-requests/{requestId}`（owner / 請求者身分） | 200，一次回傳詳情 5 段資料 |
| 2 | 同一筆 requestId，plugin 端點與原廠 5 支逐一比對 | status 與資料一致；不得多出或改變既有欄位語意 |
| 3 | **旁觀者**打 plugin 端點 | 403 / 404（不是 200）——證明原廠授權器有被委派執行 |
| 4 | 委派丟出的 `UnauthorizedAccessException` | 原樣轉成 403，沒有被 catch 成 200 |
| 5 | filter 參數（`compilationStatus` 等）轉發 | 行為與原廠端點相同（API 規格 §1.2.4） |
| 6 | user context | 回應的 locale / 顯示文字以**登入者**為準，不是系統帳號 |
| 7 | 未宣告授權註解的方法 | 拒絕（fail-closed） |

> 第 3、4、6 項任一不成立 → 停用 plugin 端點，退回純方案 A（前端直接打原廠 5 支）。

---

## 3. L2 頁面行為驗收

### 3.1 列表頁

- [ ] 列表、筆數、分頁正確；換頁不重複、不漏筆
- [ ] filter UI 完全由 `/filters` 驅動（`dataType` / `allowedOperations` / `allowedValues` / suggest `attributes`），不硬寫 filter 定義
- [ ] filter 參數以 property 名命名送出，值為 `FilterValue` JSON（spec §1.2.4）
- [ ] 9 個 filter 都能套用，結果與原廠頁一致
- [ ] 排序偏好寫入 `/ui/rest/sessionStorage`，重整後保留
- [ ] 關鍵字搜尋與 suggest 正常
- [ ] 排序：每個可排序欄位，正向 / 反向都正確
- [ ] 狀態值顯示為人看得懂的文字，不是原始列舉字串
- [ ] 空結果顯示空狀態，不顯示錯誤
- [ ] 載入中顯示 loading，不閃爍

### 3.2 詳情頁

- [ ] 進入詳情頁只靠 5 支 API 就能完整顯示（不額外打其他端點）
- [ ] 基本資料 12 個欄位都在
- [ ] 進度條五階段由 `executionStatus` + `state` + 日期推導，對應正確
- [ ] Request items / Filtered items 兩張表切換正確，Filtered items 視覺降權
- [ ] Provisioning items 依 `groupBy=provisioningEngine` 分組
- [ ] Interactions 顯示審批紀錄；`hasWorkItemAccess = false` 時「開啟」按鈕 disabled（不是隱藏）
- [ ] Messages 只顯示 `type` 與 `messageOrKey`；已解析文字或待翻譯 key 都要正確處理
- [ ] Policy violations 資料來自 #1 的 `policyViolations[]`
- [ ] 畫面沒有出現空的 Description 欄（item row 無 `description`，改用 `displayableValue` / `requesterComments`）
- [ ] item 的附件數量、操作細節、狀態標籤與原廠一致

### 3.3 表單類 work item

- [ ] 從 Interactions 點「開啟」→ 同一頁開啟表單（不跳轉原廠頁）
- [ ] 14 種欄位型別都能正確渲染（依 L1 實際出現的型別逐項截圖）
- [ ] section 的 `columns` / `columnSpan` 排版正確（12 欄網格）
- [ ] 必填欄位未填時，前端先擋下並顯示錯誤
- [ ] `postBack = true` 欄位改值後，連動欄位跟著更新，focus 不跑掉
- [ ] wizard 表單：上一頁 / 下一頁 / 圓點指示正確；下一步先驗證
- [ ] `refresh` 按鈕功能正確
- [ ] suggest / multisuggest：輸入即查、分頁、選取、清除
- [ ] `previousValue` 有值時正確顯示
- [ ] `readOnly = true` 的表單全部欄位 disabled，且不顯示送出按鈕
- [ ] 送出成功後：work item 狀態更新、請求進度正確前進
- [ ] 送出失敗：錯誤訊息依 `name` 回填到對應欄位，不是整頁錯誤
- [ ] 送出中鎖定按鈕，不重複送出
- [ ] `WorkItemResult.nextWorkItemId` 有值時，接著開啟下一個 work item
- [ ] 電子簽章：
  - [ ] 密碼式：對話框輸入帳密 → 驗證 → 送出成功
  - [ ] SAML 式：正確跳轉原廠頁完成簽章（若環境啟用）

### 3.4 狀態語意（前端衍生判斷）

原廠的 `isXxx()` 不在 REST 回應裡，前端必須自己推導。逐項對拍：

- [ ] `IdentityRequestItem`：`isApproved` / `isCanceled` / `isDenied`（Rejected｜Expired｜Returned）/ `isFailed` / `isComplete` / `isUnverifiable` / `isProvisioning`（Commited｜Retry）/ `isProvisioningPending`（未設定或 Pending）
- [ ] `IdentityRequest`：`isCanceled`（Terminated）/ `isComplete`（Completed）/ `isSuccess` / `isFailure` / `isPartialSuccess`（Incomplete）/ `isExecuting`
- [ ] 每個列舉值都有對應顯示文字，沒有漏網的 raw string

### 3.5 其他功能（附件 / 留言 / 詳情對話框 / 取消 / 提醒）

- [ ] 附件：`canViewAttachments = true` 才顯示；唯讀檢視（不可上傳 / 刪除）；下載走 `GET /ui/rest/attachment/{id}`
- [ ] 留言：從 item 列開啟對話框，讀取與新增都成功；`commentsRequiredOnApprovalDecision` 為 true 時強制留言
- [ ] 角色詳情：`item.role` 為 true 時可開；階層展開正常
- [ ] MA 詳情：`item.entitlement` / `hasManagedAttribute` 為 true 時可開
- [ ] 分類圖示：`classificationNames` 非空才顯示；點擊帶 `activeTab: Classifications`
- [ ] 取消請求：對話框可輸入 `comments`；成功後請求狀態變為 Terminated；不可取消時按鈕不顯示或 disabled
- [ ] Email 提醒：範本載入、編輯、寄出成功；`isWorkItemArchived` 時不顯示按鈕
- [ ] 多語系：enum 顯示文字走 `messageCatalog`，沒有漏網的 raw string

---

## 4. L3 授權與資安

- [ ] 帳號 A 存取帳號 B 的 `requestId` → 403 / 404，**不是** 200
- [ ] 列表只回自己看得到的請求
- [ ] `hasWorkItemAccess = false` 的 work item，API 層也拿不到（不只 UI 擋）
- [ ] 表單端點對非 owner 回 403
- [ ] 沒有在 URL 或 log 暴露憑證；電子簽章密碼不進 query string、不寫 log
- [ ] 使用者可控文字都正確跳脫：`messageOrKey` / `fieldLabel` / `helpText` / `previousValue`
- [ ] `contentIsEscaped` 的欄位處理正確
- [ ] plugin 聚合端點對旁觀者回 403 / 404（不是 200）
- [ ] plugin 聚合端點的授權結果與原廠 5 支端點逐一相同（不得比原廠寬）
- [ ] plugin resource 的每個方法都有授權註解（沒標註 = 拒絕，不得漏標）
- [ ] 移除 plugin 後，看不到任何殘留 script 或樣式

---

## 5. L4 與原廠頁對拍

同一筆請求，新舊頁並排比較：

- [ ] 列表：筆數、順序、欄位值一致
- [ ] 詳情：基本資料、items、provisioning、interactions、messages 一致
- [ ] 狀態文字一致（文案可以不同，語意必須相同）
- [ ] 表單：欄位數量、必填、選項、送出結果一致
- [ ] 每一項差異都記錄並有結論（可接受 / 要修 / 原廠 bug）

---

## 6. L5 plugin 部署與回歸

- [ ] plugin zip 可安裝，無錯誤訊息
- [ ] `fullPage` 頁面可從選單進入
- [ ] `snippets` 導向：舊 URL（含 hash）正確導到 plugin 頁，且 hash 保留
- [ ] `include/plugins.xhtml` 注入的 `<script defer>` 與 `<link rel=stylesheet>` 不影響原廠其他頁面
- [ ] `rightRequired` 正確：沒有權限的帳號看不到入口
- [ ] `minSystemVersion` 設為 9.0
- [ ] 停用 / 移除 plugin 後，原廠 `identityRequest.jsf` 完全正常
- [ ] 覆蓋安裝新版本成功，無殘留舊檔
- [ ] 瀏覽器相容：Chrome / Edge / Safari 最新版

---

## 7. L6 效能與分頁

- [ ] 大量資料下，換頁 / 排序 / filter 的回應時間記錄下來
- [ ] 詳情頁 5 支 API 平行發出，不形成瀑布式請求
- [ ] `limit` 被伺服器截斷時，前端分頁計算正確（不顯示不存在的頁數）
- [ ] 沒有 `total` 欄位時，分頁邏輯用 `count` 且正確
- [ ] 大型表單（> 50 欄位）渲染不卡頓

> 效能門檻的具體數字尚未訂定，目前只記錄不判定（見 §10）。

---

## 8. 明確不驗收

- 附件**上傳 / 刪除 / 改描述**（詳情頁原廠為唯讀；端點見 spec §7.1）
- 附件匯出（`GET /ui/rest/export/attachment`）
- CAM 相關子資源（`cam/group`、`cam/scope`、`cam/service`）
- 列表頁批次選取（`selected` / `excludedIds` / `selectAll`）
- 憑證（certification）相關流程
- 行動版適配

---

## 9. 驗收紀錄表（模板）

| 層 | 項目 | 結果 | 證據 | 備註 |
| --- | --- | --- | --- | --- |
| L1 | 2.2 #1 | 通過 / 不通過 / 阻塞 | URL + 回應片段 | |
| L2 | 3.3 postBack | | 截圖 | |

---

## 10. 待確認事項

| # | 項目 | 影響 |
| --- | --- | --- |
| 1 | 是否啟用 SAML 電子簽章 | 決定 L2.3 簽章驗收範圍 |
| 2 | `forceClassicApprovalUI` 是否會出現 | 決定 fallback 驗收項目 |
| 3 | `identity` / `checkboxgroup` / `multiselect` 是否出現 | 決定要不要補實作 |
| 4 | filter 值省略 `property` 欄位時伺服器是否接受 | 決定 filter 參數組法 |
| 5 | `/rest/attachment` 上傳是否需要 CSRF header、`attachmentContext` 格式 | 決定附件上傳要不要做 |
| 6 | `<snippets>` 內部元素名 | 決定導向機制怎麼寫 |
| 7 | 效能門檻的具體數字 | 目前只記錄不判定 |
| 8 | plugin 端點委派原廠 resource 是否拿得到資料 | 決定混合方案成立與否（API 規格 §2.4） |
| 9 | 委派時原廠授權器是否真的執行 | 不成立就退回純方案 A |
| 10 | 手動 `new` 的原廠 resource 是否繼承正確 user context / locale / sessionStorage | 決定聚合端點能不能用 |

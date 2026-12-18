# IdentityIQ 9.0 — Plugin 可重用的 Native 端點與方法

## 簡介（5 分鐘版）

**這份文件講什麼**：plugin 開發時可以直接重用的原廠 REST resource、service 層方法、授權器與 DTO，全部用 javap 對 9.0 的 `identityiq.jar` 驗證過簽章。
**結論**：重用有三種層級——前端直接打原廠端點、plugin 內**委派**原廠 resource（授權自動帶到）、plugin 直接呼叫 service 層（L2，**授權要自己做**）。
**你需要知道**：只有 9 個 resource 有接受 `BaseResource` 的建構子可以委派；列表、附件、表單、電子簽章這幾支只有無參數建構子，**不能委派**。
**狀態**：現行參考；全部簽章已驗證，授權行為仍需實例確認。

> 驗證方式：`javap -p` / `javap -v` 讀 `~/Downloads/identityiq-9/identityiq.war` 內 `WEB-INF/lib/identityiq.jar` 的 class 檔。
> 適用對象：在 plugin JAR 裡寫 `extends BasePluginResource` 的自訂 REST resource。
> 9.0 是 Jakarta EE，import 一律 `jakarta.*`（8.5 是 `javax.*`，兩者不可混用）。

---

## 0. 三種重用方式與風險

| 方式 | 做法 | 授權 | 風險 |
| --- | --- | --- | --- |
| **A. 前端直接打** | React 呼叫 `/ui/rest/*` | 原廠授權器 | 最低；缺點是多次請求 |
| **B. plugin 委派**（建議） | `new 原廠Resource(this, ...)` 再呼叫方法 | **原廠方法內部自己呼叫 `authorize()`**，自動帶到 | 低；依賴原廠建構子簽章 |
| **C. plugin 呼叫 service 層**（L2） | `new IdentityRequestService(ctx, request).getDto(userContext)` | **不會自動授權**，必須自己呼叫授權器 | 中；service 層是內部 API，升級可能變 |

**結論**：能用 B 就不要用 C。C 的唯一好處是可以做原廠做不到的聚合或跨物件查詢。

---

## 1. 可委派的原廠 resource（方式 B）

以下建構子都接受 `BaseResource`（`BasePluginResource` 繼承 `BaseListResource` → `BaseResource`，可直接當 parent 傳入）。委派後原廠 resource 會繼承 `context` / `request` / `headers` / `uriInfo`，並從 `uriInfo` 解析分頁、排序、`colKey` 與 filter 參數。

### 1.1 Identity Request

| Class | 建構子 | 可呼叫方法 | 對應端點 | 方法內授權 |
| --- | --- | --- | --- | --- |
| `IdentityRequestResource` | `(BaseResource, String requestId)` | `getIdentityRequest()` | `GET /ui/rest/identityRequests/{requestId}` | `IdentityRequestAccessAuthorizer` |
| 同上 | 同上 | `cancelRequest(Map)` | `POST .../{requestId}/cancel` | `IdentityRequestCancelAuthorizer` + `LcmEnabledAuthorizer` |
| 同上 | 同上 | `getInteractions(sort, start, limit)` | `GET .../{requestId}/interactions` | `IdentityRequestAccessAuthorizer` |
| 同上 | 同上 | `getMessages(sort, start, limit)` | `GET .../{requestId}/messages` | `IdentityRequestAccessAuthorizer` |
| 同上 | 同上 | `getIdentityRequestItemListResource()` | `.../{requestId}/items` | `IdentityRequestAccessAuthorizer` |
| 同上 | 同上 | `getIdentityRequestChangeItemListResource()` | `.../{requestId}/changeItems` | `IdentityRequestAccessAuthorizer` |
| 同上 | 同上 | `getEmailResource()` | `.../{requestId}/email` | 待確認 |
| `IdentityRequestItemListResource` | `(IdentityRequest, BaseResource)` | `getItems()` | `GET .../{requestId}/items` | `IdentityRequestAccessAuthorizer` |
| 同上 | 同上 | `getIdentityRequestItemResource(itemId)` | `.../items/{itemId}` | `IdentityRequestItemAccessAuthorizer(String, String)` |
| `IdentityRequestChangeItemListResource` | `(IdentityRequest, BaseResource)` | `getChangeItems()` | `GET .../{requestId}/changeItems` | `IdentityRequestAccessAuthorizer` |
| `IdentityRequestItemResource` | `(BaseResource, String itemId)` | `getRoleDetails()` / `getManagedAttributeDetails()` | `.../items/{itemId}/roleDetails`、`.../managedAttributeDetails` | 待確認 |
| `IdentityRequestEmailResource` | `(BaseResource, String requestId)` | `getWorkItemReminderEmailResource(workItemId)` | `.../email/{workItemId}/reminder` | 待確認 |

**參數順序注意**：`getInteractions` 與 `getMessages` 是 **(sort, start, limit)**，三個都是 `String`，順序寫反會拿到錯的結果。

**filter 注意**：`getItems()` / `getChangeItems()` 內部會呼叫 `getOtherQueryParams()` + `setFilters(...)`，用繼承的 `uriInfo` 重算 filters → **外部無法覆寫 filter**，一次呼叫只有一種 filter。

### 1.2 Work Item 與審批

| Class | 建構子 | 可呼叫方法 | 對應端點 |
| --- | --- | --- | --- |
| `WorkItemResource` | `(BaseResource)`、`(String workItemId, BaseResource)`、`(String, BaseResource, WorkItemService)` | `getWorkItem()`、`forward(Map)`、`deleteWorkItem()`、`getPolicyViolationDetails(policyName, ruleName)`、`getViolationReviews()`、`getWorkItemIdentityDetails()`、`getWorkItemHistory()`、`getRoleDetails(itemId)`、`getManagedAttributeDetails(itemId)` | `/ui/rest/workItems/{workItemId}` 及其子路徑 |
| `ApprovalWorkItemResource` | `(String, BaseResource)` | `getApproval()`、`getApprovalItemListResource()`、`complete(Map)`、`approveAllItems(Map)`、`rejectAllItems(Map)`、`getComments()`、`addComment(Map)`、`patch(Map)`、`assign(Map)` | `/ui/rest/approvals/{id}` 及其子路徑（class 層 `@Path` 本次未擷取，以 API 規格 §7.2 為準） |
| `ApprovalItemListResource` | `(String, BaseResource)` | 項目清單 | `.../approvals/{id}/items` |
| `ApprovalItemResource` | `(BaseResource, String, String)` | `approveItem(Map)`、`rejectItem(Map)`、`undoItem()`、`getTargetAccounts()`、`getItemComments()`、`addItemComment(Map)`、`getSimpleEntitlements()`、`getRoleDetails()`、`getManagedAttributeDetails()` | `.../approvals/{id}/items/{itemId}` 及其子路徑 |

### 1.3 其他可委派

| Class | 建構子 | 可呼叫方法 |
| --- | --- | --- |
| `BaseFormResource` | `(BaseResource)` | `getSessionForm()`、`postBack(Map, Map)`、`getDynamicAllowedValues(Map)`、`submit(Map)`、`validate(Map)`、`getSuggestResource()` |
| `SuggestResource` | `(BaseResource)`、`(BaseResource, SuggestAuthorizerContext)`、`(BaseResource, SuggestAuthorizerContext, boolean)`、`(BaseResource, SuggestAuthorizerContext, SuggestResultConverter)` | `getSuggestViaHttpGet(String)`、`getSuggestViaHttpPost(String, Map)`、`getColumnSuggestViaHttpGet(String, String)`、`getIdentityAttributes()`、`getOperators()` 等 |
| `BaseEmailResource` | `(EmailResourceContext, BaseResource)` | `getTemplate()`、`sendEmail(Map)` |

---

## 2. 不能委派的 resource（只有無參數建構子）

以下 class 沒有接受 `BaseResource` 的建構子，**plugin 無法用委派方式重用**；只能由前端直接打原廠端點，或自己重做邏輯。

| Class | 端點 | 影響 |
| --- | --- | --- |
| `IdentityRequestListResource` | `GET /ui/rest/identityRequests`（列表）、`/filters`、`/suggest` | 列表無法委派；它本來也只掛 `AllowAllAuthorizer` + `LcmEnabledAuthorizer`，不做物件過濾 |
| `FormResource` | `/ui/rest/forms/form/{name}`、`workItem/{id}`、`pluginConfig/{id}`、`createContainer/{app}` | 表單取得無法委派（與現行決策一致：表單走原廠端點） |
| `WorkItemListResource` | `/ui/rest/workItems`（列表、`count`、`session`、`filters`、`filterValues`） | work item 列表無法委派 |
| `AttachmentResource` | `/rest/attachment`（GET / POST / PATCH / DELETE） | 附件無法委派 |
| `ElectronicSignatureResource` | `/ui/rest/electronicSignature`（`check`、`samlAuth`、`esigSamlInfo`、`forceAuth`） | 電子簽章無法委派 |

---

## 3. 可直接呼叫的原廠端點（方式 A）

以下路徑由 class 的 `@Path` / `@GET` / `@POST` 註解驗證（`/ui/rest` 與 `/rest/attachment` 由 `web.xml` 的 servlet mapping 確認）。

### 3.1 Identity Requests

| Method | Path | 對應方法 |
| --- | --- | --- |
| GET | `/ui/rest/identityRequests` | `IdentityRequestListResource.getIdentityRequests()` |
| GET | `/ui/rest/identityRequests/filters` | `getIdentityRequestFilters()` → `List<ListFilterDTO>` |
| — | `/ui/rest/identityRequests/suggest` | `getSuggestResource()` |
| GET | `/ui/rest/identityRequests/{requestId}` | `getIdentityRequest()` → `IdentityRequestDTO` |
| POST | `/ui/rest/identityRequests/{requestId}/cancel` | `cancelRequest(Map)` → `RequestResult` |
| GET | `.../{requestId}/items` | `getItems()` → `ListResult` |
| GET | `.../{requestId}/items/{itemId}/roleDetails` | `IdentityRequestItemResource.getRoleDetails()` |
| GET | `.../{requestId}/items/{itemId}/managedAttributeDetails` | `getManagedAttributeDetails()` |
| GET | `.../{requestId}/changeItems` | `getChangeItems()` |
| GET | `.../{requestId}/interactions` | `getInteractions(sort, start, limit)` |
| GET | `.../{requestId}/messages` | `getMessages(sort, start, limit)` |
| — | `.../{requestId}/email/{workItemId}/reminder` | `getWorkItemReminderEmailResource(workItemId)` |

> **`GET .../items/{itemId}` 本身不存在** —— `IdentityRequestItemResource` 只有 `roleDetails` 與 `managedAttributeDetails` 兩個子 resource。

### 3.2 Forms

| Method | Path | 對應方法 |
| --- | --- | --- |
| GET | `/ui/rest/forms/form/{name}` | `getSimpleForm(name)` |
| GET | `/ui/rest/forms/workItem/{id}` | `getWorkItemForm(id)` |
| GET | `/ui/rest/forms/pluginConfig/{id}` | `getPluginConfigForm(id)` |
| GET | `/ui/rest/forms/createContainer/{app}` | `getContainerConfigForm(app)` |
| GET | `/ui/rest/forms/session` | `getSessionForm()` |
| POST | `/ui/rest/forms/postback` | `postBack(Map, Map)` |
| POST | `/ui/rest/forms/dynamicAllowedValues` | `getDynamicAllowedValues(Map)` |
| POST | `/ui/rest/forms/submit` | `submit(Map)` |
| POST | `/ui/rest/forms/validate` | `validate(Map)` |
| — | `/ui/rest/forms/suggest` | `getSuggestResource()` |

### 3.3 Work Items

| Method | Path | 對應方法 |
| --- | --- | --- |
| GET / POST | `/ui/rest/workItems` | `getWorkItems(List<WorkItem.Type>)` / `getWorkItemsPost(Map)` |
| GET / POST | `/ui/rest/workItems/count` | `countWorkItems(...)` / `countWorkItemsPost(Map)` |
| GET | `/ui/rest/workItems/session` | `getWorkItemFromSession()` |
| GET | `/ui/rest/workItems/filters` | `getFilterList()` |
| GET | `/ui/rest/workItems/filterValues` | `getFilterValues()` |
| GET | `/ui/rest/workItems/{workItemId}` | `getWorkItem()` → `WorkItemDTO` |
| POST | `/ui/rest/workItems/{workItemId}/forward` | `forward(Map)` |
| DELETE | `/ui/rest/workItems/{workItemId}` | `deleteWorkItem()` |
| GET | `.../{workItemId}/violations/{policyName}/{ruleName}` | `getPolicyViolationDetails(...)` |
| GET | `.../{workItemId}/violationReviews` | `getViolationReviews()` |
| GET | `.../{workItemId}/identityDetails` | `getWorkItemIdentityDetails()` |
| GET | `.../{workItemId}/ownerHistory` | `getWorkItemHistory()` |
| — | `.../{workItemId}/item/{itemId}/roleDetails` | `getRoleDetails(itemId)` |
| — | `.../{workItemId}/item/{itemId}/managedAttributeDetails` | `getManagedAttributeDetails(itemId)` |

### 3.4 其他

| Method | Path | 對應方法 |
| --- | --- | --- |
| POST | `/ui/rest/electronicSignature/check` | `checkSignature(Map)` |
| GET | `/ui/rest/electronicSignature/samlAuth` | `isSamlAuth()` |
| POST | `/ui/rest/electronicSignature/esigSamlInfo` | `getEsigSamlInfo()` |
| POST | `/ui/rest/electronicSignature/forceAuth` | `forceAuth(Map)` |
| GET | `/ui/rest/messageCatalog?lang=` | `getMessageCatalog(lang)` |
| GET | `/rest/attachment/{attachmentId}` | `getFile(attachmentId)` |
| POST | `/rest/attachment` | `uploadFile(InputStream, FormDataMultiPart)` |
| PATCH | `/rest/attachment/{attachmentId}` | `setFileDescription(attachmentId, Map)` |
| DELETE | `/rest/attachment/{attachmentId}` | `removeFile(attachmentId)` |

> 審批留言（`/ui/rest/approvals/{id}/comments`、`.../items/{itemId}/comments`）的 class 層 `@Path` 本次未擷取，路徑以 `identity-request-plugin-api-spec.md` §7.2 為準。

---

## 4. Service 層（L2，方式 C）

> **授權警告**：service 層**不會**自動授權。原廠是在 REST resource 方法內呼叫 `authorize(...)`。直接呼叫 service 必須自己先呼叫授權器（§5），否則就是越權。

### 4.1 `IdentityRequestService`

建構子：`(SailPointContext, IdentityRequest)`

```
getDto(UserContext) -> IdentityRequestDTO
getMessages(UserContext, String, int, int) -> ListResult
getInteractions(UserContext, String, int, int) -> ListResult
getApprovalSummaryList() -> List<WorkflowSummary.ApprovalSummary>
checkApprovalSummaries(List) -> void
getWorkflowInteractions() -> List<WorkflowSummary.ApprovalSummary>
findIdentityRequestItem(ApprovalItem) -> IdentityRequestItem
findIdentityRequestItemById(String) -> IdentityRequestItem
findIdentityRequestItemByValue(String) -> IdentityRequestItem
findIdentityRequestItemByAssignmentIdAndValue(String, String) -> IdentityRequestItem
getTargetAccounts(ApprovalItem, Identity) -> List<TargetAccountDTO>
getTargetAccounts(IdentityRequestItem, Identity) -> List<TargetAccountDTO>
getAssignmentNote(ApprovalItem, Identity) -> String
getAssignmentNote(IdentityRequestItem, String) -> String
cancelWorkflow(UserContext, String) -> RequestResult
```

### 4.2 清單型 service

| Class | 建構子 | 方法 |
| --- | --- | --- |
| `IdentityRequestListService` | `(UserContext, BaseListServiceContext, ListServiceColumnSelector)` | `getIdentityRequests() -> ListResult` |
| `IdentityRequestItemListService` | `(UserContext, BaseListServiceContext, IdentityRequestItemListColumnSelector)` | `getIdentityRequestItems(IdentityRequest, boolean)`、`getIdentityRequestChangeItems(IdentityRequest)` |
| `IdentityRequestItemService` | `(SailPointContext, IdentityRequestItem)` | `isRole()`、`isEntitlement()`、`hasManagedAttribute()`、`getAccessRole() -> Bundle`、`getDisplayableValue()`、`getAssignmentId()` |
| `BaseListService<SC>` | `(SailPointContext, SC, ListServiceColumnSelector)` | `getResults(...)`、`countResults(...)`、`convertRow(...)`、`getColumnValue(...)`、`trimAndSortResults(...)`、`exportToCSV(...)`、`protected authorize(Authorizer...)` |

`IdentityRequestItemListService` 的欄位常數：`COL_ID`、`COL_COMPILATION_STATUS`、`COL_APPROVAL_STATE`、`COL_PROVISIONING_STATE`、`COL_PROVISIONING_ENGINE`、`ATTR_ASSIGNED_ROLES`、`ATTR_DETECTED_ROLES`。

### 4.3 清單參數介面

```
interface BaseListServiceContext extends UserContext {
  int getStart();  int getLimit();  String getQuery();
  List<Sorter> getSorters(List<ColumnConfig>);  String getGroupBy();  List<Filter> getFilters();
}

interface ListServiceColumnSelector {
  List<String> getProjectionColumns();  List<ColumnConfig> getColumns();  String getColumnsKey();
}
```

### 4.4 Filter 定義

| Class | 方法 |
| --- | --- |
| `IdentityRequestListFilterContext` | `getDefaultFilters(SailPointContext, Locale) -> List<ListFilterDTO>` |
| `IdentityRequestItemListFilterContext` | 同上；常數 `COMPILATION_STATUS_PROPERTY`、`APPROVAL_STATE_PROPERTY` |

### 4.5 `ListResult`

```
ListResult(List, int)   ListResult(Map)   static getInstance()
getObjects() -> List    setObjects(List)    addObjects(List)
getCount() -> int       mergeListResult(ListResult)
toMap() -> Map          fromMap(Map)
```

---

## 5. 授權器（可自己呼叫）

全部實作 `sailpoint.authorization.Authorizer`，方法為 `authorize(UserContext)`，不通過時丟 `sailpoint.authorization.UnauthorizedAccessException`。

| Class | 建構子 / 靜態方法 | 用途 |
| --- | --- | --- |
| `IdentityRequestAccessAuthorizer` | `(IdentityRequest)` | 能否看這筆請求（詳情 / items / changeItems / interactions / messages） |
| `IdentityRequestCancelAuthorizer` | `(IdentityRequest)`；`static isAuthorized(IdentityRequest, UserContext)` | 能否取消 |
| `IdentityRequestItemAccessAuthorizer` | `(String, String)` | 能否看單一 item 的詳情 |
| `IdentityRequestWorkItemAccessAuthorizer` | `(String, String)` | 能否看 work item 相關內容 |
| `WorkItemAuthorizer` | `(WorkItem)`、`(WorkItem, boolean)`；`static isAuthorized(WorkItem, UserContext, boolean)` | work item 存取（含表單） |
| `LcmEnabledAuthorizer` | `()` | LCM 是否啟用 |
| `AllowAllAuthorizer` | `()` | 不擋（**只在端點層級使用，不要拿來放寬物件授權**） |

呼叫方式：在 `BasePluginResource` 內用 `authorize(new IdentityRequestAccessAuthorizer(request))`（protected），或 `isAuthorized(...)` 做條件判斷。

---

## 6. DTO 欄位

### 6.1 `IdentityRequestDTO`（建構子 `(IdentityRequest)`）

`type` · `targetDisplayName` · `requesterDisplayName` · `requestId` · `priority` · `executionStatus` · `endDate` · `items` · `id` · `createdDate` · `cancelable` · `terminatedDate` · `externalTicketId` · `state` · `completionStatus` · `verificationDate` · `policyViolations` · `interactions` · `getItemDTO(String)`

### 6.2 `IdentityRequestItemDTO`（建構子 `(IdentityRequestItem)` 或 `(Map, List<ColumnConfig>)`）

`operation` · `applicationName` · `role` · `accountName` · `approvalState` · `provisioningState` · `name` · `value` · `entitlement` · `hasManagedAttribute` · `approvalItemSummaries` · `displayableValue` · `displayableAccountName` · `instance` · `startDate` · `endDate` · `requesterComments` · `provisioningEngine` · `retries` · `compilationStatus` · `provisioningRequestId` · `attachmentConfigList` · `attachments` · `classificationNames` · `assignmentId` · `canViewAttachments`

> **沒有 `description`**。要顯示描述得走 `roleDetails` / `managedAttributeDetails`，或用 `displayableValue` / `requesterComments`。

### 6.3 `ApprovalSummaryDTO`

`workItemId` · `ownerDisplayName` · `comments` · `openDate` · `completeDate` · `status` · `approvalItemCount` · `description` · `workItemArchiveId` · `hasWorkItemAccess` · `workItemName`

---

## 7. Base 類別可用方法

### 7.1 `BaseResource`（`BasePluginResource` 的祖先）

| 類別 | 成員 |
| --- | --- |
| 受保護欄位 | `request`（`HttpServletRequest`）、`headers`（`HttpHeaders`）、`uriInfo`（`UriInfo`）、`authnUsername`、`authnPassword` |
| 建構子 | `BaseResource()`、`BaseResource(BaseResource)`（複製 context / handler / request / headers / uriInfo / 憑證 / preAuth） |
| 環境 | `getContext()`、`getContext(Class)`、`getRequest()`、`getSession()`、`getLocale()`、`getUserTimeZone()`、`localize(String, Object...)` |
| 使用者 | `getLoggedInUser()`、`getLoggedInUserName()`、`getLoggedInUserCapabilities()`、`getLoggedInUserRights()`、`getLoggedInUserDynamicScopeNames()` |
| 範圍 | `isObjectInUserScope(SailPointObject)`、`isObjectInUserScope(String, Class)`、`isScopingEnabled()` |
| 授權 | `protected authorize(Authorizer...)`、`protected isAuthorized(Authorizer...)` |
| 其他 | `decodeRestUriComponent(String[, boolean])`、`getQueryParamMap()`、`getMatchedUri()`、`throwWebApplicationException(String)`、`createListResult(...)`、`makeJsonSafeKeys(...)`、`parseDateRange(...)`、`getNotary()`、`getSignature(Map)` |

### 7.2 `BaseListResource`

| 類別 | 成員 |
| --- | --- |
| 參數常數 | `PARAM_START` `PARAM_LIMIT` `PARAM_QUERY` `PARAM_SORT` `PARAM_DIR` `PARAM_COL_KEY` `PARAM_GROUP_BY` `PARAM_SELECTED` `PARAM_EXCLUDED_IDS` `PARAM_SELECT_ALL`，以及 `STANDARD_PARAMS`（這 10 個就是全部的標準參數，**沒有 `filters`**） |
| 受保護狀態 | `start` `limit` `query` `sortBy` `sortDirection` `colKey` `groupBy` `selectedIds` `excludedIds` `selectAll` `filters` `exclude` |
| 建構子 | `BaseListResource()`、`(BaseResource)`、`(BaseResource, boolean)` |
| 生命週期 | `init()`、`processForm(MultivaluedMap)`、`getOtherQueryParams()` |
| 查詢 | `getQueryOptions()`、`getSelectionQuery()`、`getSorters(List<ColumnConfig>)`、`countResults(...)`、`getResults(...)`、`getRawResults(...)`、`getListResult(...)`、`getListResultFromObjects(...)` |
| 欄位 | `getColumns(String)`、`getProjectionColumns(String)`、`convertRow(...)`、`convertObject(...)`、`objectToMap(...)`、`calculateColumn(...)`、`trimAndSortResults(...)` |
| getter / setter | `start` `limit` `query` `sortBy` `sortDirection` `colKey` `groupBy` `selectedIds` `excludedIds` `selectAll` `filters` 全部都有 |

### 7.3 `BasePluginResource`

```
BasePluginResource()
protected BasePluginResource(BaseResource)
public abstract String getPluginName();          // 必須實作
public Connection getConnection();               // plugin 自己的資料庫，不是 IIQ 的
protected void authorize(Authorizer...);
protected PreparedStatement prepareStatement(Connection, String, Object...);
```

---

## 8. Plugin 基礎設施

### 8.1 Plugin REST 授權

| 項目 | 內容 |
| --- | --- |
| 入口 | `PluginResourceUtil.authorizeEndpoint(Identity, Class, Method)`（由 `PluginAuthorizationFilter` 呼叫） |
| 註解（`sailpoint.rest.plugin`） | `@AllowAll`、`@RequiredRight(String)`、`@SystemAdmin`、`@Deferred` |
| 預設行為 | **fail-closed**：方法沒有授權註解就拒絕 |
| 例外映射 | **`sailpoint/rest/plugin/` 內沒有任何 exception mapper**；`UnauthorizedAccessExceptionMapper` 在 `sailpoint/rest/ui/jaxrs/` 只服務 `/ui/rest` → plugin 端點要自己把 `UnauthorizedAccessException` 轉成 403 |
| 註冊 | `SailPointPluginRestApplication` 讀 `Plugin.getResourceClassNames()` 後 `registerClasses()`；有 `reload()` / `reload(Plugin)` |
| 路徑 | `/plugin/rest/*` → Jersey `ServletContainer`；`/plugin/*` → `PluginServlet`（靜態檔） |

### 8.2 `PluginContext`（`BasePluginResource` 已實作）

```
getPluginName() -> String
getConnection() -> Connection
getSettingString(String) -> String
getSettingMultiString(String) -> List<String>
getSettingBool(String) -> boolean
getSettingInt(String) -> int
getSettingLong(String) -> long
getSettingObject(SailPointContext, String) -> SailPointObject
getSettingMultiObject(SailPointContext, String) -> List<SailPointObject>
getSettingSecret(SailPointContext, String) -> String
```

### 8.3 manifest 可用 key（從 `sailpoint.object.Plugin` 的 constant pool 取出）

`fullPage` · `snippets` · `resourceClassNames` · `restResources` · `scriptPackageNames` · `scriptPackages` · `settings` · `settingsForm` · `settingsPage` · `minSystemVersion` · `maxSystemVersion` · `minUpgradableVersion` · `rightRequired` · `policyExecutorClassNames` · `serviceExecutorClassNames` · `taskExecutorClassNames` · `recommenderClassNames` · `displayName` · `version` · `disabled`

> `resourceClassNames` 與 `restResources` 兩個字串都出現在 class 裡，**實際 manifest 該用哪一個、元素名與巢狀層級為何，仍需實例驗證**（jar 內沒有 DTD）。

### 8.4 Snippet 與 FullPage

| Class | 屬性 |
| --- | --- |
| `sailpoint.plugin.Snippet` | `regexPattern` · `rightRequired` · `scripts`（`List<String>`）· `styleSheets`（`List<String>`） |
| `sailpoint.plugin.FullPage` | `title` |

### 8.5 `PluginsUtil`（靜態工具）

`instantiate(...)` · `instantiateWithException(...)` · `getPluginFileUrl(pluginName, file)` · `getPluginFileIncludeUrl(...)` · `getNameAndFileFromUrl(...)` · `isAuthorizedForContent(...)` · `isPluginValidForSystemVersion(Plugin, String)` · `isVersionGreaterThanOrEqual(...)` · `isVersionLessThanOrEqual(...)` · `audit(...)` · `isRestrictedPackage(String)`

---

## 9. 限制與注意事項

1. **service 層不會自動授權** —— 用 L2 必須自己呼叫授權器（§5）
2. **只有 9 個 resource 可委派** —— 列表、表單、附件、電子簽章、work item 列表都是無參數建構子
3. **filter 無法覆寫** —— `getItems()` 會用繼承的 `uriInfo` 重算 filters
4. **`colKey` 必須在建立前存在** —— `IdentityRequestItemListResource` 建構時就建立 column selector
5. **item 沒有 `description`** —— 只有 `displayableValue` / `requesterComments` / `name` / `value`
6. **plugin 套件沒有 exception mapper** —— 403 要自己轉
7. **service 層是內部 API** —— 升級可能改簽章，manifest 設 `minSystemVersion` / `maxSystemVersion`
8. **classloader 隔離** —— plugin 類由 plugin classloader 載入，non-public 類不保證可存取
9. **`getConnection()` 是 plugin 專用資料庫** —— 不要拿來存 IdentityIQ 資料
10. **9.0 是 Jakarta EE** —— `jakarta.*`；8.5 是 `javax.*`，不可混用

---

## 10. 與現有文件的關係

| 文件 | 關係 |
| --- | --- |
| `identity-request-plugin-api-spec.md` | 端點契約與混合方案決策；本文件補上「哪些可以委派、怎麼委派」 |
| `identity-request-expected-behaviour.md` | 授權預期行為；本文件 §5 列出可自行呼叫的授權器 |
| `identity-request-plugin-endpoint-implementation-plan.md` | 實作與測試計畫；本文件是它的簽章來源 |
| `plugin-callable-api-reference.md` | **已被本文件取代**（該份是早期 L2 觀點，且未區分可委派與不可委派） |
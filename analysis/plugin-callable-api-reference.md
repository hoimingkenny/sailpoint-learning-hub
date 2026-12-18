# Plugin 可呼叫的原廠 API 清單（歷史 L2 用，現為混合方案的參考）

## 簡介（5 分鐘版）

**這份文件講什麼**：從 bytecode 驗證過的原廠 class 簽章清單。
**結論**：簽章清單仍有效；但「自己呼叫 service 層」的做法已不採用，改為委派原廠 resource。
**你需要知道**：§0 列的三個委派建構子是現行做法會用到的。
**狀態**：部分取代，作為參考資料。

> ⚠️ **狀態：已被取代（2026-12-18）**
> 本文件已由 `iiq90-plugin-reusable-api-reference.md` 取代（該份同樣以 9.0 驗證，並區分可委派與不可委派的 resource）。以下內容保留作歷史紀錄。
>
> ⚠️ **狀態：部分已被取代（2026-12-18）**
> **§2、§5「自己呼叫 `sailpoint.service.identityrequest.*` service 層」的做法已不採用**——混合方案的 plugin 端點必須**委派原廠 REST resource**，讓原廠授權器照跑（`identity-request-plugin-api-spec.md` §2.3）。仍可參考：§1 基底類方法、§3 DTO 欄位、§4 物件模型、§6 限制。

> 方法：直接解析 `identityiq.jar` 的 class file（constant pool → 方法簽章），**不是從文件推測**。下方每一個簽章都經過 byte 級驗證。
> 適用對象：在 plugin JAR 裡寫 `extends BasePluginResource` 的自訂 REST resource。

### 0. 混合方案實際會用到的委派建構子

原廠 resource 都有接受 `BaseResource` 的建構子，`BasePluginResource` 繼承 `BaseListResource` → `BaseResource`，所以可以直接委派：

- `new sailpoint.rest.ui.identityrequest.IdentityRequestResource(BaseResource, String requestId)`
- `new sailpoint.rest.ui.identityrequest.IdentityRequestItemListResource(IdentityRequest, BaseResource)`
- `new sailpoint.rest.ui.identityrequest.IdentityRequestChangeItemListResource(IdentityRequest, BaseResource)`

> 委派後原廠授權器照跑；丟出的 `UnauthorizedAccessException` 必須原樣往外拋（403），不得 catch 成 200。
> 待實例驗證：手動 `new` 的 resource 是否繼承正確的 user context / locale / sessionStorage（API 規格 §2.4）。

---

## 1. 入口：plugin REST resource 基底

### 1.1 `sailpoint.rest.plugin.BasePluginResource`

```
<init>() -> void
getPluginName() -> java.lang.String        // abstract，必須實作
getConnection() -> java.sql.Connection      // plugin 自己的資料庫（不要拿來存 IIQ 資料）
```

### 1.2 `sailpoint.rest.BaseResource`（BasePluginResource 繼承而來）

```
getContext() -> sailpoint.api.SailPointContext
getContext(Class) -> sailpoint.api.SailPointContext
getRequest() -> jakarta.servlet.http.HttpServletRequest
getLoggedInUser() -> sailpoint.object.Identity
getLoggedInUserName() -> java.lang.String
getLoggedInUserRights() -> java.util.Collection
getLoggedInUserCapabilities() -> java.util.List
getLoggedInUserDynamicScopeNames() -> java.util.List
isObjectInUserScope(SailPointObject) -> boolean
isObjectInUserScope(String, Class) -> boolean
isScopingEnabled() -> boolean
getLocale() -> java.util.Locale
getUserTimeZone() -> java.util.TimeZone
localize(String, Object[]) -> java.lang.String
getSession() -> jakarta.servlet.http.HttpSession
isPreAuth() / setPreAuth(boolean)
isMobileLogin() -> boolean
isSsoAuthenticated() -> boolean
decodeRestUriComponent(String) / decodeRestUriComponent(String, boolean)
```

### 1.3 `sailpoint.rest.BaseListResource`（清單型 resource 專用）

分頁/排序/篩選參數與結果組裝：

```
init(); processForm()
getStart() / setStart(int)
getLimit() / setLimit(int)
getQuery() / setQuery(String)
getSortBy() / setSortBy(String)
getSortDirection() / setSortDirection(String)
getSorters()
getFilters() / setFilters(List)
getGroupBy() / setGroupBy(String)
getColKey() / setColKey(String)
getExcludedIds() / setExcludedIds(List)
getSelectAll() / setSelectAll(boolean)
getSelectedIds() / setSelectedIds(List)
getColumns() / getColumnKey() / getProjectionColumns()
getQueryOptions()
getResults(...) / getRawResults(...)
getListResult(...) / getListResultFromObjects(...)
countResults(...)
calculateColumn(...) / calculateColumns(...)
convertColumn(...) / convertObject(...) / convertRow(...)
objectToMap(...)
trimAndSortResults(List)
exportToCSV(List, List)
parseSorters(...)
handleOrdering(...)
getOtherQueryParams()
getSingleFormValue(...)
```

### 1.4 `sailpoint.plugin.PluginContext`（plugin 設定存取）

```
getPluginName() -> java.lang.String
getConnection() -> java.sql.Connection
getSettingString(String) -> java.lang.String
getSettingMultiString(String) -> java.util.List
getSettingBool(String) -> boolean
getSettingInt(String) -> int
getSettingLong(String) -> long
getSettingSecret(String) -> java.lang.String
getSettingObject(SailPointContext, String) -> sailpoint.object.SailPointObject
getSettingMultiObject(SailPointContext, String) -> java.util.List
```

---

## 2. L2 主力：Identity Request 的 service 層

### 2.1 `IdentityRequestService` — 建構子 `(SailPointContext, IdentityRequest)`

**這一類就是原廠 REST resource 背後呼叫的同一組方法。**

```
getDto(UserContext) -> IdentityRequestDTO
getMessages(UserContext, String, int, int) -> ListResult
getInteractions(UserContext, String, int, int) -> ListResult
getApprovalSummaryList() -> java.util.List
checkApprovalSummaries(List) -> void
getWorkflowInteractions() -> java.util.List
findIdentityRequestItem(ApprovalItem) -> IdentityRequestItem
findIdentityRequestItemById(String) -> IdentityRequestItem
findIdentityRequestItemByValue(String) -> IdentityRequestItem
findIdentityRequestItemByAssignmentIdAndValue(String, String) -> IdentityRequestItem
getTargetAccounts(ApprovalItem, Identity) -> java.util.List
getTargetAccounts(IdentityRequestItem, Identity) -> java.util.List
getAssignmentNote(ApprovalItem, Identity) -> java.lang.String
getAssignmentNote(IdentityRequestItem, String) -> java.lang.String
cancelWorkflow(UserContext, String) -> RequestResult
```

### 2.2 `IdentityRequestListService` — 建構子 `(UserContext, BaseListServiceContext, ListServiceColumnSelector)`

```
getIdentityRequests() -> sailpoint.integration.ListResult
```

### 2.3 `IdentityRequestItemListService` — 建構子 `(UserContext, BaseListServiceContext, IdentityRequestItemListService$IdentityRequestItemListColumnSelector)`

```
getIdentityRequestItems(IdentityRequest, boolean) -> ListResult     // boolean = 含 expansion？
getIdentityRequestChangeItems(IdentityRequest) -> ListResult        // provisioning engine 那張表
```

### 2.4 `IdentityRequestItemService` — 建構子 `(SailPointContext, IdentityRequestItem)`

```
isRole() -> boolean
isEntitlement() -> boolean
hasManagedAttribute() -> boolean
getAccessRole() -> sailpoint.object.Bundle
getDisplayableValue() -> java.lang.String
getAssignmentId() -> java.lang.String
```

### 2.5 `sailpoint.service.BaseListService` — 建構子 `(SailPointContext, BaseListServiceContext, ListServiceColumnSelector)`

```
getContext() -> SailPointContext
getListServiceContext() -> BaseListServiceContext
getResults(Class, QueryOptions) -> java.util.List
countResults(Class, QueryOptions) -> int
convertRow(Object[], List) -> java.util.Map
getColumnValue(Map, String) -> java.lang.Object
trimAndSortResults(List) -> java.util.List
exportToCSV(List, List) -> java.lang.String
```

### 2.6 `sailpoint.service.BaseListServiceContext`（分頁/排序/篩選參數的來源）

```
getStart() -> int
getLimit() -> int
getQuery() -> java.lang.String
getSorters(List) -> java.util.List
getGroupBy() -> java.lang.String
getFilters() -> java.util.List
```

### 2.7 `sailpoint.service.ListServiceColumnSelector`

```
getProjectionColumns() -> java.util.List
getColumns() -> java.util.List
getColumnsKey() -> java.lang.String
```

### 2.8 `sailpoint.integration.ListResult`

```
<init>(List, int)
<init>(Map)
getObjects() -> java.util.List
setObjects(List) -> void
addObjects(List) -> void
getCount() -> int
mergeListResult(ListResult) -> void
toMap() -> java.util.Map
fromMap(Map) -> void
```

### 2.9 篩選器定義

```
IdentityRequestListFilterContext.getDefaultFilters(SailPointContext, Locale) -> java.util.List
IdentityRequestItemListFilterContext.getDefaultFilters(SailPointContext, Locale) -> java.util.List
```

---

## 3. DTO（回傳給前端的形狀）

### 3.1 `IdentityRequestDTO`（20 個 getter）

```
getType, getTargetDisplayName, getRequesterDisplayName, getRequestId, getPriority,
getExecutionStatus, getEndDate, getItems, getId, getCreatedDate, isCancelable,
getTerminatedDate, getExternalTicketId, getState, getCompletionStatus,
getVerificationDate, getPolicyViolations, getInteractions, getItemDTO
```

### 3.2 `IdentityRequestItemDTO`（29 個 getter）

```
getOperation, getApplicationName, isRole, getAccountName, getApprovalState,
getProvisioningState, getName, getValue, isEntitlement, isHasManagedAttribute,
getApprovalItemSummaries, getDisplayableValue, getDisplayableAccountName, getInstance,
getStartDate, getEndDate, getRequesterComments, getProvisioningEngine, getRetries,
getCompilationStatus, getProvisioningRequestId, getAttachmentConfigList, getAttachments,
getClassificationNames, getAssignmentId, isCanViewAttachments
```

**沒有 `getDescription`** → 這是唯一必須 enrich 的欄位。

### 3.3 `ApprovalSummaryDTO`（11 個 getter）

```
getWorkItemId, getOwnerDisplayName, getComments, getOpenDate, getCompleteDate,
getStatus, getApprovalItemCount, getDescription, getWorkItemArchiveId,
isHasWorkItemAccess, getWorkItemName
```

---

## 4. 物件模型（enrich 欄位時會用到）

### 4.1 `sailpoint.object.IdentityRequest`

```
getItems() -> java.util.List
getApprovalCompleteItems() -> java.util.List
getApprovalSummaries() -> java.util.List
getCompletionStatus() -> IdentityRequest$CompletionStatus
getExecutionStatus() -> IdentityRequest$ExecutionStatus
getProvisionedProject() -> sailpoint.object.ProvisioningProject
getTaskResultId() -> java.lang.String
getPolicyViolationMaps() -> java.util.List
getMessages() -> java.util.List
getMessagesByType(sailpoint.tools.Message$Type) -> java.util.List
getState() / getRequesterDisplayName() / getRequesterId()
```

### 4.2 `sailpoint.object.IdentityRequestItem`

```
getOperation() -> java.lang.String
getApprovalState() -> sailpoint.object.WorkItem$State
getProvisioningState() -> sailpoint.object.ApprovalItem$ProvisioningState
getCompilationStatus() -> sailpoint.object.IdentityRequestItem$CompilationStatus
isExpansion() / isFiltered() / getExpansionCause()
getProvisioningPlan() -> sailpoint.object.ProvisioningPlan
getProvisioningEngine() / getProvisioningRequestId() / getRetries()
getAttachments() -> java.util.List
getRequesterComments() / getAssignmentId() / getApplication() / getManagedAttributeType()
getOwnerName() / getApproverName()
isApproved() / isRejected() / isCommitted() / isApprovalComplete()
isProvisioningComplete() / isProvisioningFailed() / isProvisioningCommited() / isNonverifiable()
getErrors() / getWarnings()
getIdentityRequest() -> sailpoint.object.IdentityRequest
```

### 4.3 查詢物件

```
sailpoint.api.ObjectUtil.getObjects(SailPointContext, Class, Object, ...) -> java.util.List
sailpoint.api.ObjectUtil.getObject(SailPointContext, Class, Object, ...) -> SailPointObject
sailpoint.api.PersistenceManager.getObjects(Class) / getObjects(Class, QueryOptions)
sailpoint.api.PersistenceManager.getObject(Class, QueryOptions) -> SailPointObject
```

---

## 5. 一個可直接寫的 L2 最小骨架

```java
package com.myco.iiq.identityrequest;

import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.QueryParam;

import sailpoint.api.SailPointContext;
import sailpoint.integration.ListResult;
import sailpoint.rest.plugin.BasePluginResource;
import sailpoint.service.BaseListServiceContext;
import sailpoint.service.identityrequest.IdentityRequestListService;
import sailpoint.service.identityrequest.IdentityRequestService;
import sailpoint.service.identityrequest.IdentityRequestDTO;
import sailpoint.object.IdentityRequest;
import sailpoint.web.UserContext;

@Path("/identityRequests")
@Produces(MediaType.APPLICATION_JSON)
public class IdentityRequestResource extends BasePluginResource {

    @Override
    public String getPluginName() {
        return "MyIdentityRequestPlugin";
    }

    // GET /plugin/rest/identityRequests
    @GET
    public ListResult list(@QueryParam("start") int start,
                           @QueryParam("limit") int limit,
                           @QueryParam("query") String query) {
        // 分頁/排序/篩選的來源：用 BaseListResource 的 processForm() 既有機制
        UserContext userContext = new UserContext(getContext(), getLoggedInUser());
        BaseListServiceContext ctx = /* 依 BaseListResource 既有流程建立 */;
        IdentityRequestListService svc = new IdentityRequestListService(
                userContext, ctx, /* ListServiceColumnSelector */);
        return svc.getIdentityRequests();     // → { count, objects[] }
    }

    // GET /plugin/rest/identityRequests/{id}
    @GET
    @Path("/{id}")
    public IdentityRequestDTO detail(@PathParam("id") String id) {
        SailPointContext spc = getContext();
        IdentityRequest request = /* spc 查出 IdentityRequest */;
        IdentityRequestService svc = new IdentityRequestService(spc, request);
        return svc.getDto(/* UserContext */);   // ← 這就是原廠 detail 端點的資料
    }
}
```

> **骨架裡的兩個空格是 spike 2 要釘死的**：
> (1) `UserContext` 與 `BaseListServiceContext` 的建立方式（原廠 resource 怎麼組出來）、
> (2) `ListServiceColumnSelector` 的實作（決定要投影哪些欄位 —— 這就是「欄位設定」的伺服器端）。
> 兩者都能從 `sailpoint.rest.ui.identityrequest.*Resource` 的 byte code 反推（欄位名與方法呼叫都在 class 裡）。

---

## 6. 限制與注意事項

1. `sailpoint.service.identityrequest.*` 是 **public 但屬內部服務層**，不是對外承諾的 API 合約 → **manifest 設 `minSystemVersion` / `maxSystemVersion`**。
2. **classloader 隔離**：plugin 的類由 `sailpoint.plugin.PluginsUtil.getPluginClassLoader(...)` 載入；可存取 public 的產品類，非 public / internal 的不保證。
3. **所有 REST 資源類必須在 manifest 宣告**（`resourceClassNames`），未宣告不會被 Jersey 註冊。
4. **授權**：`sailpoint.rest.plugin` 套件有 `@RequiredRight`、`@SystemAdmin`、`@AllowAll`、`@Deferred` 四個註解可宣告權限。
5. **JAX-RS 註解**：資源類需要 `@Path` / `@GET` / `@POST` 等，否則不會被註冊。
6. **9.0 是 Jakarta EE**：import 一律 `jakarta.*`。
7. `getConnection()` 是 **plugin 專用資料庫**，不是 IdentityIQ 的資料庫 → 不要拿它存 identity request 資料。


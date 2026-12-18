# Identity Request Plugin — 端點實作與測試計畫

> 狀態：Draft · 2026-12-18
> 依據：`identity-request-plugin-api-spec.md` §2（混合方案）、`identity-request-expected-behaviour.md`、`identity-request-plugin-acceptance.md` §2.5
> 範圍：plugin 端點的實作與測試。前端與原廠端點不在本文件。

---

## 0. 一頁摘要

| 項目 | 內容 |
| --- | --- |
| 要做什麼 | plugin 骨架 + **1 支聚合端點** `GET /plugin/rest/identity-requests/{requestId}` |
| 核心機制 | 委派原廠 resource；**授權在原廠方法內部執行**（bytecode 已確認，不是靠外部 filter） |
| 最大的設計限制 | 一次呼叫只能產生一種 items filter → Request items 與 Filtered items 必須分兩次呼叫 |
| 工期 | Spike 0–4 約 7–10 天（1 人），不含環境等待與前端 |
| 退回條件 | 委派拿不到資料 / 授權沒跑 / user context 不正確 → 放棄 plugin 端點，退回純方案 A（零 Java） |

---

## 1. 已驗證的產品事實（本輪用 javap 重新確認）

| # | 事實 | 對實作的意義 |
| --- | --- | --- |
| 1 | `IdentityRequestResource(BaseResource, String)`、`IdentityRequestItemListResource(IdentityRequest, BaseResource)`、`IdentityRequestChangeItemListResource(IdentityRequest, BaseResource)` 三個建構子都存在 | 委派可行，plugin resource 可直接當 parent 傳入 |
| 2 | 授權在**原廠方法內部**呼叫 `authorize(...)`：`getIdentityRequest()` / `getInteractions()` / `getMessages()` / `getItems()` / `getChangeItems()` 用 `IdentityRequestAccessAuthorizer(identityRequest)`；`cancelRequest()` 用 `IdentityRequestCancelAuthorizer` + `LcmEnabledAuthorizer`；`getIdentityRequestItemResource(itemId)` 用 `IdentityRequestItemAccessAuthorizer(String, String)` | 委派會自動帶到原廠授權，**不需要**另外呼叫授權器 |
| 3 | `BaseResource(BaseResource)` 會複製 `context` / `handler` / `request` / `headers` / `uriInfo` / `authnUsername` / `authnPassword` / `preAuth` | 委派出去的 resource 繼承登入者的 context（仍需實機確認 A4） |
| 4 | `BaseListResource(BaseResource[, boolean])` 會從繼承的 `uriInfo` 解析 `start` / `limit` / `query` / `sortBy` / `sortDirection` / `colKey` / `groupBy` / `selectedIds` / `excludedIds` / `selectAll` | 分頁、排序、欄位設定**自動沿用**，plugin 端點只要用同名參數 |
| 5 | `getOtherQueryParams()` 讀 `uriInfo.getQueryParameters()`，扣掉 `STANDARD_PARAMS` 後交給 `ListFilterService` | filter 參數**自動轉發**，不需要自己組 `Filter` |
| 6 | `getItems()` 內部會再呼叫 `getOtherQueryParams()` + `setFilters(...)` | **外部無法覆寫 filter** → 一次呼叫只有一種 filter（見 §2.2） |
| 7 | `IdentityRequestItemListResource` 建構子讀 `colKey`（空則預設 `uiIdentityRequestItemsColumns`）並立刻建立 column selector | `colKey` 必須在建立前就存在於 `uriInfo`，事後 setter 無效 |
| 8 | `getInteractions(sort, start, limit)`、`getMessages(sort, start, limit)` — 參數順序是 **sort, start, limit**，全部 `String` | 呼叫時順序不能寫反 |
| 9 | `PluginResourceUtil.authorizeEndpoint(Identity, Class, Method)`；註解 `AllowAll` / `RequiredRight(String)` / `SystemAdmin` / `Deferred`（套件 `sailpoint.rest.plugin`） | 每個方法都要標註，沒標註直接拒絕（fail-closed） |
| 10 | `BasePluginResource`：abstract `getPluginName()`、protected `authorize(Authorizer...)`、protected `BasePluginResource(BaseResource)` | 最小實作只需覆寫 `getPluginName()` |
| 11 | `web.xml`：`/plugin/rest/*` → Jersey `ServletContainer`（JAX-RS Plugin REST Servlet）；`/plugin/*` → `PluginServlet`（靜態檔） | REST 與靜態資源路徑不同，打包時不要放錯 |
| 12 | **`sailpoint/rest/plugin/` 內沒有任何 exception mapper**；`UnauthorizedAccessExceptionMapper` 在 `sailpoint/rest/ui/jaxrs/`（只服務 `/ui/rest`） | plugin 端點必須**自己**把 `UnauthorizedAccessException` 轉成 403，否則可能變成 500（待實例確認是否有全域 mapper） |

---

## 2. 端點契約

### 2.1 路徑與回應

`GET /plugin/rest/identity-requests/{requestId}`

```json
{
  "request": { "...IdentityRequestDTO..." },
  "items": { "count": 0, "objects": [] },
  "interactions": { "count": 0, "objects": [] },
  "messages": { "count": 0, "objects": [] },
  "changeItems": { "count": 0, "objects": [] }
}
```

- 每一段都與原廠端點**同形同值**；`ListResult` 直接放進 Map，由 Jackson 序列化（Spike 3 要驗證 JSON 形狀與原廠一致，不一致就明確轉換）
- 參數：`start` / `limit` / `sort` / `colKey` / `groupBy` + filter 參數（同名轉發，格式見 API 規格 §1.2.4）
- `interactions` / `messages` 的 `sort` / `start` / `limit` 由端點顯式帶入（順序 sort, start, limit）

### 2.2 設計限制：一次呼叫只有一種 items filter

`getItems()` 會用繼承的 `uriInfo` 重算 filters（事實 #6），所以聚合端點**無法**在同一個回應裡同時給 Request items 與 Filtered items。

做法（二選一，Spike 3 決定）：

1. 前端要兩張表就打兩次聚合端點，帶不同的 `compilationStatus` filter（語意與原廠完全一致）
2. 聚合端點只回 Request items；Filtered items 走原廠端點

**禁止**為了湊兩份而自己組 `Filter` 或自己呼叫 service 層——那會繞過原廠的 filter 語意與授權。

### 2.3 授權與錯誤

| 情況 | 行為 |
| --- | --- |
| 端點層級 | 方法標 `@AllowAll`（放行），物件層級交給委派的原廠 `authorize()` |
| 任一段被拒 | **整個請求 403**，不做部分回傳 |
| `UnauthorizedAccessException` | 明確轉 403（plugin 無 mapper，事實 #12）；**不得**回 200 |
| requestId 不存在 | 404 |
| 參數錯誤（壞掉的 filter JSON、非法 sort） | 400，不是 500 |
| 未登入 / session 過期 | 401 |

### 2.4 不做的事

- 不自己呼叫 `IdentityRequestService` / `IdentityRequestItemListService`
- 不新增、不放寬任何授權規則
- 不碰表單、附件、留言、取消、Email 提醒（全部走原廠端點）
- 不改既有欄位語意、不新增欄位（聚合只做打包）

---

## 3. 實作步驟

| Spike | 內容 | 產出 | 驗收條件 | 工期 |
| --- | --- | --- | --- | --- |
| **0. 環境** | 可登入的 IIQ ≥ 9.0、可上傳 plugin 的管理員帳號、3 組測試帳號 + 1 個旁觀者、測試資料 | 環境清單 | 清單全綠（驗收計畫 L0） | 0.5 天（常是瓶頸） |
| **1. 骨架** | `manifest.xml`（`resourceClassNames` / `minSystemVersion` / `maxSystemVersion`）+ 空 resource + Ant build + 打包 zip | 可安裝的 plugin zip | plugin 裝得上；`GET /plugin/rest/identity-requests/ping` 回 200；**manifest 元素名與巢狀層級釘死** | 1 天 |
| **2. 委派 spike** | 只做 `request` 一段：`new IdentityRequestResource(this, requestId).getIdentityRequest()`，含 403 轉換 | 最小可運作端點 | A1 拿得到資料、A2 旁觀者 403、A3 沒被吞、A4 user context 正確 | 1–2 天 |
| **3. 補齊 5 段** | items / interactions / messages / changeItems + 參數轉發 + 錯誤處理 + 決定 §2.2 的做法 | 完整聚合端點 | B 對拍全過（5 段 + 分頁 / 排序 / colKey / filter） | 2–3 天 |
| **4. 硬化** | 授權矩陣、負向邊界、部署生命週期、效能、文件 | 可上線的版本 | C / D / E 全過；驗收紀錄表填完 | 2–3 天 |

**順序理由**：Spike 1 先打掉「manifest 元素名」這個靜態分析答不了的問題（成本最低）；Spike 2 只驗證委派與授權是否成立——不成立就整條路退回純方案 A，不必先做完 5 段。

---

## 4. 程式骨架（Spike 2 的起點）

```java
package com.example.iiq.identityrequest;

import java.util.LinkedHashMap;
import java.util.Map;

import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import sailpoint.authorization.UnauthorizedAccessException;
import sailpoint.rest.plugin.AllowAll;
import sailpoint.rest.plugin.BasePluginResource;
import sailpoint.rest.ui.identityrequest.IdentityRequestResource;

@Path("/identity-requests")
@Produces(MediaType.APPLICATION_JSON)
public class IdentityRequestAggregateResource extends BasePluginResource {

    @Override
    public String getPluginName() {
        return "IdentityRequestPlugin";
    }

    @GET
    @Path("/{requestId}")
    @AllowAll   // 端點層級放行；物件層級由委派的原廠 authorize() 決定
    public Map<String, Object> get(
            @PathParam("requestId") String requestId,
            @QueryParam("sort") String sort,
            @QueryParam("start") String start,
            @QueryParam("limit") String limit) {

        try {
            // 委派：this 是 BasePluginResource（→ BaseListResource → BaseResource），
            // 原廠 resource 會繼承 context / request / headers / uriInfo，
            // 並從 uriInfo 解析 start / limit / sort / colKey / groupBy 與 filter 參數。
            IdentityRequestResource nativeResource = new IdentityRequestResource(this, requestId);

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("request", nativeResource.getIdentityRequest());
            out.put("items", nativeResource.getIdentityRequestItemListResource().getItems());
            out.put("interactions", nativeResource.getInteractions(sort, start, limit));
            out.put("messages", nativeResource.getMessages(sort, start, limit));
            out.put("changeItems", nativeResource.getIdentityRequestChangeItemListResource().getChangeItems());
            return out;

        } catch (UnauthorizedAccessException e) {
            // plugin REST 沒有 UnauthorizedAccessExceptionMapper（事實 #12），必須明確轉 403。
            // 絕不可 catch 後回 200 或部分資料。
            throw new WebApplicationException(Response.Status.FORBIDDEN);
        }
    }
}
```

實作注意：

- **不要**在 catch 區塊裡回傳部分資料；任一段被拒就是整個 403
- **不要**自己組 `Filter`、不要呼叫 service 層（會繞過原廠授權與 filter 語意）
- `getItems()` 內部會重算 filters（事實 #6），所以 items 段的 filter 完全由呼叫端的 query 決定
- 若 JSON 形狀與原廠不一致（Spike 3 驗證），改為明確轉成 `{count, objects}`
- 是否需要自行呼叫 `init()`（`BaseListResource.init()` 會套 `WebUtil.getResultLimit()`）→ Spike 2 確認；plugin 端點若沒有 filter 自動呼叫，就自己呼叫

---

## 5. manifest 與打包

| key | 值 | 必要性 |
| --- | --- | --- |
| `resourceClassNames` | `com.example.iiq.identityrequest.IdentityRequestAggregateResource` | **必要**（沒宣告就不會被 Jersey 註冊） |
| `minSystemVersion` / `maxSystemVersion` | 9.0 / 視情況 | 建議（避免升級後靜默壞掉） |
| `fullPage` | title | 只有要做頁面才需要 |
| `snippets` | 導向舊頁 → plugin 頁（保留 hash） | 只有要做導向才需要 |
| `rightRequired` | 與原廠頁一致 | 有頁面時需要 |

list 的 XML 形狀（9.0 內建 help《Plugin Java Classes》確認）：

```xml
<entry key="resourceClassNames">
  <value>
    <List>
      <String>com.example.iiq.identityrequest.IdentityRequestAggregateResource</String>
    </List>
  </value>
</entry>
```

> **待實例驗證**：元素名大小寫與巢狀層級（jar 內無 DTD，DTD 是執行期動態產生）→ Spike 1 的首要目標。

打包結構：

```
identity-request-plugin.zip
├── manifest.xml
├── build.xml + build.properties     # Ant：javac → jar → zip
├── lib/identity-request-plugin.jar # Java 端
├── ui/page.xhtml                   # 有頁面時才需要
└── app/                            # React bundle（有前端時）
```

---

## 6. 測試計畫

對應 `identity-request-plugin-acceptance.md` §2.5 與 `identity-request-expected-behaviour.md` §5。執行順序由下往上，前一階不過就停。

### 6.1 委派四項（決定混合方案成不成立）

| # | 測什麼 | 預期 | 不通過代表 |
| --- | --- | --- | --- |
| A1 | 請求者打聚合端點 | 200，5 段齊全 | classloader 拿不到原廠 resource → 退回純方案 A |
| A2 | **旁觀者**打同一 requestId | 403 / 404（**絕不能 200**） | 授權沒委派成功 → 立刻停用端點 |
| A3 | 例外是否被吞 | `UnauthorizedAccessException` → 403 | 資安缺口 |
| A4 | user context | locale / 顯示名稱 / 日期格式以**登入者**為準 | context 掉了 → 退回純方案 A |

### 6.2 契約對拍（同一筆 request，原廠 5 支 vs 聚合端點）

- 逐欄位 JSON diff：基本資料（含 `policyViolations`）、`items`（`colKey` 三組）、`interactions`（含 `workItemId` / `hasWorkItemAccess`）、`messages`（只有 `type` 與 `messageOrKey`）、`changeItems`（`groupBy=provisioningEngine`）
- 分頁與排序：`start` / `limit` / `sort` 結果一致；`limit=99999` 的截斷行為一致
- filter：`compilationStatus` 的 `Equals Filtered` 與 `NotEquals ["Expansion"]` 都要正確，省略 `property` 欄位仍可用
- 聚合端點**不得**多出或改寫既有欄位語意

### 6.3 授權矩陣（4 角色 × 5 段）

請求者 / 審批者 / 旁觀者 / 系統管理員各打一次同一 requestId，記錄 status：

- 預期：請求者 ✓、審批者 ✓、旁觀者 ✗（403/404）、管理員 ✓
- **每一格都要與原廠端點一致**，plugin 端點不得比原廠寬
- 列表端點另外注意：它本身不做物件過濾（`AllowAllAuthorizer` + `LcmEnabledAuthorizer`），「只看得到自己相關的請求」完全靠 service 層查詢條件，必須實測

### 6.4 負向與邊界

- 不存在的 `requestId` → 404
- 畸形參數（壞掉的 filter JSON、非法 `sort`）→ 400，不是 500
- 未登入 / session 過期 → 401
- 故意拿掉某個方法的授權註解 → 應被 `PluginAuthorizationFilter` 拒絕（fail-closed 驗證）；同時確認每個方法都有標註
- 確認聚合端點**沒有**順手開放取消、附件、留言、表單

### 6.5 部署與生命週期

- plugin zip 可安裝、`resourceClassNames` 有被註冊
- 停用 / 移除 plugin 後，原廠 `identityRequest.jsf` 完全正常
- 覆蓋安裝新版本無殘留舊檔
- `minSystemVersion` / `maxSystemVersion` 設對

### 6.6 效能

- 聚合端點 vs 前端平行打 5 支原廠端點的總時間比較
- 大量 items 下的回應時間（門檻數字尚未訂定，先記錄）

### 6.7 判定原則與證據

- 「✗」必須拿到 403 / 404；**拿到 200 就是資安缺口，立刻停下來**
- 「✓」拿到 403 記錄為「原廠較嚴」再評估
- 每項證據：URL + HTTP status + 回應片段，填進驗收計畫 §9 紀錄表
- 對拍用 JSON diff 腳本，差異逐項有結論

### 6.8 本機能做的靜態檢查（不用實機）

- 每個 resource 方法都有授權註解
- `@Path` / `@Produces` 正確、類別可被 `resourceClassNames` 參照
- 編譯與封裝通過（9.0 是 Jakarta EE，import 一律 `jakarta.*`）

---

## 7. 風險與退回條件

| # | 風險 | 影響 | 緩解 |
| --- | --- | --- | --- |
| R1 | plugin classloader 取不到原廠 resource | 端點完全不能用 | Spike 2 先驗；不成立就退回純方案 A |
| R2 | 委派後 user context 不是登入者 | 越權或看到別人的資料 | A4 驗證；不成立就退回純方案 A |
| R3 | `UnauthorizedAccessException` 沒有 mapper，變成 500 | 錯誤狀態不正確 | 端點明確轉 403（事實 #12）；Spike 2 驗證 |
| R4 | plugin 端點沒有自動呼叫 `init()` / 沒有注入 `uriInfo` | filter 與分頁失效 | Spike 2 確認；必要時自行呼叫 `init()` |
| R5 | manifest 元素名不確定（jar 無 DTD） | Spike 1 卡住 | 用最小 manifest 試裝，這就是 Spike 1 的目的 |
| R6 | 原廠 resource 建構子簽章在 9.x 升級後改變 | 編譯 / 執行失敗 | `minSystemVersion` / `maxSystemVersion`；升級先在測試實例驗 |
| R7 | 為了湊兩份 items 而自己組 filter | 繞過原廠語意與授權 | 禁止；改用 §2.2 的兩種做法 |
| R8 | 聚合端點被誤當成可以順便加功能的地方 | 授權面擴大 | 每新增一支端點都要重跑 A2 / A3 / A4 與 fail-closed 檢查 |

**退回條件**：A1 / A2 / A4 任一不成立 → 放棄 plugin 端點，退回純方案 A（前端直接打原廠 5 支，零 Java）。此時 API 規格 §2.3 整節作廢。

---

## 8. 待實例驗證清單

| # | 項目 | 在哪個 spike |
| --- | --- | --- |
| V1 | `manifest.xml` 元素名與巢狀層級（`resourceClassNames` 等） | Spike 1 |
| V2 | plugin REST 是否自動注入 `request` / `headers` / `uriInfo` 到 `BaseResource` 欄位 | Spike 2 |
| V3 | plugin REST 是否自動呼叫 `BaseListResource.init()`（套用 `getResultLimit()`） | Spike 2 |
| V4 | 委派後 `authorize()` 用的是不是登入者的 `UserContext` | Spike 2（A4） |
| V5 | plugin REST 是否有全域 exception mapper（決定 403 要不要自己轉） | Spike 2 |
| V6 | `ListResult` 放進 Map 後的 JSON 形狀是否與原廠一致 | Spike 3 |
| V7 | filter 參數在聚合端點上是否與原廠完全同義 | Spike 3 |
| V8 | 兩份 items（Request / Filtered）的最終做法（§2.2） | Spike 3 |
| V9 | 效能門檻的具體數字 | Spike 4 |

---

## 9. 若之後要再加端點

每一支新端點都必須符合：

1. 只做聚合 / 轉換 / 補充，不新增授權規則
2. 授權一律委派原廠 resource 或原廠授權器，不自己判斷
3. 每個方法都有授權註解（fail-closed）
4. 重跑 A2 / A3 / A4 與 fail-closed 檢查
5. 在 `identity-request-plugin-api-spec.md` §2.2 的分工表登錄，說明為什麼不能走原廠端點

目前**沒有**規劃第二支端點；列表、附件、留言、角色 / MA 詳情、表單、取消、提醒全部走原廠端點。
# Identity Request Plugin — 端點實作與測試計畫

## 簡介（5 分鐘版）

**這份文件講什麼**：plugin 端點怎麼做、怎麼測——6 個 phase、程式骨架、測試順序、風險。
**結論**：約 7–10 天；核心是委派原廠 resource，授權在原廠方法內部執行（已用 bytecode 確認）。
**你需要知道**：Phase 2 是 Go / No-Go 決策點，不成立就退回零 Java 方案，後面全部作廢。兩個硬限制：一次呼叫只有一種 items filter；plugin 套件沒有例外 mapper，403 要自己轉。
**狀態**：現行；V1–V10 待實例驗證。

> 狀態：Draft · 2026-12-18
> 依據：`identity-request-plugin-api-spec.md` §2（混合方案）、`identity-request-expected-behaviour.md`、`identity-request-plugin-acceptance.md` §2.5
> 範圍：plugin 端點的實作與測試。前端與原廠端點不在本文件。

---

## 0. 一頁摘要

| 項目 | 內容 |
| --- | --- |
| 要做什麼 | plugin 骨架 + **1 支聚合端點** `GET /plugin/rest/identity-requests/{requestId}` |
| 核心機制 | 委派原廠 resource；**授權在原廠方法內部執行**（bytecode 已確認，不是靠外部 filter） |
| 分階段 | 6 個 phase，一次只驗一件事；**Phase 2 結束是 Go / No-Go 決策點** |
| 最大的設計限制 | 一次呼叫只能產生一種 items filter → Request items 與 Filtered items 必須分兩次呼叫 |
| 工期 | 約 7–10 天（1 人），不含環境等待與前端 |
| 退回條件 | Phase 2 的 A1 / A2 / A4 任一不成立 → 放棄 plugin 端點，退回純方案 A（零 Java） |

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

- 每一段都與原廠端點**同形同值**；`ListResult` 直接放進 Map，由 Jackson 序列化（Phase 3 要驗證 JSON 形狀與原廠一致，不一致就明確轉換）
- 參數：`start` / `limit` / `sort` / `colKey` / `groupBy` + filter 參數（同名轉發，格式見 API 規格 §1.2.4）
- `interactions` / `messages` 的 `sort` / `start` / `limit` 由端點顯式帶入（順序 sort, start, limit）

### 2.2 設計限制：一次呼叫只有一種 items filter

`getItems()` 會用繼承的 `uriInfo` 重算 filters（事實 #6），所以聚合端點**無法**在同一個回應裡同時給 Request items 與 Filtered items。

做法（二選一，Phase 3 決定）：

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

## 3. 分階段計畫

### 3.0 分階段原則

1. **一次只驗一件事**：每個 phase 只回答一個問題，不順手做別的
2. **每個 phase 都有 exit criteria**：不過就停下來，不往下一個 phase 走
3. **Phase 2 是 Go / No-Go**：不成立就退回純方案 A，Phase 3–5 全部作廢
4. **先做可關掉的診斷端點**，再做正式端點
5. **診斷端點不得繞過原廠授權**：它只能回報原廠授權器的結果，不能自己判斷

### 3.1 Phase 0 — 環境與帳號（0.5 天，不寫程式）

| 項目 | 內容 |
| --- | --- |
| 回答的問題 | 這個環境能不能支撐驗證？ |
| 做什麼 | 可登入的 IIQ ≥ 9.0、可上傳 plugin 的管理員帳號、3 組測試帳號 + 1 個旁觀者、測試資料 |
| 不做什麼 | 任何程式、任何 plugin 打包 |
| Exit criteria | 驗收計畫 L0 清單全綠 |
| 卡住怎麼辦 | 先補環境；不要先寫程式再回頭找環境 |

### 3.2 Phase 1 — 骨架與掛載（1 天）

| 項目 | 內容 |
| --- | --- |
| 回答的問題 | plugin 裝得上嗎？`/plugin/rest` 掛得上嗎？授權註解有效嗎？ |
| 做什麼 | `manifest.xml`（`resourceClassNames` / `minSystemVersion` / `maxSystemVersion`）+ 空 resource + `GET .../ping`（`@AllowAll`）+ Ant build + 打包 zip |
| 不做什麼 | 任何委派、任何原廠呼叫、任何業務邏輯 |
| Exit criteria | plugin 可安裝；`ping` 回 200；**故意拿掉註解 → 被拒**（fail-closed 成立）；manifest 元素名與巢狀層級釘死（V1） |
| 失敗怎麼辦 | manifest 元素名錯 → 用最小 manifest 反覆試到對為止，這是本 phase 唯一的目的 |

### 3.3 Phase 2 — 診斷：context 與委派授權（1–2 天）★ Go / No-Go

| 項目 | 內容 |
| --- | --- |
| 回答的問題 | 委派後拿得到資料嗎？原廠授權器有跑嗎？user context 是登入者嗎？ |
| 做什麼 | 兩支診斷端點：`GET .../diag/whoami`（回登入者 id / name / locale）、`GET .../diag/{requestId}`（只委派 `getIdentityRequest()`，含 403 轉換） |
| 不做什麼 | items / interactions / messages / changeItems、任何聚合、任何 enrich |
| Exit criteria | A1 請求者 200；A2 **旁觀者 403 / 404**；A3 例外轉 403 沒被吞；A4 user context 以登入者為準 |
| 順帶驗證 | V2（`uriInfo` 是否注入）、V3（`init()` 是否自動呼叫）、V5（有沒有全域 exception mapper） |
| **決策點** | 四項全過 → 進 Phase 3；**任一不過 → 停用 plugin 端點，退回純方案 A（零 Java），Phase 3–5 作廢** |

### 3.4 Phase 3 — 補齊聚合端點（2–3 天）

| 項目 | 內容 |
| --- | --- |
| 回答的問題 | 5 段資料與參數能不能與原廠同形同值？ |
| 做什麼 | items / interactions / messages / changeItems、參數轉發、錯誤處理、決定 §2.2 兩份 items 的做法 |
| 不做什麼 | 新增欄位、enrich、任何原廠沒有的行為、任何授權調整 |
| Exit criteria | 對拍 5 段逐欄位一致；分頁 / 排序 / `colKey` / filter 行為一致；JSON 形狀一致（V6、V7、V8） |
| 失敗怎麼辦 | 某段對不上 → 記錄差異並停下，**不要**為了讓它過而改語意或自己組資料 |

### 3.5 Phase 4 — 對拍與硬化（2–3 天）

| 項目 | 內容 |
| --- | --- |
| 回答的問題 | 授權矩陣、負向邊界、部署生命週期、效能過不過？ |
| 做什麼 | 4 角色 × 5 段、負向邊界、fail-closed 複測、部署 / 移除 / 覆蓋安裝、效能記錄 |
| 不做什麼 | 新功能、範圍擴大 |
| Exit criteria | 測試計畫 C / D / E 全過；驗收紀錄表填完；差異逐項有結論 |

### 3.6 Phase 5 — 收尾（1 天）

| 項目 | 內容 |
| --- | --- |
| 回答的問題 | 能不能安全交付？ |
| 做什麼 | 關掉或收斂診斷端點（plugin setting 開關，或改標 `@SystemAdmin`）、補文件、交付 zip |
| Exit criteria | 診斷端點在正式環境**不能**被一般使用者呼叫；文件與驗收紀錄齊全 |

### 3.7 工期合計

| Phase | 天數 |
| --- | --- |
| 0 環境 | 0.5 |
| 1 骨架與掛載 | 1 |
| 2 診斷（Go / No-Go） | 1–2 |
| 3 補齊聚合 | 2–3 |
| 4 對拍與硬化 | 2–3 |
| 5 收尾 | 1 |
| **合計** | **約 7.5–10.5 天**（不含環境等待與前端） |

### 3.8 診斷端點清單與規則（Phase 1–2）

| 端點 | 驗證什麼 | 預期 |
| --- | --- | --- |
| `GET /plugin/rest/identity-requests/ping` | plugin REST 掛載、授權註解生效 | 200；拿掉註解 → 被拒 |
| `GET /plugin/rest/identity-requests/diag/whoami` | user context 注入 | 回登入者 id / name / locale；換帳號要跟著變 |
| `GET /plugin/rest/identity-requests/diag/{requestId}` | 委派 + 原廠授權器 | 請求者 200；旁觀者 403；例外轉 403 |
| `GET /plugin/rest/identity-requests/diag/{requestId}/items`（Phase 3 才需要） | filter / 分頁 / `colKey` 是否自動沿用 `uriInfo` | 與原廠端點一致 |

三條規則：

1. **不得繞過原廠授權**——只回報原廠授權器的結果，不自己判斷可不可以看
2. **每個方法都要有授權註解**——沒標註直接被拒，正好當 fail-closed 的測試
3. **正式版要關掉**——用 plugin setting 開關或 `@SystemAdmin`，避免留下可被濫用的入口（Phase 5）

---

## 4. 程式骨架

### 4.1 診斷端點（Phase 1–2）

```java
package com.example.iiq.identityrequest;

import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.LinkedHashMap;
import java.util.Map;

import sailpoint.authorization.UnauthorizedAccessException;
import sailpoint.rest.plugin.AllowAll;
import sailpoint.rest.plugin.BasePluginResource;
import sailpoint.rest.ui.identityrequest.IdentityRequestResource;

@Path("/identity-requests")
@Produces(MediaType.APPLICATION_JSON)
public class IdentityRequestDiagResource extends BasePluginResource {

    @Override
    public String getPluginName() {
        return "IdentityRequestPlugin";
    }

    // Phase 1：只驗證掛載與授權註解
    @GET
    @Path("/ping")
    @AllowAll
    public Map<String, Object> ping() {
        return Map.of("ok", Boolean.TRUE);
    }

    // Phase 2：驗證 user context
    @GET
    @Path("/diag/whoami")
    @AllowAll
    public Map<String, Object> whoami() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("userName", getLoggedInUserName());
        out.put("locale", String.valueOf(getLocale()));
        return out;
    }

    // Phase 2：驗證委派與原廠授權器（只做 request 一段）
    @GET
    @Path("/diag/{requestId}")
    @AllowAll
    public Object diag(@PathParam("requestId") String requestId) {
        try {
            return new IdentityRequestResource(this, requestId).getIdentityRequest();
        } catch (UnauthorizedAccessException e) {
            throw new WebApplicationException(Response.Status.FORBIDDEN);
        }
    }
}
```

### 4.2 聚合端點（Phase 3）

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
- 若 JSON 形狀與原廠不一致（Phase 3 驗證），改為明確轉成 `{count, objects}`
- 是否需要自行呼叫 `init()`（`BaseListResource.init()` 會套 `WebUtil.getResultLimit()`）→ Phase 2 確認（V3）

---

## 5. manifest 與打包

| key | 值 | 必要性 |
| --- | --- | --- |
| `resourceClassNames` | 診斷與聚合 resource 的類別名 | **必要**（沒宣告就不會被 Jersey 註冊） |
| `minSystemVersion` / `maxSystemVersion` | 9.0 / 視情況 | 建議（避免升級後靜默壞掉） |
| `settings` | 診斷端點開關 | Phase 5 收斂診斷端點時使用 |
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

> **待實例驗證**：元素名大小寫與巢狀層級（jar 內無 DTD，DTD 是執行期動態產生）→ Phase 1 的首要目標。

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

對應 `identity-request-plugin-acceptance.md` §2.5 與 `identity-request-expected-behaviour.md` §5。**測試跟著 phase 走**，前一階不過就停。

| Phase | 測試項 |
| --- | --- |
| Phase 1 之前 | 本機靜態檢查（§6.8） |
| 0 | 驗收計畫 L0 環境清單 |
| 1 | 掛載、`ping`、fail-closed（拿掉註解應被拒） |
| 2 | A1–A4 委派四項 + V2 / V3 / V5 |
| 3 | B 契約對拍（5 段 + 分頁 / 排序 / colKey / filter） |
| 4 | C 授權矩陣、D 負向邊界、E 部署生命週期、效能記錄 |
| 5 | 診斷端點已關閉、文件與驗收紀錄齊全 |

### 6.1 委派四項（Phase 2，決定混合方案成不成立）

| # | 測什麼 | 預期 | 不通過代表 |
| --- | --- | --- | --- |
| A1 | 請求者打端點 | 200，資料齊全 | classloader 拿不到原廠 resource → 退回純方案 A |
| A2 | **旁觀者**打同一 requestId | 403 / 404（**絕不能 200**） | 授權沒委派成功 → 立刻停用端點 |
| A3 | 例外是否被吞 | `UnauthorizedAccessException` → 403 | 資安缺口 |
| A4 | user context | locale / 顯示名稱 / 日期格式以**登入者**為準 | context 掉了 → 退回純方案 A |

### 6.2 契約對拍（Phase 3，同一筆 request，原廠 5 支 vs 聚合端點）

- 逐欄位 JSON diff：基本資料（含 `policyViolations`）、`items`（`colKey` 三組）、`interactions`（含 `workItemId` / `hasWorkItemAccess`）、`messages`（只有 `type` 與 `messageOrKey`）、`changeItems`（`groupBy=provisioningEngine`）
- 分頁與排序：`start` / `limit` / `sort` 結果一致；`limit=99999` 的截斷行為一致
- filter：`compilationStatus` 的 `Equals Filtered` 與 `NotEquals ["Expansion"]` 都要正確，省略 `property` 欄位仍可用
- 聚合端點**不得**多出或改寫既有欄位語意

### 6.3 授權矩陣（Phase 4，4 角色 × 5 段）

請求者 / 審批者 / 旁觀者 / 系統管理員各打一次同一 requestId，記錄 status：

- 預期：請求者 ✓、審批者 ✓、旁觀者 ✗（403/404）、管理員 ✓
- **每一格都要與原廠端點一致**，plugin 端點不得比原廠寬
- 列表端點另外注意：它本身不做物件過濾（`AllowAllAuthorizer` + `LcmEnabledAuthorizer`），「只看得到自己相關的請求」完全靠 service 層查詢條件，必須實測

### 6.4 負向與邊界（Phase 4）

- 不存在的 `requestId` → 404
- 畸形參數（壞掉的 filter JSON、非法 `sort`）→ 400，不是 500
- 未登入 / session 過期 → 401
- 故意拿掉某個方法的授權註解 → 應被 `PluginAuthorizationFilter` 拒絕（fail-closed 複測）；同時確認每個方法都有標註
- 確認端點**沒有**順手開放取消、附件、留言、表單

### 6.5 部署與生命週期（Phase 4）

- plugin zip 可安裝、`resourceClassNames` 有被註冊
- 停用 / 移除 plugin 後，原廠 `identityRequest.jsf` 完全正常
- 覆蓋安裝新版本無殘留舊檔
- `minSystemVersion` / `maxSystemVersion` 設對

### 6.6 效能（Phase 4）

- 聚合端點 vs 前端平行打 5 支原廠端點的總時間比較
- 大量 items 下的回應時間（門檻數字尚未訂定，先記錄）

### 6.7 判定原則與證據

- 「✗」必須拿到 403 / 404；**拿到 200 就是資安缺口，立刻停下來**
- 「✓」拿到 403 記錄為「原廠較嚴」再評估
- 每項證據：URL + HTTP status + 回應片段，填進驗收計畫 §9 紀錄表
- 對拍用 JSON diff 腳本，差異逐項有結論

### 6.8 本機能做的靜態檢查（不用實機，Phase 1 之前就能做）

- 每個 resource 方法都有授權註解
- `@Path` / `@Produces` 正確、類別可被 `resourceClassNames` 參照
- 編譯與封裝通過（9.0 是 Jakarta EE，import 一律 `jakarta.*`）

---

## 7. 風險與退回條件

| # | 風險 | 影響 | 緩解 |
| --- | --- | --- | --- |
| R1 | plugin classloader 取不到原廠 resource | 端點完全不能用 | Phase 2 先驗；不成立就退回純方案 A |
| R2 | 委派後 user context 不是登入者 | 越權或看到別人的資料 | A4 驗證；不成立就退回純方案 A |
| R3 | `UnauthorizedAccessException` 沒有 mapper，變成 500 | 錯誤狀態不正確 | 端點明確轉 403（事實 #12）；Phase 2 驗證 |
| R4 | plugin 端點沒有自動呼叫 `init()` / 沒有注入 `uriInfo` | filter 與分頁失效 | Phase 2 確認（V2 / V3）；必要時自行呼叫 `init()` |
| R5 | manifest 元素名不確定（jar 無 DTD） | Phase 1 卡住 | 用最小 manifest 試裝，這就是 Phase 1 的目的 |
| R6 | 原廠 resource 建構子簽章在 9.x 升級後改變 | 編譯 / 執行失敗 | `minSystemVersion` / `maxSystemVersion`；升級先在測試實例驗 |
| R7 | 為了湊兩份 items 而自己組 filter | 繞過原廠語意與授權 | 禁止；改用 §2.2 的兩種做法 |
| R8 | 診斷端點被留在正式環境 | 可被濫用的入口 | Phase 5 關掉或收斂為 `@SystemAdmin` |
| R9 | 聚合端點被誤當成可以順便加功能的地方 | 授權面擴大 | 每新增一支端點都要重跑 A2 / A3 / A4 與 fail-closed 檢查 |

**退回條件**：Phase 2 的 A1 / A2 / A4 任一不成立 → 放棄 plugin 端點，退回純方案 A（前端直接打原廠 5 支，零 Java）。此時 API 規格 §2.3 整節作廢。

---

## 8. 待實例驗證清單

| # | 項目 | 在哪個 phase |
| --- | --- | --- |
| V1 | `manifest.xml` 元素名與巢狀層級（`resourceClassNames` 等） | Phase 1 |
| V2 | plugin REST 是否自動注入 `request` / `headers` / `uriInfo` 到 `BaseResource` 欄位 | Phase 2 |
| V3 | plugin REST 是否自動呼叫 `BaseListResource.init()`（套用 `getResultLimit()`） | Phase 2 |
| V4 | 委派後 `authorize()` 用的是不是登入者的 `UserContext` | Phase 2（A4） |
| V5 | plugin REST 是否有全域 exception mapper（決定 403 要不要自己轉） | Phase 2 |
| V6 | `ListResult` 放進 Map 後的 JSON 形狀是否與原廠一致 | Phase 3 |
| V7 | filter 參數在聚合端點上是否與原廠完全同義 | Phase 3 |
| V8 | 兩份 items（Request / Filtered）的最終做法（§2.2） | Phase 3 |
| V9 | 效能門檻的具體數字 | Phase 4 |
| V10 | 診斷端點的關閉方式（plugin setting 或 `@SystemAdmin`） | Phase 5 |

---

## 9. 若之後要再加端點

每一支新端點都必須符合：

1. 只做聚合 / 轉換 / 補充，不新增授權規則
2. 授權一律委派原廠 resource 或原廠授權器，不自己判斷
3. 每個方法都有授權註解（fail-closed）
4. 重跑 A2 / A3 / A4 與 fail-closed 檢查
5. 在 `identity-request-plugin-api-spec.md` §2.2 的分工表登錄，說明為什麼不能走原廠端點

目前**沒有**規劃第二支端點；列表、附件、留言、角色 / MA 詳情、表單、取消、提醒全部走原廠端點。
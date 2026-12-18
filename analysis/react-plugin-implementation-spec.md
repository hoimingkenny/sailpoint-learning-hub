# React Plugin 實作規格（Identity Request 頁重寫）

## 簡介（5 分鐘版）

**這份文件講什麼**：早期 L2 實作規格——自訂 JAR 直接呼叫原廠 service 層。
**結論**：L2 決策已由混合方案取代；plugin 託管模型、執行環境變數、manifest key 的靜態分析仍可參考。
**你需要知道**：不要依 §10 與 §11 實作。
**狀態**：歷史紀錄，已被取代。

> ⚠️ **狀態：已被取代（2026-12-18）**
> 本文件是早期方案（自訂 JAR 直接呼叫原廠 service 層，簡稱 L2）的紀錄，**不是現行決策**。現行決策為**混合方案**：資料與授權一律走原廠 `/ui/rest/*`，plugin 只加 1 支委派原廠 resource 的聚合端點。權威文件：`identity-request-plugin-api-spec.md` §2、`identity-request-expected-behaviour.md`。保留原因：§1 plugin 託管模型、§2 執行環境變數、§11.1 manifest key 的靜態分析仍可參考。

路徑決策：**plugin only + 自帶 React SPA**，後端邏輯完全沿用 IdentityIQ。
本文是**實作規格（契約）**，不是程式碼。

> **後端層決策（歷史，已由混合方案取代）：採 L2** —— 自訂 JAR 呼叫原廠 `sailpoint.service.identityrequest.*` service 層取得原廠 DTO，再 enrich（補 description 等欄位）後回傳。
> 現行做法改為**委派原廠 REST resource**（`new IdentityRequestResource(this, requestId)` 等），不自己呼叫 service 層，見 `identity-request-plugin-api-spec.md` §2.3。
> 不採 L3（自己從物件模型組裝）：L3 要重做 LCM 語意（compilationStatus / operation / interactions / scoping / 取消規則），成本 2–4 週且會有看不見的正確性風險。
> 詳見 §10.7。

> 保留的顧慮（已確認後按此路徑進行）：React 拿不到 IIQ 現成的 `sp-card-list` / `sp-data-table` / `sp-modal` / `sp-more-less-toggle` / IIQ 的 CSS class，
> 這 8 類元件與視覺要自己寫。但 **後端、設定、i18n、權限、資料格式全部可重用**，而且 IIQ 9.0 的 AngularJS 已 EOL，自建前端在長期是對的方向。

---

## 1. Plugin 結構

```
my-plugin.zip
├── manifest.xml            # 必要的 Plugin XML 物件
├── ui/
│   └── page.xhtml          # fullPage 的內容（必要；PluginBean 找的就是 ui/page.xhtml）
├── app/                    # 你自己的前端資產
│   ├── bundle.js           # React bundle（build 產物）
│   └── style.css
└── lib/                    # 選用：自訂 REST 的 Java class
```

### 1.1 Plugin 頁面的託管模型（已驗證）

WAR 裡有 `plugins/pluginPage.xhtml`：

```xml
<ui:composition template="/ngAppPage.xhtml">
  <ui:define name="title"><h:outputText value="#{plugins.pageTitle}" /></ui:define>
  <ui:define name="headerItems"><ui:include src="../ui/scriptData.xhtml" /></ui:define>
  <ui:define name="body">
    <ui:include src="${plugins.pageIncludeUrl}" />
    <ui:fragment rendered="#{!plugins.pageFound}">
      ... plugin_page_not_found ...
    </ui:fragment>
  </ui:define>
</ui:composition>
```

**重點：**

- plugin 的 `ui/page.xhtml` 是被 **`<ui:include>` 進 JSF 頁面**的 → 完整的 JSF/Facelets 能力（EL、`<h:form>`、composite component 都可用）。
- 宿主是 `/ngAppPage.xhtml` → **跟 `identityRequest.jsf` 同一個 shell**：同樣的選單、header、quicklink、外觀、`scriptData.xhtml` 全域變數。
- `PluginBean`（`sailpoint.web.plugin.PluginBean`）的成員：`isPageFound` / `pageIncludeUrl` / `pageTitle`（預設 `plugin_full_page_default_title`）/ `isAuthRequired` / `getPageRight` / `getScriptUrls` / `getStyleSheetUrls`。
- 網址帶 `pn`（plugin name）與 `pid`（plugin id）query 參數（`pluginHelper.js` 就是從 `window.location.search` 讀 `pn` / `pid`）。
  → plugin 頁網址形如 `/identityiq/plugins/pluginPage.jsf?pn=<name>&pid=<id>`（**實際路徑在實例確認**）。
- plugin 靜態檔由 **Plugin Servlet**（`sailpoint.web.plugin.PluginServlet`，映射 `/plugin/*`）直接從 plugin zip 提供，並依副檔名給正確的 content type（`application/javascript` / `text/css` / `text/html` / `image/*`）。
  → **React bundle 的網址就是 `/identityiq/plugin/<pluginName>/bundle.js`**（`PluginHelper.getPluginFileUrl(pluginName, file)` 同樣的規則）。

### 1.2 manifest.xml

`sailpoint.object.Plugin` 的屬性（已從 class 驗證）：`ATT_FULL_PAGE`、`ATT_SNIPPETS`、`ATT_SETTINGS`、`ATT_SETTINGS_FORM_NAME`、`ATT_SETTINGS_PAGE_NAME`、`ATT_MIN_UPGRADABLE_VERSION`、`ATT_POLICY_EXECUTOR_CLASS_NAMES`、`ATT_RECOMMENDER_CLASS_NAMES`、`ATT_REST_RESOURCE_CLASS_NAMES`、`ATT_SCRIPT_PACKAGE_NAMES`、`ATT_SERVICE_EXECUTOR_CLASS_NAMES`、`ATT_TASK_EXECUTOR_CLASS_NAMES`。

`sailpoint.plugin.Snippet` 的屬性（已驗證）：`regexPattern`、`rightRequired`、`scripts`（list）、`styleSheets`（list）。
`sailpoint.plugin.FullPage` 的屬性：`title`。

**本 plugin 需要的兩段：**

1. `<FullPage title="..."/>` → 讓 `ui/page.xhtml` 成為可進入的頁面。
2. `<Snippets><Snippet regexPattern=".*identityRequest/identityRequest\.jsf.*"><scripts><String>app/bundle.js</String></scripts></Snippet></Snippets>`
   → 命中 `identityRequest.jsf` 時注入 React bundle（做導向 / 或直接就地接管）。

> 元素名與大小寫需在實例用最小 manifest 驗證一次（jar 內只有常數名，沒有 DTD 範例）。

---

## 2. React 端要拿到的執行環境（已驗證來源）

plugin 頁面由 `ngAppPage.xhtml` 承載，head 內含 `ui/scriptData.xhtml`，所以 **React bundle 執行時可以直接讀這些全域**：

| 需要 | 取值 | 來源 |
| --- | --- | --- |
| context path | `SailPoint.CONTEXT_PATH` | `scriptData.xhtml` |
| CSRF token | `SailPoint.XSRF_TOKEN`（或 `PluginHelper.getCsrfToken()`） | `scriptData.xhtml` / `pluginHelper.xhtml` |
| cookie | `CSRF-TOKEN` | `iiqScriptBase.xhtml` 設定 |
| 使用者 id | `SailPoint.CURR_USER_ID` | `scriptData.xhtml` |
| 使用者名稱 | `SailPoint.CURR_USER_NAME` / `CURR_DISPLAYABLE_USER_NAME` | `scriptData.xhtml` |
| locale | `SailPoint.CURR_USER_LOCALE` / `CURR_USER_LOCALE_TAG` | `scriptData.xhtml` |
| 權限旗標 | `SailPoint.configData.*` | `scriptData.xhtml` |
| 日期格式 | `SailPoint.DateFormat` / `DateTimeFormat` / `DateTimeZoneFormat` | `iiqScriptBase.xhtml` |
| plugin 開關 | `SailPoint.PLUGINS_ENABLED` / `ANGULAR_SNIPPET_ENABLED` | `scriptData.xhtml` |

**請求規則**：同源 → 瀏覽器自動帶 session cookie；每個非 GET 請求補 header `X-XSRF-TOKEN: <SailPoint.XSRF_TOKEN>`（`pluginHelper.js` 的既有做法）。

---

## 3. API 契約（後端邏輯全部沿用）

Base：`{ctx}/ui/rest`。列表回應格式為 **`{ count: number, objects: [...] }`**（`ListResultDTO`：`count` + `objects`，**沒有 `total` 欄位**）。

### 3.1 Identity Request

| 端點 | 方法 | 參數 | 回應 |
| --- | --- | --- | --- |
| `/identityRequests` | GET | `start`、`limit`、`sort`、`query`、篩選參數 | `{count, objects[]}` |
| `/identityRequests/filters` | GET | — | 篩選器定義 |
| `/identityRequests/{id}` | GET | — | IdentityRequest（含 `policyViolations`） |
| `/identityRequests/{id}/cancel` | POST | body `{comments}` | RequestResult |
| `/identityRequests/{id}/items` | GET | `start`、`limit`、`sort`、`groupBy`、`colKey`、`compilationStatus` filter | `{count, objects[]}` |
| `/identityRequests/{id}/changeItems` | GET | 同上 | `{count, objects[]}` |
| `/identityRequests/{id}/messages` | GET | `start`、`limit`、`sort` | `{count, objects[]}` |
| `/identityRequests/{id}/interactions` | GET | `start`、`limit`、`sort` | `{count, objects[]}` |
| `/identityRequests/{id}/items/{itemId}/managedAttributeDetails` | GET | — | ManagedAttribute（含 **description**） |
| `/identityRequests/{id}/items/{itemId}/roleDetails` | GET | — | RoleDetail |
| `/identityRequests/{id}/items/{itemId}/roleDetails/{roleId}/hierarchy` | GET | — | RoleDetail[] |
| `/identityRequests/{id}/email/{workItemId}/reminder` | GET | — | EmailTemplate |
| `/identityRequests/{id}/email/{workItemId}/reminder/send` | POST | body `{emailTemplate}` | — |

### 3.2 其他

| 端點 | 方法 | 用途 |
| --- | --- | --- |
| `/approvals/{id}/comments` | GET/POST | 審批留言（無 item 時） |
| `/approvals/{id}/items/{itemId}/comments` | GET/POST | 項目審批留言 |
| `/attachment` | — | 附件讀寫 |
| `/export/attachment/*` | GET | 附件下載 |
| `/configuration/uiconfig/accessRequest/attachment` | GET | 附件設定 |
| `/configuration/uiconfig/accessRequest/comment` | GET | 留言設定 |
| **`/configuration/uiconfig/entries?key=<columnConfigKey>`** | GET | **欄位設定（重要）** |
| `/messageCatalog` | GET | i18n 訊息字典 |

### 3.3 欄位設定怎麼用

`GET /ui/rest/configuration/uiconfig/entries?key=uiIdentityRequestItemsColumns` 回傳該 key 的 `ColumnConfig` 清單：

```
property | dataIndex | headerKey | renderer | sortable | hidden | width | minWidth | percentWidth | dateStyle | secondarySort
```

- `headerKey` 是 i18n key → 搭配 `/messageCatalog` 翻譯。
- `renderer` 是 IIQ 內建的 AngularJS renderer 名稱（`spIdentityRequestItemDetailsLink`、`spMoreLessToggleEncodedColumn`、`spIdentityRequestItemClassificationIcon`、`spIdentityRequestItemOperation`…）→ **React 版無法直接執行這些 renderer**，要自己對應實作（見 `4）。
- 8 個 key：`uiIdentityRequestCardColumns`、`uiIdentityRequestItemsColumns`、`uiIdentityRequestItemsPasswordColumns`、`uiIdentityRequestItemsIdentityColumns`、`uiIdentityRequestPolicyViolationsColumns`、`uiIdentityRequestMessagesColumns`、`uiIdentityRequestInteractionsColumns`、`uiIdentityRequestChangeItemsColumns`。
- **items 表格用哪個 key 由請求類型決定**：密碼類（ForgotPassword / ExpirePassword / PasswordsRequest）→ Password；建立/編輯身分 → Identity；其餘 → 一般。

→ **重點：React 版讀同一份 UIConfig，所以「管理員改設定、新 UI 跟著變」這個性質可以保留。**

---

## 4. 你要自己重寫的部分（React 會多出來的）

| 原廠元件（AngularJS） | React 版要自己做 | 難度 |
| --- | --- | --- |
| `sp-card-list` | 卡片列表 + 分頁 + 搜尋 + 排序 + 篩選 UI | 中 |
| `sp-data-table` | 表格 + 排序 + 分頁 + 欄位偏好 | 中 |
| `sp-modal` | 對話框（取消請求、留言、policy violation、role/entitlement 明細） | 中 |
| `sp-more-less-toggle` | 長文截斷（審批留言可能很長） | 低 |
| `spTranslate` / `spDate` | i18n 與日期格式化（資料可從 REST 拿，格式邏輯要自己接） | 低 |
| `sp-column-data` | 依 `renderer` 欄位決定怎麼顯示 | 低–中 |
| `sp-classification-icon` | 分類圖示（元件在 Angular 18 那套；React 版可用純文字 + 同色點） | 低 |
| IIQ CSS（`.panel` / `.data-table` / `.sp-page-header` / `.bg-light`…） | **自帶 design system，或直接引用 IIQ 的 CSS 檔** | 中 |

**可以減少的工作**：直接 `<link>` 引用 IIQ 的 `/identityiq/ui/css/*.css`（`theme.css`、`application.css`、`ui-custom.css`…）與 `/identityiq/css/brand/style.css`，至少視覺不會跟整個 IIQ 脫節。

---

## 5. 建議的 React 結構

```
ui/page.xhtml
  <div id="ir-root"></div>
  <script src="#{base.requestContextPath}/plugin/<pluginName>/bundle.js"></script>

app/src
  api/          ← identityRequests.ts / approvals.ts / attachment.ts / uiconfig.ts / i18n.ts
  models/       ← IdentityRequest / Item / Interaction / ChangeItem / Message
  components/   ← CardList / DataTable / Modal / MoreLess / ColumnData
  hooks/        ← usePagedQuery / useColumnConfig / useTranslate
  routes/       ← /requests 與 /request/:requestId
```

- **不要**把 React 掛進 `identityRequest.jsf` 跟原廠 AngularJS app 共存（兩個 router、兩個狀態機、且 `.sp-ui-app` 必須唯一，`AppInitializer` 會直接 throw）。
- 建議：**plugin 頁 = 新 React 頁**，舊 `identityRequest.jsf` 由 snippet 導向過去並保留 hash。

---

## 6. 從 `identityRequest.jsf` 導向（含 hash 對應）

| 舊 URL | 新 React route |
| --- | --- |
| `identityRequest.jsf#/requests` | `/plugin/<name>/ui/page.jsf#/requests` |
| `identityRequest.jsf#/request/0000008951` | `/plugin/<name>/ui/page.jsf#/request/0000008951` |

- 舊頁是 **hash routing**（`$locationProvider.hashPrefix("")`、html5Mode 未開），所以 hash 是唯一的路由來源 → **導向時把 `location.hash` 原樣帶過去**即可。
- 導向來源有 3 個：`scripts/sailpoint/web/certification/AccessRequestStatusGrid.js`、`SailPointBundle.js` 的 work item 模組（完成工作項目後導回）、以及使用者直接輸入網址。**全部都要能導。**
- 實作：在 snippet 裡 `location.replace(pluginPageUrl + location.hash)`；或在 React 裡讀 `pn` / `pid` query 參數（`pluginHelper.js` 的既有慣例）。
- 建議保留舊頁可回（放一個「返回原版檢視」連結），並在 plugin 設定裡開關切換。

---

## 7. 描述（description）怎麼來

items DTO **沒有 description**。兩個做法：

| | 做法 | 成本 | 說明 |
| --- | --- | --- | --- |
| A | plugin 自訂 REST：一次回傳 enriched items | 中（要寫 Java，9.0 用 `jakarta.*`） | `sailpoint.rest.plugin.BasePluginResource`（已驗證：需實作 `getPluginName()`；另可用 `authorize(Authorizer...)`、`getSettingString/Bool/Int/Secret` 等） |
| B | React 端逐筆呼叫 `managedAttributeDetails` | 低 | N+1；詳情頁 items 多時會慢 |

→ 建議 A。REST 掛在 `/plugin/rest/*`（`sailpoint.rest.plugin.SailPointPluginRestApplication`）。

---

## 8. 建置流程

- 前端用 Vite / webpack 產出單一 `bundle.js`（IIQ 內頁不需要 module federation，SPA 自己路由即可）。
- **不建議**在 plugin 內使用 ESM dynamic import 走 IIQ 的 SystemJS（`ui/jspm.config.js` 的 map 是給產品用的，plugin 走自己的靜態檔最單純）。
- 產出的 `bundle.js` 直接放進 plugin zip 的 `app/`，由 Plugin Servlet 提供。
- CI：前端 lint/test/build → 打包 zip → 目標 IIQ 實例安裝（gear → Plugins → New）。plugin zip 是 `.zip` 或 `.pack`（web.xml 有 `*.pack` 映射）。

---

## 9. 待驗證清單（第一個 spike 要打掉）

1. manifest.xml 的元素名與大小寫（`FullPage` / `Snippets` / `Snippet` / `scripts` / `styleSheets` / `regexPattern` / `rightRequired`）—— 用最小 manifest 裝一次確認。
2. plugin 頁的實際網址與 `pn` / `pid` 參數格式。
3. `/plugin/rest/*` 的授權行為（session + OAuth filter 是否都吃）。
4. `/ui/rest/configuration/uiconfig/entries` 的回應格式（`ColumnConfig` 欄位名）。
5. `/ui/rest/messageCatalog` 的參數與回應格式。
6. 從舊頁導向時 hash 是否完整保留（舊頁是 `#` 開頭，不是 `#!`）。


---

## 10. 自訂 JAR：把後端組裝邏輯搬進 plugin

### 10.1 先講結論

**可以，而且你其實不需要「複製」邏輯——原廠的邏輯已經被抽成 public 的 service 層，plugin JAR 可以直接呼叫它們，再把 DTO enrich 成前端要的形狀。**

原廠那 18 個端點背後的組裝邏輯在 `identityiq.jar` 裡：

| 類別 | 角色 |
| --- | --- |
| `sailpoint.service.identityrequest.IdentityRequestService` | 核心服務（approval summary 排序、message 排序、item context） |
| `sailpoint.service.identityrequest.IdentityRequestListService` | 列表：`getIdentityRequests`、`searchFilters`、`countResults`、`getDto`、`createQueryOptions` |
| `sailpoint.service.identityrequest.IdentityRequestItemListService` | 項目列表（含 `IdentityRequestItemListColumnSelector`） |
| `sailpoint.service.identityrequest.IdentityRequestItemService` | 單一項目 |
| `sailpoint.service.identityrequest.IdentityRequestDTO` | request DTO（含 `PolicyViolation` 內部類） |
| `sailpoint.service.identityrequest.IdentityRequestItemDTO` | item DTO（含 `ApprovalItemSummary`、`Operation` 內部類） |
| `sailpoint.service.identityrequest.ApprovalSummaryDTO` | 審批互動 DTO |

這些類被 `sailpoint.rest.ui.identityrequest.*Resource` 跨 package 使用 → **都是 public**，plugin classloader 看得見。

### 10.2 三個層級

| | 做法 | Java 量 | 拿到什麼 | 風險 |
| --- | --- | --- | --- | --- |
| L1 | **完全不寫 Java**，React 直接打原廠 `/ui/rest/identityRequests*` | 0 | 原廠資料（沒有 description） | 最低 |
| **L2** | **自訂 JAR + 呼叫原廠 service 層，再 enrich DTO** | 中 | 原廠全部篩選/排序/分頁/計數邏輯 **+ 你要加的欄位** | 中（依賴 public service 類） |
| L3 | 從物件模型自己組（`sailpoint.object.IdentityRequest` / `IdentityRequestItem` / `WorkItem` / `ApprovalSet` / `ProvisioningRequest` + `sailpoint.api.SailPointContext`） | 大 | 完全自訂 | 高（篩選/排序/分頁全要重寫 + 升級最脆） |

**推薦 L2。**

### 10.3 L2 的具體做法

```java
// plugin JAR 內
package com.mycompany.iiq.identityrequest;

import sailpoint.rest.plugin.BasePluginResource;

public class IdentityRequestResource extends BasePluginResource {
    @Override
    public String getPluginName() { return "MyIdentityRequestPlugin"; }

    // @Path("/identityRequests") + @GET / @POST 等 JAX-RS 註解
}
```

- 掛在 `/plugin/rest/*`（`sailpoint.rest.plugin.SailPointPluginRestApplication` 會讀 manifest 裡宣告的 resource 類 → `getResourceClassNames()` → `registerClasses`）。
- 內部呼叫 `IdentityRequestListService.getIdentityRequests(...)` / `IdentityRequestItemListService` / `IdentityRequestService` 取得**原廠 DTO**，再把 DTO 換成你自己的 JSON 形制（加上 description、owner、classification、risk 等）。
- `BasePluginResource` 現成可用：`authorize(Authorizer...)`、`getSettingString/Bool/Int/Secret/MultiString/MultiObject`、`getConnection()`（plugin 自己的資料庫）、`getLoggedInUserRights()`、`getLoggedInUser()`、`getUserTimeZone()`、`getLocale()`。
- 授權註解：`@RequiredRight`、`@SystemAdmin`、`@AllowAll`、`@Deferred`（都在 `sailpoint.rest.plugin` 套件）。

**四個區塊對應到哪裡：**

| 你要顯示的 | 來源 |
| --- | --- |
| access request details | `IdentityRequestService` → `IdentityRequestDTO`（含 policyViolations、messages） |
| request items | `IdentityRequestItemListService` → `IdentityRequestItemDTO`（含 Operation、ApprovalItemSummary） |
| interactions | `IdentityRequestService` 的 approval summary 排序 + `ApprovalSummaryDTO` |
| provisioning engine（changeItems） | `ProvisioningRequest` / `ProvisioningProject`（原廠對應 `IdentityRequestChangeItemListResource`） |

### 10.4 這同時解決 description 問題

原廠 `IdentityRequestItemDTO` 沒有 description → L2 在組裝時補上（從 `ManagedAttribute` / `Role` 取），**一次請求回傳，沒有 N+1**。這是原廠端點做不到、又不需要碰原廠程式碼的做法。

### 10.5 Plugin JAR 的限制（要寫進設計）

1. **必須在 manifest 宣告**，否則不會被載入：
   - `ATT_REST_RESOURCE_CLASS_NAMES`（REST 資源類）
   - `ATT_SCRIPT_PACKAGE_NAMES`、`ATT_POLICY_EXECUTOR_CLASS_NAMES`、`ATT_SERVICE_EXECUTOR_CLASS_NAMES`、`ATT_TASK_EXECUTOR_CLASS_NAMES`、`ATT_RECOMMENDER_CLASS_NAMES`（其他用途）
2. **classloader 隔離**：`PluginsUtil.getPluginClassLoader(...)` → 能用 public 的產品類，但 internal / 非 public 的不保證。`sailpoint.service.identityrequest.*` 是 public 但屬於「內部服務層」，升級可能變動 → **manifest 設 `minSystemVersion` / `maxSystemVersion`**，讓升級直接報錯而不是靜默壞掉。
3. **Jakarta EE**：9.0 用 `jakarta.*`（不是 `javax.*`）。
4. **打包**：用 Apache Ant（`build.xml` + `build.properties`）編譯 class → `.jar` → 與前端資產一起 zip 成 plugin。
5. **不要用 plugin 的資料庫**存 identity request 資料（那是 `getConnection()` 給的 plugin 專用 DB）——直接讀 IdentityIQ 的物件模型。

### 10.6 JAR 與 React 的分工

| | Java JAR（L2） | React |
| --- | --- | --- |
| 職責 | 組裝資料、enrich 欄位、權限過濾 | 呈現、分頁/排序 UI、欄位設定（讀 UIConfig）、i18n、hash 路由 |
| 契約 | `/plugin/rest/identityRequests*` 回傳你自己的 JSON | 依契約呼叫 |
| 變動頻率 | 少（資料面） | 多（UI 面） |

→ **Java 端點不要塞 UI 邏輯**（不要回傳 HTML、不要算寬度）；React 端不要碰業務規則。這樣兩邊都能獨立測試。


### 10.7 L2 vs L3 的真正差別：誰負責 LCM 語意

**L2 直接拿到的 DTO 欄位（已從 class 驗證，共 77 個 getter）：**

| DTO | getter 數 | 內容 |
| --- | --- | --- |
| `IdentityRequestItemDTO` | 32 | `getOperation`、`isRole` / `isEntitlement`、`hasManagedAttribute`、`getCompilationStatus`、`getApprovalState`、`getProvisioningState`、`getApprovalItemSummaries`、`getClassificationNames`、`getProvisioningEngine`、`getRetries`、`getProvisioningRequestId`、`getAttachmentConfigList`、`getAttachments`、`getRequesterComments`、`getAssignmentId`、`isCanViewAttachments`、`getDisplayableAccountName`… |
| `IdentityRequestDTO` | 26 | `getItems` / `getItemDTO`、`getInteractions`、`getPolicyViolations` / `getPolicyViolationMaps`、`getCompletionStatus`、`getExecutionStatus`、`getPriority`、`getState`、`getType`、`getRequesterDisplayName`、`getTargetDisplayName`、`getExternalTicketId`、`getCreatedDate`、`getEndDate`、`getTerminatedDate`、`getVerificationDate`、`isCancelable`、`hasNext`… |
| `ApprovalSummaryDTO` | 19 | `getOwner` / `getOwnerDisplayName`、`getDescription`、`getOpenDate` / `getCompleteDate`、`getStatus` / `getStateKey`、`getComments`、`getItems`、`getApprovalSet`、`getWorkItemId` / `getWorkItemName` / `getWorkItemArchiveId`、`hasWorkItemAccess`、`getApprovalItemCount`… |

**注意：`IdentityRequestItemDTO` 沒有 `getDescription`** → 確認 description 是唯一（或其中一個）必須 enrich 的欄位。

**這些欄位不是「單純的資料」，是原廠算好的 LCM 語意：**

| 欄位 | 語意 | L3 要自己做什麼 |
| --- | --- | --- |
| `getCompilationStatus` | `Filtered` = 項目被 compilation policy 濾掉；`Expansion` = 由 role expansion 產生 | 重跑 policy engine + role expansion |
| `getOperation` | Set / Add / Remove / Revoke / Retain / Create / Modify / Delete / Enable / Disable / Unlock / Lock | 從 ProvisioningPlan 推導 |
| `getApprovalState` / `getProvisioningState` | 審批與供應狀態 | 從 ApprovalSet / WorkItem / TaskResult 推導 |
| `getInteractions` | 審批互動 | 從 WorkItem + ApprovalSet + WorkflowCase + TaskResult + AuditEvent + Comment 組出 |
| `isCancelable` | 此 request 現在能不能取消 | 重寫取消規則 |
| `hasWorkItemAccess` | 使用者能不能看該工作項目 | 重寫權限判斷 |

**對照表：**

| | L2（沿用原廠 service） | L3（自己從物件模型組） |
| --- | --- | --- |
| 篩選 / 排序 / 分頁 / 計數 | 原廠（`UserContext` + `Filter` + `QueryOptions`） | 你 |
| scoping（誰看得到哪些 request） | 原廠（workgroup / dynamic scope / rights） | 你重做 |
| item 的 LCM 語意 | 原廠已算好 | 你重跑 policy engine |
| interactions 組裝 | 原廠 | 你重組 |
| DTO 形狀 | 原廠 DTO（77 欄）+ 你 enrich | 你自己定義 |
| 依賴的產品 API | `sailpoint.service.identityrequest.*`（public 但屬**內部服務層**，升級會變） | `sailpoint.object.*` + `sailpoint.api.SailPointContext`（**資料模型**，很穩） |
| 你的程式碼量 | 1–3 天 | 2–4 週 |
| 出錯風險 | 低（行為等同原廠） | 高（細節不等於原廠就會出錯，且這些錯誤在 demo 看不出來，在稽核/合規才爆） |
| 能做原廠做不到的事 | ✗（不能改變原廠的查詢語意；可自訂的 filter 受 `IdentityRequestListFilterContext` 限制） | ✓（跨物件聯合查詢、自訂聚合/分組、不同 scoping 規則） |

**結論：**

1. **能力天花板：L3 可以做到 L2 的所有事（理論上），甚至更多。** 但多出來的是「重做 LCM 語意的正確性」，不是「功能」。
2. 目標是「做一個跟 identity request 一樣的頁面」→ **L2**。L3 只是用 2–4 週換一個「行為幾乎一樣但可能微妙不同」的東西。
3. 目標是「做一個 identity request 沒有的頁面」（跨 request 儀表板、IdentityRequest + ProvisioningRequest + WorkItem 聯合查詢、自訂聚合）→ **L3**。L2 做不到，因為原廠 service 的查詢語意是固定的。
4. **中間路線（建議）**：L2 為主，enrich 欄位時直接讀物件模型取 `ManagedAttribute` / `Role` 的 description → 用到穩定的資料模型 API，卻不用重做 LCM 語意。


---

## 11. L2 建置計畫（歷史，已由混合方案取代）

### 11.1 已驗證的 manifest key（從 `sailpoint.object.Plugin` class 抽出）

| key | 用途 | 本 plugin 要用嗎 |
| --- | --- | --- |
| `fullPage` | 宣告 fullPage 頁面（內含 `title`） | **要** |
| `snippets` | 宣告 snippet（`regexPattern` / `rightRequired` / `scripts` / `styleSheets`） | **要**（用來命中 `identityRequest.jsf` 做導向） |
| `resourceClassNames` | 宣告 REST resource 類 → 掛在 `/plugin/rest/*` | **要**（L2 的 Java 端） |
| `scriptPackageNames` | 宣告給 BeanShell 用的 Java package | 要（若之後寫 rule/scriptlet） |
| `scriptPackages` | 同上（舊名，help 文件用的是這個） | 二選一，兩個 key 都存在 |
| `policyExecutorClassNames` / `serviceExecutorClassNames` / `taskExecutorClassNames` / `recommenderClassNames` | 各類執行器類 | 暫不需要 |
| `minSystemVersion` / `maxSystemVersion` | 版本區間（防止升級後靜默壞掉） | **要** |
| `minUpgradableVersion` | 可升級的最低版本 | 視需要 |
| `settings` / `settingsForm` / `settingsPage` | plugin 設定 | 視需要 |
| `rightRequired` | 頁面需要的權限 | **要**（與原廠頁一致：`rights="*"` 或指定） |

**list 的 XML 形狀**（9.0 內建 help《Plugin Java Classes》確認）：

```xml
<entry key="scriptPackages">
  <value>
    <List>
      <String>com.acme.classy.util</String>
    </List>
  </value>
</entry>
```

> **仍待實例驗證**：`<snippets>` 內部條目的元素名（`<Snippet>` 還是小寫形式）、以及 `fullPage` / `resourceClassNames` 的巢狀層級。jar 內沒有 DTD（DTD 是執行期由 `sailpoint.tools.xml.DTDBuilderImpl` 動態產生），靜態分析到此為止。→ 這是 spike 1 的首要目標。

### 11.2 交付物清單

```
plugin/
├── manifest.xml
├── build.xml + build.properties        # Ant：編譯 Java → .jar → 打包 .zip
├── ui/page.xhtml                       # fullPage 宿主（React mount point + bundle script）
├── lib/identityrequest-plugin.jar      # L2 的 Java 端（Ant 產出）
└── app/
    ├── bundle.js                       # React build 產物
    └── style.css
```

### 11.3 建置順序（4 個 spike，每個都有驗收條件）

| Spike | 內容 | 驗收條件 | 風險 |
| --- | --- | --- | --- |
| **1. Manifest + 空 plugin** | 只有 `manifest.xml`（含 `fullPage` + 一個空的 `ui/page.xhtml`）+ `ui/page.xhtml` 印出 hello | plugin 能安裝、頁面能開、**順便把 manifest 元素名與 plugin 頁網址釘死** | 最低，但不做就不知道 manifest 怎麼寫 |
| **2. L2 Java 端** | 一支 `IdentityRequestResource extends BasePluginResource`，回傳 `GET /plugin/rest/identityRequests`（先不做 enrich） | React 能打出「和原廠一模一樣」的列表（同一份篩選/排序/分頁/計數） | 中：service 類簽章、UserContext 取法、權限 |
| **3. React 列表 + 欄位設定** | 列表頁（卡片或表格）、讀 `/ui/rest/configuration/uiconfig/entries` 的欄位設定、`/messageCatalog` 的 i18n | 欄位由 UIConfig 驅動；改 UIConfig 後重新整理即生效 | 低 |
| **4. enrich + 詳情頁 + 導向** | Java 端補 description；React 詳情頁（items / interactions / changeItems / messages / policy violations / 附件 / 留言 / 取消）；snippet 導向並保留 hash | 詳情頁功能與原廠等價 + 描述欄出現 | 中高：細節最多 |

**順序理由**：Spike 1 先把「manifest 元素名 + plugin 頁網址」這類靜態分析答不了的問題釘死（成本最低、風險最高的不確定性）；Spike 2 先證明 L2 可行（如果 service 層不可用，整條路要改）；Spike 3、4 才是純前端工作。

### 11.4 L2 的 Java 端契約

```
GET  /plugin/rest/identityRequests              → { count, objects[] }   （與原廠同形）
GET  /plugin/rest/identityRequests/{id}          → IdentityRequest JSON
GET  /plugin/rest/identityRequests/{id}/items    → { count, objects[] }
GET  /plugin/rest/identityRequests/{id}/changeItems
GET  /plugin/rest/identityRequests/{id}/messages
GET  /plugin/rest/identityRequests/{id}/interactions
POST /plugin/rest/identityRequests/{id}/cancel   （body: { comments }）
```

- 回應形狀刻意與原廠 `/ui/rest/identityRequests*` 一致 → React 的 api 層可以直接沿用／對照。
- **enrich 只加欄位、不改既有欄位語意**（避免前端兩邊對不起來）。
- 授權：沿用原廠語意（頁面 `rights="*"`；取消、附件、工作項目各自授權），用 `@RequiredRight` / `@SystemAdmin` / `@AllowAll` 表達。

### 11.5 未驗證清單（縮減後，全部在 spike 1–2 解決）

1. `<snippets>` 內部元素名、`fullPage` / `resourceClassNames` 的巢狀層級 → **Spike 1**
2. plugin 頁實際網址與 `pn` / `pid` 參數格式 → **Spike 1**
3. `IdentityRequestListService` / `IdentityRequestItemListService` 的建構子簽章與 `UserContext` 取法 → **Spike 2**
4. `/plugin/rest/*` 的授權行為（session + OAuth filter） → **Spike 2**
5. `/ui/rest/configuration/uiconfig/entries` 與 `/messageCatalog` 的回應格式 → **Spike 3**
6. 從舊頁導向時 hash 是否完整保留（舊頁是 `#` 開頭不是 `#!`） → **Spike 4**


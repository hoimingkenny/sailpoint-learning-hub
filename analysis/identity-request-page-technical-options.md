# `/identityiq/identityRequest/identityRequest.jsf` 改造技術方案（重新評估）

> ⚠️ **狀態：歷史方案分析（2026-12-18）**
> 本文件是介入原廠 AngularJS 頁面的方案評估，**結論已由混合方案取代**（plugin only + 自建 React SPA，資料走原廠 `/ui/rest/*`）。保留作背景與取捨紀錄，不要依此實作。

目標頁面：**IdentityIQ 9.0 的 Identity Requests 頁**（URL `/identityiq/identityRequest/identityRequest.jsf`）。
本文只做方案可行性分析，不含開發。約束：**plugin only，不修改原廠 WAR**。

驗證基礎：`~/Downloads/identityiq-9/identityiq.war`（8,046 entries，2026-10 build）。以下每一項都來自檔案本身，不是文件推測。

---

## 0. 結論先行

1. 這一頁是 **「JSF 外殼 + AngularJS 1.9.10 應用」**。JSF 檔只有 57 行、沒有任何業務 markup；真正的 UI 是 `SailPointClassicBundle.js` 裡的 **21 個 AngularJS component**。
2. **先前分析的「方案 D：`$templateCache` 覆寫」在這一頁不成立。** 這一頁的模板是 **inline 寫在 component 定義裡**（`template: c`），不是 `templateUrl`；只有 2 個 modal dialog 走 `$templateCache`。這是與 access request 頁最大的差異，也是必須重新思考的原因。
3. 但這一頁有兩個 access request 頁沒有的優點：**只有 3 個 ui-router state**（版面覆寫點很乾淨），而且 **外掛 snippet 會在 Angular bootstrap 之前執行**（bootstrap 被 `ready()` + locale script 的網路請求往後推）。
4. 因此有四個乾淨的介入點：**component decorator**、**state 重宣告**、**bootstrap 接管**、**CSS**；再加一個**完全不需要寫程式**的選項：**UIConfig 覆寫欄位**。

---

## 1. 這一頁的真實結構（逐檔驗證）

### 1.1 JSF 外殼：`identityRequest/identityRequest.xhtml`（57 行 / 2,868 bytes）

```xml
<ui:composition template="/ngAppPage.xhtml">
  <ui:define name="headerItems">
    <ui:include src="../ui/scriptData.xhtml" />     <!-- SailPoint.* 全域變數 -->
    <ui:include src="../ui/jspmInclude.xhtml" />     <!-- SystemJS + ui/jspm.config.js -->
    <script type="text/javascript">
        System.import('#{base.requestContextPath}/ui/js/identityRequest/IdentityRequestAppModule.js');
    </script>
  </ui:define>
  <ui:define name="body">
    <div class="sp-ui-app">
      <sp-register-config sp-config-key="uiIdentityRequestCardColumns" ... />   <!-- 共 8 個欄位設定 -->
      <sp-register-config sp-config-key="uiIdentityRequestItemsColumns" ... />
      <sp-register-config sp-config-key="uiIdentityRequestItemsPasswordColumns" ... />
      <sp-register-config sp-config-key="uiIdentityRequestItemsIdentityColumns" ... />
      <sp-register-config sp-config-key="uiIdentityRequestPolicyViolationsColumns" ... />
      <sp-register-config sp-config-key="uiIdentityRequestMessagesColumns" ... />
      <sp-register-config sp-config-key="uiIdentityRequestInteractionsColumns" ... />
      <sp-register-config sp-config-key="uiIdentityRequestChangeItemsColumns" ... />
      <sp-register-config sp-config-key="identityRequestTypes"
                          sp-config-value="#{sp:getSystemConfigurationJSON('accessRequestTypes', null)}" />
      <div id="notificationDiv" class="sr-only" role="alert" aria-live="assertive"></div>
      <sp-notification sp-triggerable="true"></sp-notification>
      <div ui-view=""></div>
    </div>
  </ui:define>
</ui:composition>
```

**這個檔沒有任何業務 markup**，只做三件事：載入 SystemJS、啟動 Angular app、註冊 9 個設定。改它沒有意義（而且違反 plugin only）。

### 1.2 Angular 應用

| 項目 | 內容 |
| --- | --- |
| App module | `sailpoint.identityRequest.app`（`IdentityRequestAppModule.js`），依賴 `sailpoint.identityRequest` |
| 核心 module | `sailpoint.identityRequest`（`IdentityRequestModule.js`）：**21 個 component、2 個 controller、9 個 filter、7 個 factory、2 個 service** |
| Angular 版本 | **AngularJS 1.9.10**（`SailPointBundle.js` 內 `full: "1.9.10"`）；不是 Angular 18 |
| Router | ui-router 1.x（`$transitions.onStart/onSuccess` Transition API） |
| 模板 | **23 個** `identityRequest/component/template/*.html`，以 SystemJS text plugin 內嵌在 `SailPointClassicBundle.js`（12.9 MB） |
| 模板掛法 | `{controller: X, template: c}` —— **inline**，不是 `templateUrl` |

**路由只有 3 個 state**（`IdentityRequestRoutingConfig.js`，1,831 bytes）：

```js
$stateProvider
  .state("requests",        { url: "/requests",      template: "<sp-identity-request-list></sp-identity-request-list>" })
  .state("request",         { abstract: true, url: "/request", template: "<ui-view></ui-view>" })
  .state("request.details", { url: "/{requestId}",   template: "<sp-identity-request-details></sp-identity-request-details>" });
$urlServiceProvider.rules.when("", "/requests");
```

**唯一走 `templateUrl` 的兩個 modal**（由 `.run()` 裡的 template runner 用 `$templateCache.put()` 塞入）：

| template runner | $templateCache key |
| --- | --- |
| `identityRequestCardTemplateRunner` | `identityRequest/template/identity-request-cancel-dialog.html` |
| `identityRequestUnfilteredItemsTemplateRunner` | `identityRequest/template/identity-request-policy-violations-dialog.html` |

→ **`$templateCache` 覆寫只對這 2 個 dialog 有效，對頁面本身無效。**

### 1.3 Bootstrap 流程（`appInitializer/AppInitializer.js`，在 `SailPointBundle.js`）

```js
function init(appName, locale) {
  if (SailPoint.DO_ANGULAR_BOOTSTRAP !== false) {          // ← 全 WAR 只有這一處讀這個旗標
    var promises = [];
    locale && promises.push(loadLocaleScript(locale));      // 網路請求 /ui/js/lib/angular/i18n/angular-locale_<locale>.js
    angular.element(document).ready(function () {
      Promise.all(promises).then(function () {
        var els = angular.element(document).find('.sp-ui-app');
        if (els.length !== 1) throw new Error("App can only be bootstrapped to a single root element with sp-ui-app class");
        els.attr('translate-cloak', '');
        angular.module(appName).config(AppDefaultConfig);
        angular.bootstrap(els[0], [appName], { strictDi: true });
      });
    });
  }
}
```

三個關鍵事實：

1. **`SailPoint.DO_ANGULAR_BOOTSTRAP` 是產品自己沒使用的逃生門**（全 WAR 只出現 1 次，就是這個判斷本身）。設成 `false` 就能讓原廠 app 完全不啟動。
2. **`strictDi: true`** —— 任何注入的 Angular 程式碼都必須用陣列標註或 `$inject`，否則直接拋錯。
3. **根元素必須是唯一的 `.sp-ui-app`** —— 外掛若自己加一個 `.sp-ui-app` 會讓 bootstrap 拋錯。

### 1.4 外掛注入點（這一頁吃得到）

`ngAppPage.xhtml` 在 `<h:head>` 尾端 include `include/plugins.xhtml`：

```xml
<c:if test="#{base.loggedIn and plugins.enabled}">
  <ui:include src="../plugins/pluginHelper.xhtml" />
  <c:if test="#{plugins.angularSnippetEnabled and not empty plugins.scriptUrls}">
    <script src="#{base.requestContextPath}/ui/js/bundles/SailPointBundleLibrary.js?#{debug.revision}"></script>
    <ui:include src="../plugins/pluginHelperSnippet.xhtml" />
  </c:if>
  <ui:repeat value="#{plugins.scriptUrls}" var="scriptUrl">
    <script type="text/javascript" src="#{base.requestContextPath}#{scriptUrl}?#{debug.revision}" defer="defer"></script>
  </ui:repeat>
  <ui:repeat value="#{plugins.styleSheetUrls}" var="styleSheetUrl">
    <link rel="stylesheet" type="text/css" href="#{base.requestContextPath}#{styleSheetUrl}?#{debug.revision}" />
  </ui:repeat>
  <div id="snippetAngularApp"></div>
</c:if>
```

manifest 的 `<Snippets>`（9.0 內建 help《Plugin Manifest File》確認）：

| 欄位 | 意義 |
| --- | --- |
| `regexPattern` | 對**瀏覽器 URL** 做 regex，符合才注入 |
| `rightRequired` | 需要哪個 SPRight |
| `scripts` | 要執行的 JS 檔清單 |
| `styleSheets` | 要注入的 CSS 檔清單 |

→ 對這一頁可以用 `regexPattern` 精準命中，例如 `.*/identityRequest/identityRequest\.jsf.*`。

### 1.5 資料來源（`identityRequestService`）

Base：`/ui/rest/identityRequests`

| 方法 | 端點 |
| --- | --- |
| 列表（start / limit / sort / query / filter） | `GET /ui/rest/identityRequests` |
| 篩選器 | `GET /ui/rest/identityRequests/filters` |
| 單筆 | `GET /ui/rest/identityRequests/{id}` |
| 取消 | `POST /ui/rest/identityRequests/{id}/cancel` |
| 項目（unfiltered / filtered 同一路徑，靠 `compilationStatus` filter 區分） | `GET /ui/rest/identityRequests/{id}/items` |
| 供應項目 | `GET /ui/rest/identityRequests/{id}/changeItems` |
| 訊息 | `GET /ui/rest/identityRequests/{id}/messages` |
| 互動（審批） | `GET /ui/rest/identityRequests/{id}/interactions` |
| Entitlement 明細 | `GET /ui/rest/identityRequests/{id}/items/{itemId}/managedAttributeDetails` |
| Role 明細 / 階層 | `GET /ui/rest/identityRequests/{id}/items/{itemId}/roleDetails`、`.../roleDetails/{roleId}/hierarchy` |
| 催審信 | `GET / POST /ui/rest/identityRequests/{id}/email/{workItemId}/reminder[/send]` |

**客戶端 `IdentityRequestItem` 模型的欄位**（`identityRequest/model/IdentityRequestItem.js`）：

`id, applicationName, role, entitlement, hasManagedAttribute, name, value, displayableValue, operation, accountName, provisioningState, approvalState, approvalItemSummaries, displayableAccountName, provisioningEngine, retries, startDate, endDate, compilationStatus, instance, requesterComments, provisioningRequestId, attachments, attachmentConfigList, canViewAttachments, classificationNames`

→ **沒有 `description` 欄位。** 這一頁的項目表格無法用設定加出描述欄。

### 1.6 設定面（不需寫程式）

欄位設定全部放在 `UIConfig` 物件的 Attributes Map（`WEB-INF/config/init-lcm.xml` 的 `<UIConfig name='UIConfig'>`），共 8 個 key：

| key | 用途 |
| --- | --- |
| `uiIdentityRequestCardColumns` | 列表頁卡片上的欄位 |
| `uiIdentityRequestItemsColumns` | 詳情頁項目表格（一般請求） |
| `uiIdentityRequestItemsPasswordColumns` | 詳情頁項目表格（密碼類請求） |
| `uiIdentityRequestItemsIdentityColumns` | 詳情頁項目表格（建立／編輯身分請求） |
| `uiIdentityRequestPolicyViolationsColumns` | 政策違規 dialog |
| `uiIdentityRequestMessagesColumns` | 訊息表格 |
| `uiIdentityRequestInteractionsColumns` | 審批互動表格 |
| `uiIdentityRequestChangeItemsColumns` | 供應項目表格 |

每個 key 是 `List<ColumnConfig>`，可用屬性：`property` / `dataIndex` / `headerKey` / `renderer` / `sortable` / `hidden` / `width` / `minWidth` / `percentWidth` / `dateStyle` / `secondarySort`。

**欄位 key 的選擇邏輯**（`IdentityRequestDataService.getRequestItemsColumnConfigKey()`）：

```js
if (type is ForgotPassword / ExpirePassword / PasswordsRequest)  → uiIdentityRequestItemsPasswordColumns
else if (type is IdentityCreateRequest / IdentityEditRequest)   → uiIdentityRequestItemsIdentityColumns
else                                                            → uiIdentityRequestItemsColumns
```

（`identityRequestTypes` 來自 SystemConfiguration 的 `accessRequestTypes`。）

### 1.7 誰會連到這一頁（導向方案必須注意）

| 來源 | 連結 |
| --- | --- |
| `scripts/sailpoint/web/certification/AccessRequestStatusGrid.js`（classic ExtJS） | `/identityRequest/identityRequest.jsf#/requests` |
| `SailPointBundle.js` work item 模組（完成工作項目後導回） | `{ctx}/identityRequest/identityRequest.jsf#/requests` |
| `WEB-INF/config/webResources-lcm.xml` | `<WebResource rights="*" url="identityRequest/identityRequest.jsf"/>`（不需特殊權限） |

### 1.8 URL 的真實形式（hash routing，不是 path routing）

`AppDefaultConfig.js`（在 `SailPointBundle.js`）：

```js
config(['$locationProvider', '$sanitizeProvider', function ($locationProvider, $sanitizeProvider) {
  $locationProvider.hashPrefix("");            // 空字串 → 不是 #! 而是 #
  $sanitizeProvider.addValidAttrs(["style"]); // 允許 ng-bind-html 帶 style
}])
```

- **html5Mode 未啟用**（ui-router `LocationConfig` 預設 `html5Mode() === false`），所以路由走 hash。
- 正確 URL：
  - 列表 → `/identityiq/identityRequest/identityRequest.jsf`**`#``**`/requests`
  - 詳情 → `/identityiq/identityRequest/identityRequest.jsf`**`#``**`/request/0000008951`
- **`/request/0000008951` 這段永遠不會送到伺服器**（伺服器只看得到 `identityRequest.jsf`）。
- **對 plugin 的影響**：snippet 的 `regexPattern` 不要拿掉 `#` 去比對。用 `.*identityRequest/identityRequest\\.jsf.*` 可同時涵蓋列表與詳情。
- **對 G′（導向新頁面）的影響**：導向時必須自己保留／轉換 hash，否則 certification 頁與 work item 流程的深連結會壞。

---

## 2. 為什麼必須重新思考：與 access request 頁的差異

| | accessRequest 頁（先前分析） | **identityRequest 頁（本頁）** |
| --- | --- | --- |
| 模板來源 | ui-router `templateUrl` → 執行時 HTTP 抓 `/ui/accessRequest/*.jsf` | **inline 在 component 定義**（`template: c`） |
| `$templateCache` 覆寫 | **可行**（先前方案 D 的核心機制） | **無效**（只有 2 個 modal dialog 例外） |
| state 數量 | 多（selectUser / manageAccess / add / review …） | **只有 3 個** |
| 覆寫單位 | state template | **component 的 template / controller** |
| 頁面複雜度 | 三步流程 + per-item 行為（日期、附件、留言、permitted roles…） | 列表卡片 + 詳情頁（唯讀為主 + 取消 + 催審信） |

**這一頁比 access request 頁好改**：唯讀、state 少、沒有送出流程的複雜互動。代價是介入點從「state template」換成「component 定義」。

---

## 3. 注入時序（可行性關鍵）

依檔案推導的時間軸：

```
1. <head>  scriptData.xhtml      → SailPoint.* 全域變數（含 PLUGINS_ENABLED / ANGULAR_SNIPPET_ENABLED）
2. <head>  jspmInclude.xhtml     → SystemJS + ui/jspm.config.js
3. <head>  inline System.import('/ui/js/identityRequest/IdentityRequestAppModule.js')
          → SystemJS 依 jspm.config.js 的 "bundles" 設定，非同步載入
            SailPointClassicBundle.js（12.9 MB）+ SailPointBundle.js（2.9 MB）
4. <head>  include/plugins.xhtml → 外掛 <script defer>
5. DOM 解析完成 → 外掛 script 執行（defer）
6. bundle 載入完成 → module execute → AppInitializer
          → angular.element(document).ready() + locale script 網路請求
          → angular.bootstrap(el, [app], {strictDi: true})
```

**推論：**

- 外掛 script（defer）在 12.9 MB bundle 下載／解析完成前就執行 → 實務上早於 module execute。**需在實例驗證。**
- 即使 bundle 已在瀏覽器快取、module 提早 execute，**bootstrap 仍被 `ready()` + locale script 的網路請求往後推**。因此在 `System.import(...).then()` 裡註冊 decorator 或 config block，**仍會早於 bootstrap**。
- `DO_ANGULAR_BOOTSTRAP = false` 的判斷發生在 `init()` 被呼叫時（= module execute），所以它依賴「第 5 步早於第 6 步」；這是唯一有競態風險的做法。

---

## 4. 方案（針對這一頁）

| | 方案 | 改什麼 | 需要 plugin | 工作量 | 升級風險 | 能做到 |
| --- | --- | --- | --- | --- | --- | --- |
| **B′** | **純設定：UIConfig 覆寫欄位** | 匯入 UIConfig XML（merge） | 否 | 0.5 天 | 低 | 增刪排序表格欄位、改標題、隱藏欄位、換 renderer |
| **C′** | **snippet + CSS** | 樣式 | 是（只 CSS） | 0.5–1 天 | 低 | 視覺、版面微調、隱藏區塊 |
| **D′** | **snippet + component decorator** | 個別 component 的 template / controller | 是 | 1–3 天 | 中 | 改某一個區塊的呈現與行為，其餘原廠邏輯保留 |
| **E′** | **snippet + 重宣告 2 個 state** | 頁面層級版面 | 是 | 3–5 天 | 中高 | 整頁版面換掉，仍沿用原廠 service / component / i18n |
| **F′** | **snippet + 接管 bootstrap** | 整個 app | 是 | 1–2 週 | 高 | 完全自訂，但需重現 AppInitializer |
| **G′** | **plugin fullPage 新頁面 + 導向** | 新頁面 | 是 | 2–4 週 | 低（但要重做功能） | 完全獨立的新 UI |

（方案 A′「改 WAR 內 `identityRequest.xhtml` + bundle」已由你決定排除；而且真正的 UI 在 minified bundle 裡，改它等於 D′/E′ 再加上每次升級重打 patch。）

### B′ 純設定（先試這個）

匯入一份 `UIConfig` XML（`ImportAction name="merge"`）覆寫 `uiIdentityRequestItemsColumns` 等 key，表格欄位立即改變。

**限制：**
- `renderer` 只能用既有的 renderer 名稱（如 `spIdentityRequestItemDetailsLink`、`spMoreLessToggleEncodedColumn`、`spIdentityRequestItemClassificationIcon`）。
- **DTO 沒有的欄位加不出來**（例如 entitlement / role 的 description）。
- 詳情頁的**區塊結構**（基本資料 panel → unfiltered items → filtered items → interactions → provisioning items → messages）寫死在 template 裡，設定改不了。

### C′ snippet + CSS

manifest 宣告 snippet，`regexPattern` 命中這一頁，`styleSheets` 放 CSS。`include/plugins.xhtml` 會在 head 注入 `<link>`。

**能做到：** 顏色、間距、欄寬、隱藏某個區塊（`display:none`）、卡片排版。
**做不到：** 資料、互動、邏輯。

### D′ snippet + component decorator（這一頁的主力方案）

機制示意（**僅說明機制，不是實作**）：

```js
// 外掛 snippet 內
System.import(SailPoint.CONTEXT_PATH + '/ui/js/identityRequest/IdentityRequestAppModule.js').then(function () {
  angular.module('sailpoint.identityRequest')
    .decorator('spIdentityRequestDetailsDirective', ['$delegate', function ($delegate) {
      $delegate[0].template = ourTemplate;   // 原廠是 inline template，這裡直接換掉
      return $delegate;
    }]);
});
```

要點：

- AngularJS 的 `component()` 內部走 `directive()`，所以 DI 名稱是 **`<componentName>Directive`**。
- `strictDi: true` → 一律用陣列標註或 `$inject`。
- 原廠 controller 仍可用（`$delegate[0].controller` 保留），只在需要時包一層。
- **必須在 bootstrap 前註冊**（見 §3，時序上成立，需實例驗證）。

**可覆寫的 21 個 component：**

`spIdentityRequestList`、`spIdentityRequestDetails`、`spIdentityRequestCard`、`spIdentityRequestItem`、`spIdentityRequestItemApprovalItem`、`spIdentityRequestItemOperationDetails`、`spIdentityRequestItemStatus`、`spIdentityRequestItemDetailsLink`、`spIdentityRequestItemAttachments`、`spIdentityRequestItemClassificationIcon`、`spIdentityRequestStatusBar`、`spIdentityRequestUnfilteredItems`、`spIdentityRequestFilteredItems`、`spIdentityRequestMessages`、`spIdentityRequestInteractions`、`spIdentityRequestInteraction`、`spIdentityRequestInteractionsDetailColumn`、`spIdentityRequestInteractionsEmail`、`spIdentityRequestProvisioningItems`、`spIdentityRequestProvisioningEngineName`、`spIdentityRequestHistoryCommentColumn`

（另有 2 個 controller：`IdentityRequestCancelDialogCtrl`、`IdentityRequestPolicyViolationsDialogCtrl`；9 個 filter：`spIdentityRequestItemAccount`、`spIdentityRequestCompletionStatus`、`spIdentityRequestExecutionStatus`、`spIdentityRequestPriority`、`spIdentityRequestType`、`spIdentityRequestItemApprovalState`、`spIdentityRequestItemCompilationStatus`、`spIdentityRequestItemOperation`、`spIdentityRequestItemProvisioningState`。）

**另外 2 個 modal dialog 可以用 `$templateCache` 覆寫**（在 decorator 或自訂 `.run()` 裡 `$templateCache.put()`）：
`identityRequest/template/identity-request-cancel-dialog.html`、`identityRequest/template/identity-request-policy-violations-dialog.html`。

### E′ snippet + 重宣告 2 個 state（整頁版面）

機制示意：

```js
System.import(SailPoint.CONTEXT_PATH + '/ui/js/identityRequest/IdentityRequestAppModule.js').then(function () {
  angular.module('sailpoint.identityRequest.app').config(['$stateProvider', function ($stateProvider) {
    $stateProvider.state('requests',        { url: '/requests',    template: ourListTemplate });
    $stateProvider.state('request.details', { url: '/{requestId}', template: ourDetailTemplate });
  }]);
});
```

- **不需要動 bootstrap**：AppInitializer 照跑（locale script、`AppDefaultConfig`、`strictDi`、單一 `.sp-ui-app`）。
- 仍可沿用原廠 component 與 service（`identityRequestService`、`sp-card-list`、`sp-data-table`…）。
- **需在實例驗證**：ui-router 1.x 對「同名 state 重宣告」是否為覆寫行為。

### F′ snippet + 接管 bootstrap（完全自訂）

```js
SailPoint.DO_ANGULAR_BOOTSTRAP = false;   // 必須在 module execute 之前
```

然後自行 bootstrap，**必須重現 AppInitializer 的每一個步驟**：locale script 載入、`translate-cloak`、`angular.module(app).config(AppDefaultConfig)`、單一 `.sp-ui-app` 根元素、`{strictDi: true}`。

**這是唯一有競態風險的方案**（旗標必須在 module execute 前設好），也是升級最脆弱的方案。除非要把原廠 component 全部拿掉，否則 E′ 已經足夠。

### G′ plugin fullPage 新頁面 + 導向

- plugin fullPage = 打包內的 `page.xhtml`；**必須自帶一份 `SailPointBundleLibrary.js`，且版本要與目標 IIQ 一致**（9.0 help《SailPoint Angular Components》明確要求），`page.xhtml` 要自己用 `<script>` 引用它。
- 由 snippet 在 `identityRequest.jsf` 做導向。
- **必須保留 hash**：`#/requests` 與 `#/request/{id}` 是其他頁面的深連結（見 §1.7），導向時要轉成 query 或新頁面的對應路由，否則 certification 頁與 work item 流程會壞。
- 要自己重做：列表卡片、詳情頁、取消請求、附件、留言、催審信、政策違規 dialog。

---

## 5. 這一頁的「描述」問題

- **項目 DTO 沒有 `description`** → 設定面（B′）加不出描述欄。
- **描述其實拿得到**：`GET /ui/rest/identityRequests/{id}/items/{itemId}/managedAttributeDetails` 回傳的 `managedAttribute.description`，而且原廠 dialog 已經在顯示（`common/managedattribute/template/managed-attribute-standard-props.html` 的 `ng-bind-html="ctrl.managedAttribute.description"`）。**只是要點項目 value 的連結才看得到**（`identity-request-item-details-link.html`）。

三個做法：

| | 做法 | 成本 | 備註 |
| --- | --- | --- | --- |
| 1 | D′/E′ 內呼叫既有 endpoint 逐筆補描述 | 低 | 簡單，但 **N+1 請求**；列表頁卡片會更重 |
| 2 | plugin 自訂 REST（`/plugin/rest/...`，繼承 `sailpoint.rest.BasePluginResource`）回傳已 enriched 的 items | 中 | 乾淨、一次請求；需寫 Java，9.0 用 `jakarta.*` |
| 3 | 資料面先補齊（GenAI Descriptions / Metadata Campaigns） | 高（流程） | 描述不存在時，UI 改了也只是空白 |

---

## 6. 風險與注意事項

1. **升級是主要成本。** component 名稱、state 名稱、template 結構都是內部契約。manifest 設 `minSystemVersion` / `maxSystemVersion`，讓不預期的升級直接報錯，而不是靜默壞掉。
2. **`strictDi: true`** —— 沒標註的 DI 會直接拋錯。
3. **只能有一個 `.sp-ui-app`** —— 外掛若自己加一個會讓 bootstrap 拋錯。
4. **snippet 受 `rightRequired` 控管** —— 只有持有對應 SPRight 的使用者看得到。
5. **時序需在實例驗證**：外掛 script（defer）是否確實早於 module execute（影響 F′），以及 decorator / config block 是否早於 bootstrap（影響 D′/E′）。
6. **稽核**：取消請求走 `POST /ui/rest/identityRequests/{id}/cancel`，催審信走原廠 endpoint → 稽核軌跡不變。
7. **深連結**：`#/requests`、`#/request/{id}`（見 §1.7）。
8. **plugin 內的 class 必須在 `manifest.xml` 宣告**；純前端 plugin 不需要 Java，只有自訂 REST endpoint 才需要。

---

## 7. 建議順序

| 階段 | 內容 | 工作量 | 解決什麼 |
| --- | --- | --- | --- |
| 1 | **B′**：UIConfig 覆寫欄位 | 0.5 天 | 若只是「欄位不夠／順序不對」，這一步就結束 |
| 2 | **C′**：snippet + CSS | 0.5–1 天 | 視覺與版面微調 |
| 3 | **D′**：component decorator | 1–3 天 | 真正想改的那一個區塊（資料 + 呈現） |
| 4 | **E′**：state 重宣告 | 3–5 天 | 整頁版面換掉，仍用原廠 service |
| 5 | **G′**：plugin fullPage 新頁面 | 2–4 週 | 只有在要完全重做互動時 |

（資料面 GenAI Descriptions / Metadata Campaigns 與 UI 方案並行，否則描述欄會是空白。）

---

## 8. 需要你確認的事

1. **這一頁你想改的具體是什麼？** 欄位（→ B′）、視覺（→ C′）、某個區塊的呈現與行為（→ D′）、整頁版面（→ E′）、還是互動流程（→ G′）？這決定方案，也決定工作量。
2. **能不能對部署的 IIQ instance 上傳 plugin zip**（gear → Plugins → New）？若不能，B′ 以外全部不可行。
3. **是否允許寫 plugin Java（自訂 REST endpoint）**？若不允許，描述欄只能走 N+1 呼叫既有 endpoint。
4. **目標 IIQ 版本是否固定**？決定 `minSystemVersion` / `maxSystemVersion` 與升級策略。
---

## 9. 詳情頁（`#/request/{requestId}`）補充

詳情頁與列表頁**是同一個 app、同一個 bundle、同一個 bootstrap、同一個外掛注入點** → 技術難度同一個級別（D′/E′/F′/G′ 的時序與限制完全相同）。但內容結構不同，導致**方案槓桿不同**。

### 9.1 版面結構

state `request.details` → `<sp-identity-request-details>`，其 template 是：

1. 頁首（返回按鈕 + `ui_identity_request_details_header`）
2. 基本資料 panel（12 個欄位，左右兩欄）
3. `<sp-identity-request-unfiltered-items>` → `sp-data-table`
4. `<sp-identity-request-filtered-items>` → `sp-data-table`
5. `<sp-identity-request-interactions>` → `sp-data-table`
6. `<sp-identity-request-provisioning-items>` → `sp-data-table`
7. `<sp-identity-request-messages>` → `sp-data-table`
8. `<sp-identity-request-status-bar>`（status bar 由 card 與 item 元件使用）

### 9.2 表格的欄位設定來源（6 個 key）

| 表格 | columnConfigKey |
| --- | --- |
| unfiltered items | `getRequestItemsColumnConfigKey()` → 依請求類型選 `uiIdentityRequestItemsColumns` / `uiIdentityRequestItemsPasswordColumns` / `uiIdentityRequestItemsIdentityColumns` |
| filtered items | 同上 |
| interactions | `uiIdentityRequestInteractionsColumns` |
| provisioning items | `uiIdentityRequestChangeItemsColumns` |
| messages | `uiIdentityRequestMessagesColumns` |
| policy violations（modal） | `uiIdentityRequestPolicyViolationsColumns` |

→ **詳情頁的 B′（純設定）槓桿遠比列表頁大**：列表頁只有 1 個 key（`uiIdentityRequestCardColumns`），詳情頁有 6 個。

### 9.3 新發現：欄位選擇器（gear）在這一頁是**關閉**的

- `DataTableDirectiveConfig` 建構子：`this.columnsBtnEnabled = d.columnsBtnEnabled || false` → **預設 false**。
- identity request 的 5 個表格組 config 時**都沒有傳 `columnsBtnEnabled`** → 資料表右上角**不會出現「欄位」gear 按鈕** → 使用者無法自選要顯示哪些欄位。
- 對照組：`environmentMonitoringHostsColumns`、status 頁等明確傳 `columnsBtnEnabled: true`。
- 開啟後 `getColumnConfigs` 會合併 `configService.getTablePreferences(tableId)`（per-user 偏好）→ 使用者可自行勾選、排序欄位。
- **成本約 1 行**（改 component 傳 `columnsBtnEnabled: true`，或用 D′ decorator 換掉 controller 的 table config），而且**把「要顯示哪些欄位」的決定權交給使用者**，比管理員匯入 UIConfig 更貼近實際需求。

### 9.4 詳情頁特有的三個坑

1. **`requestId` 必填**：`IdentityRequestDetailsComponent.$onInit` 會 `throw "requestId is required in IdentityRequestDetailsCtrl"`。覆寫 template 時若沒保留 `$ctrl.requestId` 綁定，整頁直接壞掉。
2. **返回按鈕依賴 `document.referrer`**：`goBack()` 走 `navigationService.back({back:true, fallback:'viewHome', state:'home', noFlow})`，fallback 會依 `document.referrer` 在 `request.details` 與 `viewHome` 之間切換。**用 E′ 換掉整個詳情頁 template 時必須自己重做返回邏輯**，否則使用者會卡住或被踢回首頁。
3. **`request` 是 abstract 父 state**（`{abstract:true, url:'/request', template:'<ui-view></ui-view>'}`）。E′ 重宣告時要保留父層，只換 `request.details`。

### 9.5 描述（description）在詳情頁更痛

詳情頁的項目表格（unfiltered / filtered items）就是「看不出描述」最明顯的地方，但：

- items DTO **沒有 description** → B′ 加不出欄位。
- 描述在 `GET /ui/rest/identityRequests/{id}/items/{itemId}/managedAttributeDetails` → `managedAttribute.description`。
- 詳情頁的 items 數量遠多於列表頁 → **N+1 呼叫會更痛** → 建議走 plugin 自訂 REST（一次回傳 enriched items），或在 D′ 的 template override 裡做「點擊才載入」。

### 9.6 列表頁 vs 詳情頁：方案對照

| | 列表 `#/requests` | 詳情 `#/request/{id}` |
| --- | --- | --- |
| 技術難度 | 同一級別 | **同一級別**（同一個 app／同一個 hook／同一個時序） |
| B′ 槓桿 | 小（1 個 key） | **大（6 個 key）** |
| D′ 適合度 | 高（卡片呈現是主要痛點） | **高**（可精準換掉單一表格區塊） |
| 主要風險 | 是全站入口，壞了影響大 | requestId 綁定 + 返回邏輯 |

**建議**：若最終目標是「全新 UI」，列表與詳情**一起做**（同一個 plugin、同一批 decorator），分兩次做只會重複付出解構成本。


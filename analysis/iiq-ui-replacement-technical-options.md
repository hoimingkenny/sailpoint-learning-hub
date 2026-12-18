# IdentityIQ 9.0 新 UI：技術方案可行性分析

> ⚠️ **狀態：歷史方案分析（2026-12-18）**
> 本文件以 access request 頁為主，**結論已由混合方案取代**。保留作背景與取捨紀錄。

目標：i) 為 IIQ 建立新 UI 取代原有部分頁面；ii) 或先小改 homepage，加一張 card 轉向 plugin。
本文只做方案分析，不含開發。

> **本文以 access request 頁為主。** 若目標是 `/identityiq/identityRequest/identityRequest.jsf`，請看
> [`identity-request-page-technical-options.md`](./identity-request-page-technical-options.md)——該頁的模板是 **inline 在 component 定義裡**，
> 本文的「方案 D：`$templateCache` 覆寫」**不適用**（只有 2 個 modal dialog 例外）。

驗證基礎：`~/Downloads/identityiq-9/identityiq.war`（8,046 entries，2026-10 build）＋ 9.0 內建 product help（399 頁）。以下每一項結論都來自檔案本身，不是來自文件推測。

---

## 1. 先回答關鍵問題：需要反編譯嗎？

**UI 層完全不需要反編譯。** 只有 Java 層需要，而 plugin 路線可以完全避開 Java 層。

| WAR 內的產物 | 實際型態 | 要改它需要反編譯嗎 | 備註 |
| --- | --- | --- | --- |
| `ui/accessRequest/*.xhtml`（8 支，2 KB–31 KB） | Facelets，**純文字 XML** | **不需要**，當文字檔改 | 這就是頁面的真正 markup |
| `ui/js/bundles/SailPointBundle.js`（2.9 MB） | SystemJS/JSPM bundle，**JavaScript**（建置輸出） | **不需要**，當文字檔改 | 已 minify，但字串與模板仍可讀 |
| `ui/js/bundles/SailPointClassicBundle.js`（12.9 MB） | 同上，傳統頁用 | **不需要** | |
| `scripts/sailpoint/web/manage/accessRequests/AccessRequestsGrid.js` | **未壓縮** ExtJS，309 行 | **不需要** | 最長行 324 字元，原始碼可讀 |
| `accessRequest/accessRequest.xhtml`（76 行）、`manage/accessRequest/accessRequestDetails.xhtml`（70 行） | 純文字 Facelets | **不需要** | 傳統頁面 |
| `WEB-INF/config/*.xml`（init.xml 617 KB、init-lcm.xml 91 KB） | 純文字 XML | **不需要** | 欄位設定、Quicklink 設定都在這 |
| `WEB-INF/classes/**/*.class`、`WEB-INF/lib/identityiq.jar`（250 支 jar） | **Java bytecode** | 只有這裡才需要 | 但改 Java 應該「重新編譯」，不是反編譯 |

反編譯的真正難處不在「讀不懂」，而在三件事：

1. **合法性與忠實度**：要用 CFR / Fernflower / Procyon 重建原始碼；9.0 已遷到 Jakarta EE（`javax.*` → `jakarta.*`），重建後要對齊當時的 API 與 aspectj 織入，行為可能與原廠不同。
2. **沒有原始碼可編譯**：就算反編譯成功，你也缺 build file、依賴版本、資源檔。
3. **維護成本**：SailPoint 每次 9.x 升級都換掉 jar，你每次都要重新套 patch。

**結論：只要目標是 UI，停在 Java 之上，問題就不存在。**

## 2. 兩套 UI stack 的可改程度

| | Modern（AngularJS） | Classic（ExtJS） |
| --- | --- | --- |
| 技術 | AngularJS 1.x + ui-router，嵌在 JSF/Facelets 裡 | ExtJS grid + JSPF |
| 頁面檔 | `ui/accessRequest/*.xhtml` | `accessRequest/accessRequest.xhtml`、`manage/accessRequest/accessRequestDetails.xhtml` |
| JS | `SailPointBundle.js`（694 個 SystemJS module，218 個模板內嵌） | `scripts/sailpoint/web/**`，未壓縮 |
| 涵蓋範圍 | **Request Access 主流程**（選人 → 管理存取 → 送出） | Track My Access Requests、Access Request Details 等 |
| 改寫難度 | 中（模板是 Angular 語法，bundle 已 minify） | **低**（純 ExtJS，未壓縮，Facelets 只有 70–76 行） |

若要挑一個「最容易被完整取代的頁面」，**classic 的 Track My Access Requests / Access Request Details 遠比 Access Request 主流程好下手**。

## 3. 一個決定性的架構事實

頁面 markup **不是**打包在 JS bundle 裡，而是**執行時由伺服器以 HTTP 抓取**，再由 ui-router 放進 `$templateCache`：

```
accessRequest/AccessRequestRoutingConfig.js
  .state("accessRequest.manageAccess.add", {
      url: "/add",
      templateUrl: SailPoint.CONTEXT_PATH + "/ui/accessRequest/addAccess.jsf",
      controller: "AccessRequestItemsCtrl", controllerAs: "itemsCtrl" })
```

驗證結果：bundle 內**不含** Facelets 的 HTML（`PERMITTED ROLES EXPANDO`、`ui_access_search_for_access_title` 等字串出現 0 次）；bundle 裡只有 218 個小型元件模板（分類圖示、留言對話框等），而 controllers 會用 `$templateCache.put()` 把這些預先塞進快取（bundle 內 `$templateCache` 出現 104 次）。

**這代表什麼：只要在我們的程式碼執行時把 `$templateCache` 塞入同樣的 key，ui-router 就會渲染我們的 HTML，而所有原廠 controller、service、request engine 全部照常運作。** 這是不碰 WAR 就能「換掉原頁面外觀」的核心機制（需在你的實例驗證快取寫入時機早於 state 解析）。

**適用範圍警告：這個機制只適用於 `templateUrl` 型頁面。** `identityRequest.jsf` 的 21 個 component 是 `template: <inline 字串>`（模板內嵌在 `SailPointClassicBundle.js`），`$templateCache` 覆寫對它們無效，只有 `identity-request-cancel-dialog.html` 與 `identity-request-policy-violations-dialog.html` 兩個 modal 例外。該頁的替代介入點見 [`identity-request-page-technical-options.md`](./identity-request-page-technical-options.md)。

## 4. 五個技術方案

| | 方案 | 改動位置 | 反編譯 | 工作量 | 主要風險 |
| --- | --- | --- | --- | --- | --- |
| **A** | **改 WAR 內 Facelets + 重打包** | `ui/accessRequest/*.xhtml` | 否 | 1–3 天 | **你得自己擁有部署與每次升級的重打 patch** |
| **B** | **改 WAR 內 bundle JS** | `SailPointBundle.js` | 否 | 2–5 天 | 改的是建置輸出；升級整份換掉；minify 後維護差 |
| **C** | **Plugin fullPage 新頁面** | 新 zip | 否 | 1–3 週 | 要自己重做整個流程（審批、日期時區、附件、留言、permitted roles…） |
| **D** | **Plugin snippet ＋ `$templateCache` 覆寫** | 新 zip 內一支 JS | 否 | 1–3 天 | 依賴 ui-router 快取行為與原廠 DOM，需在實例驗證 |
| **E** | **Homepage card 轉向 plugin** | Quicklink 設定 / plugin widget | 否 | 0.5–1 天 | 只解決入口，不改內頁 |

### 方案 E 的關鍵發現：homepage card 就是 quicklink

`WEB-INF/config/init-lcm.xml` 裡：

```xml
<!-- List of quicklinks that should be shown as cards by default on home page -->
<entry key="defaultQuickLinkCards" value="Policy Violations, Access Reviews, Approvals, Request Access, Track Requests, Metadata Validations" />
<!-- List of widget to be shown by default on home page -->
<entry key="defaultHomeWidgets">
  <value><List><String>Approvals</String><String>Forms</String><String>DirectReports</String></List></value>
</entry>
<entry key="mobileQuickLinkCards" value="Request Access, Manage Passwords, ..." />
```

所以「homepage 加一張 card 轉去 plugin」**不需要寫 plugin code**：管理員新增一個指向 plugin 頁面 URL 的 Quicklink，它就會出現在 homepage 卡片列。若要外觀與權限更可控，再用 plugin 的 Widget（directive 命名規則 `sp<WidgetName>Widget`）。

### 方案 D 的核心機制

plugin 內一支 snippet（`regexPattern` 對到 access request 頁面的 URL），載入後：

```js
angular.module('sailpoint.accessrequest').run(['$templateCache', function($templateCache){
  // key = 原廠 state 的 templateUrl
  $templateCache.put(SailPoint.CONTEXT_PATH + '/ui/accessRequest/addAccess.jsf', ourHtml);
}]);
```

原廠的 `AccessRequestItemsCtrl`、`accessRequestItemsService`、LCM request engine 全部照跑，只有 view 換成我們的——描述、owner、application、風險分數、peer 使用率可以一起放上去。

### 方案 C 的現實成本

新頁面要自己呼叫既有 REST：`/ui/rest/requestAccess/accessItems`、`/currentAccessItems`、`/accessItems/{id}/additionalQuestions`、`/accessItems/{id}/checkUniqueAssignment`、review base `/ui/rest/requestAccess`、`/ui/rest/workItems/*`。後端流程、審批、供應、稽核完全不動，但前端要把三步流程與所有 per-item 行為重做一遍。

## 5. 一個對所有方案都成立的好消息

**描述欄位本來就在 payload 裡，任何 UI 方案都不需要改後端。**

`common/model/AccessRequestItem.js`（catalog item 模型）：

```js
this.displayableName = d.displayableName, this.owner = d.owner,
this.description = d.description, this.application = d.application,
this.classifications = d.classifications, this.riskScoreWeight = d.riskScoreWeight,
this.populationStatistics = d.populationStatistics, this.permitted = d.permitted, ...
// 且定義了 getDescription()
```

而原廠頁面只渲染 `{{item.getDisplayableName() || item.getName()}}`——資料到了瀏覽器，只是沒有綁定。這正是「request item 不夠 descriptive」的技術根因。

## 6. 資料面 prerequisite（與 UI 方案無關，但必須並行）

描述若不存在，新 UI 只會顯示空白。9.0 剛好提供兩個新功能：

- **GenAI Descriptions for Entitlements**：在 Entitlement Catalog 一次最多選 100 個 entitlement 生成描述；狀態由 Description 欄的魔法棒圖示表示（灰=已請求、紫=已建議、紅=失敗、黃=待審批、綠=已核准、琥珀=被拒）；通常由 Entitlement Owner 核准，需 *AI Entitlement Description Administrator* 能力。
- **Metadata Campaigns**：排程式的 role / entitlement metadata 複核，審查人在 *My Metadata Reviews* 驗證並簽核；核准後變更會同步到 Role Editor、Entitlement Catalog、Access Reviews、Access Request Approvals、Identity Warehouse，並留下稽核軌跡。

## 7. 風險與注意事項

1. **升級維護是主要成本，不是開發難度。** 方案 A/B 每次 9.x 升級都要重打；方案 C/D/E 升級時我們的程式碼不動，但 REST 合約可能變 → 在 `manifest.xml` 設 `minSystemVersion` / `maxSystemVersion`，讓不預期的升級直接報錯而不是靜默壞掉。
2. **plugin 的 `SailPointBundleLibrary.js` 必須自帶一份**，且版本要與目標 IIQ 一致（文件明確要求）。
3. **plugin 內的 class 必須在 `manifest.xml` 宣告**，未宣告會在開啟 plugin 時實例化失敗；class 由獨立 plugin classloader 載入。
4. **純前端 plugin 不需要 Java**；只有自訂 REST endpoint 才需要（繼承 `sailpoint.rest.BasePluginResource`）。Java 程式碼在 9.0 要用 `jakarta.*`。
5. **snippet 受 `rightRequired` 控管**，只有持有對應 SPRight 的使用者看得到。
6. **稽核**：送出必須走標準 identity request 物件，request、justification、審批、供應才會留在 IdentityIQ 的稽核軌跡裡。
7. **DOM 依賴**：方案 D 若走「注入到原厂 DOM」路線，會綁死原廠標記結構，升級易壞；走 `$templateCache` 覆寫整頁則依賴的是 URL key，較穩健。

## 8. 建議路線圖

| 階段 | 內容 | 工作量 | 解決什麼 |
| --- | --- | --- | --- |
| 0 | 資料面：GenAI Descriptions + Metadata Campaigns 上線 | 約 1 週 + 每週期複核 | 讓描述存在且保持正確 |
| 1 | Quicklink → homepage card 指向 plugin 頁面 | 0.5–1 天 | 目標 (ii)：入口先通 |
| 2 | Plugin snippet + `$templateCache` 覆寫：原頁面直接顯示 description | 1–3 天 | 目標 (i) 的最小可行版，先解決抱怨 |
| 3 | Plugin fullPage 新頁面（自有 controller、card、詳情抽屜、篩選） | 1–3 週 | 真正的新 UI |
| 4 | （選配）classic 頁面（Track My Access Requests）改寫或取代 | 2–5 天 | 未壓縮原始碼，改寫成本最低 |

## 9. 還需要你確認的事

1. 你們能不能對部署的 IIQ instance 做 **plugin zip 上傳**（gear → Plugins → New）？若不能，方案 C/D/E 全部不可行，只剩 A/B（自己擁有 WAR）。
2. plugin 頁面要 **完全取代** 原流程，還是 **並行**（原頁保留、逐步切換）？這決定要不要自己重做審批與送出。
3. 優先處理哪一頁：**Access Request 主流程**（抱怨來源）、**Track My Access Requests**（最容易改），還是 **homepage 入口**？
4. 實例上是否已啟用 **GenAI Descriptions** 與 **Metadata Campaigns**？沒有就先做資料面，否則 UI 改了也是空白。

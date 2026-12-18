# analysis/ 文件索引

## 簡介（5 分鐘版）

**這份文件講什麼**：analysis/ 目錄的地圖——哪幾份是現行決策、哪幾份是歷史紀錄。
**結論**：現行架構是混合方案：資料與授權走原廠端點，plugin 只加 1 支委派原廠 resource 的聚合端點。
**你需要知道**：先讀 §1 的前五份；§3 的三份是已被取代的舊方案，不要拿來實作。§1 最後一份是查閱用的完整清單。
**狀態**：現行索引。

> 更新：2026-12-18 · 架構決策：**混合方案**（原廠端點為主 + 1 支委派原廠 resource 的聚合 endpoint）

## 1. 現行決策與參考（先讀前五份）

| 文件 | 內容 | 狀態 |
| --- | --- | --- |
| `identity-request-plugin-api-spec.md` | API 契約（詳情 5 支、filter wire 格式、表單 12 支、其他原廠端點）、**§2 混合方案決策與 plugin 端點規則**、manifest | **權威** |
| `identity-request-expected-behaviour.md` | 原廠授權分布、5 種角色、17 列預期行為矩陣、驗證方式 | **權威** |
| `identity-request-plugin-acceptance.md` | 七層驗收（L0 環境 → L6 效能），含 §2.5 plugin 端點驗收 | **權威** |
| `identity-request-plugin-endpoint-implementation-plan.md` | plugin 端點實作與測試計畫：已驗證事實、端點契約、6 個 phase、程式骨架、測試順序、風險與待驗清單 | 現行 |
| `iiq90-plugin-reusable-api-reference.md` | 9.0 可重用的 native 端點與方法：可委派 resource、不可委派清單、service 層簽章、授權器、DTO、Base 類別、plugin 基礎設施 | 現行 |
| `iiq90-native-endpoint-method-inventory.md` | 9.0 javadoc 解析結果：29 套件 / 837 class / 14,426 方法統計、javadoc **未涵蓋** `sailpoint.rest.ui.*` / `service.*` / `authorization.*` 的限制、native 端點清單、逐方法 CSV | 現行（查閱用） |

## 2. 溝通用

| 文件 | 對象 | 狀態 |
| --- | --- | --- |
| `identity-request-flow-brief.md` | 管理層白話流程說明（3 張 Mermaid 圖） | 現行 |

## 3. 歷史方案（已被取代，保留作紀錄）

| 文件 | 為什麼被取代 | 仍可參考的部分 |
| --- | --- | --- |
| `identity-request-rebuild-plan.md` | §3.1 / §6.1 的「前端只打 plugin 端點」分工已不採用 | §1 目標與非目標、§2 痛點對照、§4 路由與返回策略、§8 風險、§9 待驗證 |
| `react-plugin-implementation-spec.md` | §10 / §11「L2 建置計畫（已定案）」已不採用 | §1 plugin 託管模型、§2 執行環境變數、§11.1 manifest key |
| `plugin-callable-api-reference.md` | §2 / §5「自己呼叫 service 層」已不採用（改為委派原廠 resource） | §0 委派建構子、§1 基底類、§3 DTO、§4 物件模型、§6 限制 |

## 4. 早期分析（背景）

| 文件 | 狀態 |
| --- | --- |
| `identity-request-feature-inventory.md` | 部分取代：§4「重用 IIQ 元件」已不採用；端點與功能盤點仍有效 |
| `identityiq-9.0-file-analysis.md` | 仍有效：產品檔案盤點 |

## 5. 決策摘要

| 項目 | 決策 |
| --- | --- |
| 交付形式 | IdentityIQ plugin（zip），**不修改原廠 WAR** |
| 前端 | React SPA，元件全部自寫（IIQ 沒有 React runtime） |
| 設計 | 完全自創 design system，只保留 IIQ 四個品牌色（`#0074D9` / `#00883F` / `#E6A600` / `#de1444`） |
| 範圍 | 詳情頁 `#/request/{id}`（含表單類 work item） |
| 後端 | 原廠 `/ui/rest/*` 為主；plugin 只加 1 支 `GET /plugin/rest/identity-requests/{requestId}` 聚合端點，**內部委派原廠 resource** |
| 授權 | 沿用原廠授權器；plugin 端點只做聚合 / 轉換 / 補充，永不繞過原廠授權 |
| 退回條件 | 委派拿不到資料、授權器沒跑、user context 不正確 → 退回純方案 A（零 Java） |

## 6. 尚未建立的文件

- 狀態語意字典（前端 `isXxx()` 推導規則的完整對照）
- 已知限制與 fallback 清單（`forceClassicApprovalUI`、SAML 電子簽章、3 種風險 type）
- 前端設計規格（design token、元件清單）
- 部署與回滾手冊
- 決策紀錄（ADR）
- 發布說明 / 操作手冊

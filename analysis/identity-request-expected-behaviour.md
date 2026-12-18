# Identity Request — 預期行為（Expected Behaviour）

> 狀態：Draft · 2026-12-18
> 用途：定義「誰在什麼情況下應該看到什麼、能做什麼」，作為驗收基準。
> 架構決策：**採用方案 A — 前端直接呼叫原廠端點，授權完全沿用原廠，不寫 plugin facade。**

---

## 1. 為什麼不寫 plugin facade

| 理由 | 說明 |
| --- | --- |
| facade 只能做端點層級授權 | `@AllowAll` / `@RequiredRight` / `@SystemAdmin` 都是「能不能打這支 API」，無法表達「能不能看**這一筆**請求」 |
| 物件層級規則在原廠授權器裡 | `IdentityRequestAccessAuthorizer` 等是逐端點、逐物件套用，且每支端點掛的組合不同 |
| 要正確就得在 facade 內重跑原廠授權器 | 等於自己維護一份授權邏輯，還要跟著原廠版本走 |
| 授權一旦放寬就是資安事件 | 沿用原廠已驗證的行為，風險最低 |

方案 A 的代價（都可接受）：

- 前端要平行打 5 支請求
- 前端要自己推導狀態（`isXxx()` 不在回應裡）
- item 沒有 `description`，改用 `displayableValue` / `requesterComments`；需要完整描述時再打 `roleDetails` / `managedAttributeDetails`（原廠也是這樣做）

---

## 2. 原廠授權分布（已從 bytecode 確認）

| 端點 | 授權器 | 意義 |
| --- | --- | --- |
| 列表 / filters / suggest | `AllowAllAuthorizer` + `LcmEnabledAuthorizer` | **不做物件過濾**，只擋 LCM 未啟用。「看得到哪些請求」由 service 層查詢條件決定 |
| 詳情 `{requestId}` | `IdentityRequestAccessAuthorizer` | 逐物件 |
| `/items` | `IdentityRequestAccessAuthorizer` | 逐物件 |
| `/changeItems` | `IdentityRequestAccessAuthorizer` | 逐物件 |
| `/interactions` | `IdentityRequestAccessAuthorizer` | 逐物件 |
| `/messages` | `IdentityRequestAccessAuthorizer` | 逐物件 |
| `/cancel` | `IdentityRequestCancelAuthorizer` + `LcmEnabledAuthorizer` | 逐物件 + 環境 |
| `/forms/workItem/{id}` | `WorkItemAuthorizer` | 逐 work item |
| `/items/{itemId}/roleDetails` | 待確認 | 子 resource 是否獨立再授權需實測 |
| `/items/{itemId}/managedAttributeDetails` | 待確認 | 同上 |
| `/attachment/{id}` | 待確認 | `canViewAttachments` 旗標之外，API 層是否也擋需實測 |
| `/approvals/{id}/items/{itemId}/comments` | 待確認 | 同上 |

**關鍵風險**：列表端點本身不過濾物件，所以「使用者只看得到自己相關的請求」完全依賴 service 層的查詢條件。這一項必須實測，不能假設。

---

## 3. 角色定義

| 角色 | 定義 |
| --- | --- |
| 請求者 | 發起這筆請求的人 |
| 審批者 | 這筆請求某個 work item 的 owner |
| 被指派者 | work item 被指派給他（assignee） |
| 旁觀者 | 與這筆請求無關的登入使用者 |
| 系統管理員 | 具 `SystemAdministrator` capability |

---

## 4. 預期行為矩陣

| # | 動作 | 請求者 | 審批者 | 旁觀者 | 管理員 | 依據 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 列表看得到這筆請求 | ✓ | ✓ | ✗ | ✓ | service 層查詢條件（**待實測**） |
| 2 | 詳情基本資料 | ✓ | ✓ | ✗ | ✓ | `IdentityRequestAccessAuthorizer` |
| 3 | Request items / Filtered items | ✓ | ✓ | ✗ | ✓ | 同上 |
| 4 | Provisioning items | ✓ | ✓ | ✗ | ✓ | 同上 |
| 5 | Interactions | ✓ | ✓ | ✗ | ✓ | 同上 |
| 6 | Messages | ✓ | ✓ | ✗ | ✓ | 同上 |
| 7 | 附件檢視 | 依 `canViewAttachments` | 依 `canViewAttachments` | ✗ | 依旗標 | 旗標 + API 層（待確認） |
| 8 | 讀審批項目留言 | ✓ | ✓ | ✗ | ✓ | 待確認 |
| 9 | 寫審批項目留言 | ✗ | ✓（`hasWorkItemAccess`） | ✗ | ✓ | 待確認 |
| 10 | 角色 / MA 詳情 | ✓ | ✓ | ✗ | ✓ | 待確認 |
| 11 | 取消請求 | ✓（且請求可取消、LCM 啟用） | ✗ | ✗ | ✓ | `IdentityRequestCancelAuthorizer` |
| 12 | Email 提醒 | ✗ | ✓（且 work item 未封存） | ✗ | ✓ | 待確認 |
| 13 | approve / reject / approveAll / rejectAll | ✗ | ✓（`isEditable`） | ✗ | ✓ | `/ui/rest/approvals/*` |
| 14 | forward / assign / 改優先權 | ✗ | ✓ | ✗ | ✓ | 同上 |
| 15 | 取得 / 送出表單 | ✗ | ✓（work item owner） | ✗ | ✓ | `WorkItemAuthorizer` |

> 「✓」= 預期 200；「✗」= 預期 403 / 404（**不是** 200）。

---

## 5. 驗證方式

- 每一列都要用對應帳號實測，記錄 URL + HTTP status + 回應片段
- 「✗」的列必須得到 403 / 404；**得到 200 就是資安缺口，要立刻停下來**
- 「✓」的列若得到 403，記錄為「原廠較嚴」，評估是否可接受
- 第 1 列（列表）特別注意：端點本身不過濾，必須確認 service 層真的只回自己看得到的請求

---

## 6. 如果實測與預期不符

| 情況 | 處理 |
| --- | --- |
| 原廠比預期嚴 | 記錄並接受；前端照原廠行為顯示 |
| 原廠比預期寬（✗ 卻得到 200） | **資安缺口**，暫停開發，回報並決定是否走方案 B 補授權 |
| 旗標與 API 不一致（UI 隱藏但 API 拿得到） | 前端隱藏只是視覺，必須回報；不能當作已擋住 |

> 前端只能隱藏 UI，**不能真的擋住 API**。所有「✗」都必須由後端擋。

---

## 7. 不在本文件範圍

- 欄位顯示、版面、效能
- 表單欄位型別細節（見 API 規格 §6）
- 部署與回歸（見驗收計畫 L5）

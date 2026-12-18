# IdentityIQ 9.0 — Native Endpoint 與方法清單

## 簡介（5 分鐘版）

**這份文件講什麼**：把 9.0 內建 javadoc（WAR 內 `doc/javadoc/`，部署後 `/identityiq/doc/javadoc/`）整份解析成清單，並補上 javap 驗證的 native endpoint。
**結論**：javadoc 只文件化 **29 個套件、837 個 class、14426 個方法**；**不含** `sailpoint.rest.ui.*`（所有 UI 端點）、`sailpoint.service.*`、`sailpoint.authorization.*`。
**你需要知道**：我們要委派的 resource 與授權器**全部不在 javadoc 裡**，屬未文件化的內部 API → 升級風險只能靠 `minSystemVersion` / `maxSystemVersion` 與實例驗證控制。
**狀態**：現行；逐方法完整清單在 `analysis/inventory/iiq90-javadoc-api.csv`。

> 來源：`~/Downloads/identityiq-9/identityiq.war` → `doc/javadoc/`（javadoc 17 產生，2026-10-21）
> 端點路徑不在 javadoc 內，改由 `javap` 讀 `@Path` 驗證，詳見 `iiq90-plugin-reusable-api-reference.md`。

---

## 1. Javadoc 涵蓋範圍

| 套件 | class | 方法 | 建構子 | 欄位 |
| --- | --- | --- | --- | --- |
| `sailpoint.object` | 587 | 11141 | 767 | 2363 |
| `sailpoint.api` | 55 | 803 | 65 | 119 |
| `sailpoint.integration` | 49 | 526 | 63 | 153 |
| `sailpoint.connector` | 21 | 256 | 88 | 172 |
| `sailpoint.api.nativeidentitychange` | 20 | 71 | 17 | 11 |
| `sailpoint.workflow` | 19 | 359 | 19 | 205 |
| `sailpoint.tools` | 16 | 388 | 19 | 49 |
| `sailpoint.web.certification` | 12 | 257 | 20 | 8 |
| `connector.common` | 8 | 94 | 10 | 2 |
| `openconnector.rest.request` | 6 | 38 | 6 | 0 |
| `openconnector.rest.response` | 6 | 20 | 6 | 3 |
| `sailpoint.tools.ldap` | 5 | 29 | 3 | 0 |
| `sailpoint.rapidsetup.plan` | 4 | 44 | 2 | 8 |
| `openconnector.rest.Util` | 3 | 10 | 4 | 0 |
| `sailpoint.plugin` | 3 | 38 | 0 | 0 |
| `openconnector.oauth.jwt` | 2 | 31 | 2 | 4 |
| `sailpoint.api.certification` | 2 | 29 | 2 | 0 |
| `sailpoint.connector.util` | 2 | 19 | 1 | 30 |
| `sailpoint.policy` | 2 | 7 | 2 | 5 |
| `sailpoint.reporting.datasource` | 2 | 6 | 0 | 0 |
| `sailpoint.server` | 2 | 7 | 1 | 0 |
| `sailpoint.task` | 2 | 12 | 2 | 8 |
| `sailpoint.tools.xml` | 2 | 21 | 1 | 1 |
| `sailpoint.web` | 2 | 141 | 3 | 4 |
| `openconnector.connector` | 1 | 4 | 2 | 0 |
| `openconnector.rest` | 1 | 36 | 3 | 19 |
| `sailpoint` | 1 | 15 | 0 | 0 |
| `sailpoint.recommender` | 1 | 20 | 1 | 0 |
| `sailpoint.rest.plugin` | 1 | 4 | 2 | 0 |
| **合計** | **837** | **14426** | **1111** | **3164** |

---

## 2. 關鍵限制：哪些不在 javadoc 裡

| 套件 | 在 javadoc？ | 我們是否依賴 | 風險 |
| --- | --- | --- | --- |
| `sailpoint.rest.plugin` | ✅ 有 | 是（`BasePluginResource`） | 低 |
| `sailpoint.plugin` | ✅ 有 | 是（`PluginContext` / `Snippet` / `FullPage`） | 低 |
| `sailpoint.api` | ✅ 有 | 是（`SailPointContext` / `ObjectUtil` 等） | 低 |
| `sailpoint.object` | ✅ 有 | 是（資料模型） | 低 |
| `sailpoint.integration` | ✅ 有 | 是（`ListResult` / `RequestResult`） | 低 |
| `sailpoint.web` | ✅ 有（2 個 class） | 部分 | 低 |
| `sailpoint.rest.ui.*` | ❌ **沒有** | **是（所有要委派的 resource）** | **高** |
| `sailpoint.service.*` | ❌ **沒有** | 否（改用委派，不直接呼叫 service） | 高 |
| `sailpoint.authorization.*` | ❌ **沒有** | **是（授權器）** | **高** |

> 結論：委派與授權這兩塊剛好都落在未文件化的內部 API 上。這是混合方案最大的長期風險，必須用版本區間與實例驗證管理。

---

## 3. Native endpoint 清單

javadoc 不含 `sailpoint.rest.ui.*`，所以端點清單來自 `javap` 讀 `@Path`（已驗證，詳見 `iiq90-plugin-reusable-api-reference.md` §3）。摘要：

| Base path | Resource class | 用途 |
| --- | --- | --- |
| `/ui/rest/identityRequests` | `IdentityRequestListResource` | 列表、`/filters`、`/suggest` |
| `/ui/rest/identityRequests/{requestId}` | `IdentityRequestResource` | 詳情、`cancel`、`interactions`、`messages`、`email` |
| `.../{requestId}/items` | `IdentityRequestItemListResource` | items（Request / Filtered 同一支，靠 filter 區分） |
| `.../{requestId}/changeItems` | `IdentityRequestChangeItemListResource` | provisioning items |
| `.../items/{itemId}` | `IdentityRequestItemResource` | `roleDetails`、`managedAttributeDetails` |
| `/ui/rest/forms` | `FormResource` / `BaseFormResource` / `FormSuggestResource` | 表單取得、postback、validate、submit、suggest |
| `/ui/rest/workItems` | `WorkItemListResource` / `WorkItemResource` | work item 列表與詳情 |
| `/ui/rest/electronicSignature` | `ElectronicSignatureResource` | 電子簽章 |
| `/ui/rest/messageCatalog` | `MessageCatalogResource` | i18n |
| `/rest/attachment` | `AttachmentResource` | 附件讀寫 |
| `/plugin/rest/*` | 自訂（`BasePluginResource`） | plugin 自己的端點 |

---

## 4. Plugin 開發最相關的 class（完整成員）

### `sailpoint.rest.plugin.BasePluginResource`（class）

The base class for all plugin REST resources. This class provides easy access to plugin settings and plugin database interaction. Any plugin developer who wishes to ship REST resources should extend this class.

| 類型 | 成員 | 說明 |
| --- | --- | --- |
| 建構子 | `BasePluginResource ()` | Default constructor. |
| 建構子 | `BasePluginResource (sailpoint.rest.BaseResource parent)` | Constructor. |
| `protected void` | `authorize (sailpoint.authorization.Authorizer... authorizers)` |  |
| `Connection` | `getConnection ()` | Gets a connection to the plugin database. |
| `abstract String` | `getPluginName ()` | Gets the name of the plugin. |
| `protected PreparedStatement` | `prepareStatement ( Connection connection, String sql, Object ... params)` | Creates a PreparedStatement and sets any arguments. |

### `sailpoint.plugin.PluginBaseHelper`（class）

Helper methods that provide functionality that all base plugin classes will provide such as getting the value of a plugin setting or a connection to the plugin database.

| 類型 | 成員 | 說明 |
| --- | --- | --- |
| `static Connection` | `getConnection ()` | Gets a connection to the plugin database. |
| `static boolean` | `getSettingBool ( String pluginName, String settingName)` | Gets a setting value for a plugin. |
| `static int` | `getSettingInt ( String pluginName, String settingName)` | Gets a setting value for a plugin. |
| `static long` | `getSettingLong ( String pluginName, String settingName)` | Gets a setting value for a plugin. |
| `static List < SailPointObject >` | `getSettingMultiObject ( SailPointContext context, String pluginName, String settingName)` | Gets a setting's values for a plugin. |
| `static List < String >` | `getSettingMultiString ( String pluginName, String settingName)` | Gets a setting's values for a plugin. |
| `static SailPointObject` | `getSettingObject ( SailPointContext context, String pluginName, String settingName)` | Gets a setting value for a plugin. |
| `static String` | `getSettingSecret ( SailPointContext context, String pluginName, String settingName)` | Gets a setting value for a plugin. |
| `static String` | `getSettingString ( String pluginName, String settingName)` | Gets a setting value for a plugin. |
| `static boolean` | `isCached ( String pluginName)` | Determine if the named plugin has been cached (loaded and enabled) |
| `static PreparedStatement` | `prepareStatement ( Connection connection, String sql, Object ... params)` | Creates a PreparedStatement and sets any arguments. |

### `sailpoint.plugin.PluginContext`（interface）

Interface for plugin developers to access a connection to the plugin database and retrieve plugin setting values.

| 類型 | 成員 | 說明 |
| --- | --- | --- |
| `Connection` | `getConnection ()` | Gets a connection to the plugin database. |
| `String` | `getPluginName ()` | Gets the name of the plugin. |
| `default boolean` | `getSettingBool ( String settingName)` | Gets a setting value for a plugin. |
| `default int` | `getSettingInt ( String settingName)` | Gets an int setting value for a plugin. |
| `default long` | `getSettingLong ( String settingName)` | Gets a long setting value for a plugin. |
| `default List < SailPointObject >` | `getSettingMultiObject ( SailPointContext context, String settingName)` | Gets the Setting value on a plugin that are multiple SailPointObjects |
| `default List < String >` | `getSettingMultiString ( String settingName)` | Gets a multi-valued String setting value for the plugin. |
| `default SailPointObject` | `getSettingObject ( SailPointContext context, String settingName)` | Gets a setting value on a Plugin that is a SailPointObject |
| `default String` | `getSettingSecret ( SailPointContext context, String settingName)` | Gets a secret value setting from a Plugin |
| `default String` | `getSettingString ( String settingName)` | Gets a setting value for a plugin. |

### `sailpoint.plugin.PluginsUtil`（class）

Utility methods for working with plugins.

| 類型 | 成員 | 說明 |
| --- | --- | --- |
| `static void` | `audit ( String auditEvent, Plugin plugin, SailPointContext context)` | Adds a Plugin Audit Event to the system |
| `static sailpoint.tools.Pair< String , St` | `getNameAndFileFromUrl ( String path, String prefix)` | Parses the plugin name and file given path and a prefix. |
| `static String` | `getPluginFileIncludeUrl ( String pluginName, String file)` | Gets the URL used to include a plugin file in a JSF context. |
| `static String` | `getPluginFileUrl ( String pluginName, String file)` | Gets the public URL for the static file. |
| `static <T> T` | `instantiate ( String pluginName, String className)` | Deprecated. |
| `static <T> T` | `instantiate ( String pluginName, String className, Object [] params, Class <?>[] paramTypes)` | Deprecated. |
| `static <T> T` | `instantiate ( String pluginName, String className, Plugin.ClassExportType classExportType)` | Instantiates an object with the specified class name using the class loader for the plugin with the specified name using |
| `static <T> T` | `instantiate ( String pluginName, String className, Plugin.ClassExportType classExportType, Object [] params, C` | Instantiates an object with the specified class name using the class loader for the plugin with the specified name using |
| `static <T> T` | `instantiate ( String pluginName, String className, Plugin.ClassExportType classExportType, sailpoint.plugin.Pl` | Instantiates an object with the specified class name using the class loader for the plugin with the specified name. |
| `static <T> T` | `instantiateWithException ( String pluginName, String className, Plugin.ClassExportType classExportType, Object` | Instantiates an object with the specified class name using the class loader for the plugin with the specified name using |
| `static boolean` | `isAuthorizedForContent ( String requiredRight, String regex, sailpoint.plugin.PageContentRequest contentReques` | Determines if the content should be included on the specified page for the user with the specified rights. |
| `static boolean` | `isEqualOrDowngrade ( Plugin prev, Plugin next)` | Determines whether a plugin upgrade is a reinstall of the same version or a downgrade to an earlier version. |
| `static boolean` | `isMinUpgradableVersionMet ( Plugin prev, Plugin next)` | Determines if a plugin is upgradable based on any min upgradable version that is set. |
| `static boolean` | `isPluginValidForSystemVersion ( Plugin plugin, String systemVersion)` | Determines if the plugin min and max system version configuration is valid for the current system version. |
| `static boolean` | `isRestrictedPackage ( String packageName)` | Check if the given package name is one that is restricted by IdentityIQ from being exported from a plugin. |
| `static boolean` | `isVersionGreaterThanOrEqual ( String first, String second)` | Used to compare two string versions and return true if the first string version is numerically greater than or equal to  |
| `static boolean` | `isVersionLessThanOrEqual ( String first, String second)` | Used to compare two string versions and return true if the first string version is numerically greater than or equal to  |

### `sailpoint.web.UtilBean`（class）

A request scoped bean providing several commonly used properties, primarily for populating selection menus.

| 類型 | 成員 | 說明 |
| --- | --- | --- |
| 建構子 | `UtilBean ()` |  |
| `List <jakarta.faces.model.SelectItem>` | `getAllRules ()` |  |
| `List <jakarta.faces.model.SelectItem>` | `getApplications ()` | Return the available applications. |
| `boolean` | `getCustomCMCSSExists ()` | Check to see if a custom.css exists for CodeMirror. |
| `List <jakarta.faces.model.SelectItem>` | `getEmailRecipientRules ()` |  |
| `List <jakarta.faces.model.SelectItem>` | `getEmailTemplates ()` |  |
| `List <jakarta.faces.model.SelectItem>` | `getEscalationRules ()` |  |
| `List <jakarta.faces.model.SelectItem>` | `getIdentitySelectorRules ()` |  |
| `List <jakarta.faces.model.SelectItem>` | `getListenerRules ()` |  |
| `String` | `getLocalizedErrorMessageForFailedFileUpload ( String errorMsgKey)` | Returns the localized error message for the given error message key when the file size exceeds the maximum upload size. |
| `List <jakarta.faces.model.SelectItem>` | `getPolicyOwnerRules ()` |  |
| `List <jakarta.faces.model.SelectItem>` | `getPolicyRules ()` |  |
| `List <jakarta.faces.model.SelectItem>` | `getPopulations ()` |  |
| `String` | `getRulesJSON ()` | Takes a Request Parameter of Rule Type ("type") and Include Prompt ("prompt") Type represents the type of rules to retur |
| `String` | `getSubprocessesJson ()` | Takes an optional Request Parameter of Workflow Type ("type") and Include Prompt ("prompt") Type represents the type of  |
| `List <jakarta.faces.model.SelectItem>` | `getTemplateParameterRules ()` |  |
| `List <jakarta.faces.model.SelectItem>` | `getViolationRules ()` |  |
| `List <jakarta.faces.model.SelectItem>` | `getWorkflows ()` | Build a select list of workflows. |

### `sailpoint.web.WorkItemBean`（class）

A JSF UI bean that displays and allows working with work items.

| 類型 | 成員 | 說明 |
| --- | --- | --- |
| 建構子 | `WorkItemBean ()` | Default constructor. |
| 建構子 | `WorkItemBean ( Map < String , Object > state)` | Constructor from a previous state. |
| `String` | `addApprovalItemComment ()` | Add a comment to an approval item. |
| `String` | `addComment ()` | Add a comment to this work item. |
| `protected QueryOptions` | `addScopeExtensions ( QueryOptions ops)` |  |
| `String` | `assignWorkItem ()` |  |
| `Object` | `calculatePageState ()` |  |
| `String` | `cancel ()` | Cancel from viewing a work item. |
| `String` | `cancelRequest ()` |  |
| `void` | `certificationSaved ()` | After the certification is saved, reset the state of this bean so that it will be recalculated. |
| `void` | `clearExpandedForm ()` | Clear the expanded form from the store AND null out the FormRenderer so the expanded form will be regenerated. |
| `void` | `clearHttpSession ()` |  |
| `void` | `clearMasterForm ()` | Clear the master form from the store. |
| `String` | `complete ()` | Mark a work item as complete. |
| `WorkItem` | `createObject ()` |  |
| `String` | `forward ()` | Forward the work item to someone else. |
| `Map < String , List < String >>` | `getAccountSelectionReasonsByApp ()` |  |
| `sailpoint.web.workitem.ApprovalItemFilte` | `getApprovalItemFilter ()` |  |
| `String` | `getApprovalMemberColumnJSON ()` | Returns the JSON representation of the approvalMemberColumns. |
| `List < ColumnConfig >` | `getApprovalMemberColumns ()` | Uses the ApprovalItemGridHelper to calculate the ColumnConfig for the approval item grid based on the approval set and t |
| `sailpoint.web.workitem.ApprovalSetDTO` | `getApprovalSet ()` | DTO to represent the ApprovalSet in the workitem attributes map. |
| `String` | `getAssignmentResults ()` | Handles assignment of a work item owned by a workgroup. |
| `Map` | `getAttributes ()` | Provides direct access to work item variables for those cases when they are nicely formatted. |
| `String` | `getBulkDecision ()` |  |
| `CertificationItemBean.BusinessRoleBean` | `getBusinessRole ()` | If the WorkItem is certification related, and the item represented by the workItem is of type Bundle, return the UI bean |
| `CertificationItemBean.GenericCertifiable` | `getBusinessRoleGrantBean ()` | For workitems related to certifications, with the certification item of type BusinessRoleGrantedCapability/BusinessRoleG |
| `CertificationItemBean.GenericCertifiable` | `getBusinessRoleRelationshipBean ()` | For workitems related to certifications, with the certification item of type BusinessRoleHierarchy/BusinessRolePermit/Bu |
| `CertificationBean` | `getCertification ()` | If the WorkItem is certification related, we will return the CertificationBean representing the certification. |
| `sailpoint.web.certification.Certificatio` | `getCertificationEntityViewBean ()` | For workitems related to certifications, return the JSF bean for the certification entity |
| `CertificationItemBean` | `getCertificationItemBean ()` | Return the CertificationItemBean for this work item. |
| `String` | `getDecisions ()` |  |
| `List <jakarta.faces.model.SelectItem>` | `getDefaultPolicyViolationActions ()` | jsl - for the 3.2 policy violation workflows, this builds a list of the possible actions as defined on the policy. |
| `String` | `getDefaultSortColumn ()` | Sort on application by default |
| `CertificationItemBean.ExceptionBean` | `getException ()` | If WorkItem is certification related, and the certification item is of type Exception, Account, DataOwner, or AccountGro |
| `sailpoint.web.workitem.ApprovalItemFilte` | `getFilter ()` |  |
| `Map < String , Object >` | `getFormArguments ()` | Delegate to the WorkItemFormBean to get the arguments. |
| `sailpoint.service.form.renderer.extjs.Fo` | `getFormBean ()` | If workitem has a form, return the FormRenderer to handle the renderering and processing of the form |
| `Map < String , Object >` | `getFormBeanState ()` | No state is required since this just grabs the construction info off the session. |
| `sailpoint.service.form.renderer.extjs.Fo` | `getFormRenderer ( String formId)` | Only one form in this page, so formId is ignored. |
| `sailpoint.service.form.renderer.extjs.Fo` | `getFormRenderer ( String formId, boolean isIdentityForm)` |  |
| `String` | `getForwardComment ()` |  |
| `String` | `getGridStateName ()` |  |
| `boolean` | `getHasPendingChange ()` |  |
| `sailpoint.web.identity.IdentityDTO` | `getIdentity ()` | For workitems related to certifications, this will return the Identity that the certification item is certifying |
| `List < WorkItem.Level >` | `getLevels ()` |  |
| `Map < String , List >` | `getListAttributes ()` | Specialized attribute map accessor when dealing with components like selectManyListBox that need to post a List, and whi |
| `String` | `getMembersGridJson ()` | JSON representatino of the grid metadata for the approval Items grids. |
| `String` | `getNavigationString ()` |  |
| `String` | `getNewComment ()` |  |
| `SailPointObject` | `getNewObject ()` |  |
| `Identity` | `getNewOwner ()` |  |
| `String` | `getNextForwardPage ()` |  |
| `WorkItem` | `getObject ()` |  |
| `String` | `getObjectDescription ()` | In the event the object implements sailpoint.object.Describable, this will return a localized description. |
| `WorkItem` | `getObjectSafe ()` |  |
| `Identity` | `getOwner ()` |  |
| `String` | `getPageName ()` |  |
| `String` | `getPriority ()` |  |
| `List <jakarta.faces.model.SelectItem>` | `getPrioritySelectItems ()` |  |
| `CertificationItemBean.ProfileBean` | `getProfile ()` | If the workitem is certification related, and the certificationItem is a BusinessRoleProfile, return the ProfileBean rep |
| `int` | `getRemediationCount ()` |  |
| `String` | `getRemediationItemAssignmentResults ()` | Handles assignment of remediation items for work items owned by a workgroup. |
| `String` | `getRequester ()` |  |
| `boolean` | `getRequiresCompletion ()` | True if: 1) the work item is a delegation and the system config REQUIRE_DELEGATION_COMPLETION is true or 2) the work ite |
| `BundleDifference` | `getRoleDifferences ()` | Calculate the differences between the old and new versions of a role. |
| `String` | `getSelectedWorkItemId ()` |  |
| `String` | `getSignoffsEmailTemplate ()` |  |
| `List < WorkItem.State >` | `getStates ()` |  |
| `String` | `getStatus ()` | Determines whether the give workitem id is for an active workitem or one that has been archived. |
| `String` | `getStoreFieldsJson ()` | Uses the ApprovalItemGridHelper to fetch the grid store fields. |
| `String` | `getTaskResultId ()` | The old convention was to leave an "taskResultId" attribute in the WorkItem, we will still recognize that but I am not s |
| `String` | `getType ()` |  |
| `List < WorkItem.Type >` | `getTypes ()` |  |
| `CertificationItemBean.ViolationBean` | `getViolation ()` | If the workitem is certification related, and the certificationItem is a policy Violation, return the ViolationBean repr |
| `sailpoint.web.policy.ViolationViewBean` | `getViolationViewBean ()` | This bean represents either a standard policy violation certification item, or a PolicyViolation forwarded to the curren |
| `Attributes < String , Object >` | `getWorkflowAttributes ()` |  |
| `WorkflowCase` | `getWorkflowCase ()` |  |
| `String` | `getWorkflowCaseId ()` | Formerly used to control whether to show a link to the modeler to see the pending change. |
| `boolean` | `isAccessRequestViewable ()` |  |
| `boolean` | `isAccountGroupEntity ()` |  |
| `boolean` | `isAccountGroupPermissionCertification ()` | Used to customize the columns when displaying working items. |
| `boolean` | `isArchive ()` | Used on rendering pages to display the appropriate format of data. |
| `boolean` | `isAuthorized ( SailPointObject object)` | Checks that the current user should have access to the workitem. |
| `boolean` | `isBusinessCompositionCertification ()` |  |
| `boolean` | `isCanViewPendingChanges ()` |  |
| `boolean` | `isComplete ()` | Return whether the workItem is completed. |
| `boolean` | `isEditable ()` |  |
| `boolean` | `isForwardingCertification ()` |  |
| `boolean` | `isInWorkflowSession ()` |  |
| `boolean` | `isOwnedByWorkgroup ()` |  |
| `boolean` | `isOwnerOrIsInWorkgroup ()` | A method that decides if the logged in user is the owner of within a workgroup that owns a workItem. |
| `boolean` | `isPolicyViolationWorkItem ()` | Indicates that this workitem is not part of a certification, but is a work item to handle an individual policy violation |
| `boolean` | `isPriorityEditingAllowed ()` |  |
| `boolean` | `isStandaloneViolationDelegation ()` | Indicates that the work item in question is a delegated standalone policy violation work item. |
| `boolean` | `isValidViolation ()` | It is possible for a PolicyViolation to be deleted out from under a work item. |
| `String` | `refresh ()` | Save the payload of the work item. |
| `String` | `reject ()` | Return the work item to requester because you will not deal with it. |
| `void` | `restorePageState ( Object state)` |  |
| `Form` | `retrieveExpandedForm ()` | Retrieve the expanded form from the store. |
| `Form` | `retrieveMasterForm ()` | Retrieve the master form from the store. |
| `String` | `returnAction ()` | Mark a work item as returned. |
| `String` | `save ()` | Save the payload of the work item. |
| `void` | `saveNavigationHistoryActionListener (jakarta.faces.event.ActionEvent evt)` | An action listener method that saves the page in the navigation history. |
| `void` | `setBulkDecision ( String bulkDecision)` |  |
| `void` | `setComplete (boolean complete)` | Called by JSF, no-op. |
| `void` | `setDecisions ( String decisionJson)` |  |
| `void` | `setForwardComment ( String forwardComment)` |  |
| `void` | `setForwardingCertification (boolean forwardingCertification)` |  |
| `void` | `setNewComment ( String newComment)` |  |
| `void` | `setNewOwner ( Identity newOwner)` |  |
| `void` | `setNextForwardPage ( String nextForwardPage)` |  |
| `void` | `setPriority ( String priority)` |  |
| `void` | `setRemediationCount (int count)` | Called by JSF, no-op. |
| `void` | `setRequiresCompletion (boolean requiresCompletion)` | Called by JSF, no-op. |
| `void` | `setSelectedWorkItemId ( String workItem)` |  |
| `void` | `setTaskResultId ( String s)` | Need a setter so it can be a hidden field if we post back here but it cannot be changed so ignore it. |
| `void` | `setType ( String type)` | Called by JSF, no-op. |
| `void` | `setWorkflowCaseId ( String id)` | Do Nothing |
| `void` | `storeExpandedForm ( Form form)` | Store the given expanded form for later retrieval. |
| `void` | `storeMasterForm ( Form form)` | Store the given master form for later retrieval. |
| `String` | `updateActivationDates ()` | Update sunrise/sunset dates on approval item. |
| `String` | `updatePriority ()` | Update this work item's priority |
| `String` | `viewAccessRequest ()` | Transition to the identity request associated with this item. |
| `String` | `viewPendingChangeAction ()` | Transition to a page capable of viewing/editing the object being approved. |
| `String` | `viewTaskResultAction ()` | Transition to a task result. |
| `String` | `viewWorkItem ()` | Action to view a different work item navigating from this work item. |
| 欄位 | `ATT_ITEM_ID` | Temporary HttpSession attribute where we store the desired WorkItem id to display when transition from random pages. |
| 欄位 | `CERTIFICATION_TO_FORWARD_ID` |  |
| 欄位 | `FORM_BEAN_WORKITEM_ID` |  |
| 欄位 | `NEXT_PAGE` |  |

---

## 5. 各套件 class 清單（名稱 / 方法數 / 簡述）

### `sailpoint.api`（55 個 class，803 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `AccountGroupService` | class | 15 | A service class for dealing with AccountGroups. |
| `Correlator` | class | 20 | A class to help in finding Link and Identity Objects. |
| `Describer` | class | 8 | This utility enables Describable objects to handle descriptions consistently. Prior to 6.0 |
| `Differencer` | class | 13 | Utility class to compare various objects and generate a summary of the differences. Used b |
| `Differencer.AccountItemComparator` | class | 1 |  |
| `Differencer.BaseComparator` | class | 3 | Common comparator implementation shared by the class-specific comparators. Subclass this a |
| `Differencer.BundleListFilter` | class | 1 | A ListFilter that only includes bundles that reference the application passed into the con |
| `Differencer.BundleSnapshotComparator` | class | 1 | Deep equality comparison for BundleSnapshots. |
| `Differencer.EntitlementGroupComparator` | class | 1 | Deep equality comparison for EntitlementGroups. |
| `Differencer.EntitlementSnapshotComparator` | class | 1 | Deep equality comparison for EntitlementSnapshots. |
| `Differencer.IdentitySnapshotComparator` | class | 1 | Deep equality comparison for IdentitySnapshots. |
| `Differencer.LinkSnapshotComparator` | class | 1 | Deep equality comparison for LinkSnapshots. |
| `Differencer.LinkSnapshotListFilter` | class | 1 | A ListFilter that only includes LinkSnapshots for the application passed into the construc |
| `Differencer.PermissionComparator` | class | 1 | Deep equality comparison for Permissions. |
| `Differencer.PolicyViolationSnapshotComparator` | class | 1 |  |
| `Differencer.RoleAssignmentSnapshotComparator` | class | 1 |  |
| `Differencer.RoleTargetComparator` | class | 1 |  |
| `Differencer.ScorecardComparator` | class | 1 | Deep equality comparison for Scorecards. |
| `DynamicScopeMatchmaker` | class | 4 | This class centralizes the business logic that determines if a DynamicScope applies to an  |
| `EmailNotifier` | interface | 3 | The interface of an object that can send notifications. |
| `EmailSuppressor` | class | 2 | The EmailSuppressor can be used to track who has received an email of a particular type wi |
| `Emailer` | class | 4 | A service that can send emails and capture error messages. |
| `EncodingUtil` | class | 7 | Utility class for hash or encrypt Identity secret, based on setting in system configuratio |
| `EntitlementCorrelator` | class | 39 | The EntitlementCorrelator inspects identities and calculates assigned and detected roles a |
| `Entitlizer` | class | 19 | An API class that handles the create/update/delete of IdentityEntitlement objects as they  |
| `IdentityHistoryService` | class | 18 | Service class used to query for identity history items. |
| `IdentityService` | class | 23 | A service layer that deals with identities. |
| `Localizer` | class | 33 | Utility for dealing with localized attributes. |
| `ManagedAttributer` | class | 39 | The ManagedAttributer provides utility methods for searching, reading, and creating Manage |
| `Matchmaker` | class | 11 | The evaluation engine for the IdentitySelector object. |
| `Matchmaker.CubeMatcher` | class | 1 | Extension of JavaMatcher used with Filter evaluation. Here the target object is expected t |
| `ObjectUtil` | class | 155 | Utility class providing methods to load and analyze SailPointObject subclasses. |
| `PasswordGenerator` | class | 5 | Generate a password based on policies. |
| `PasswordPolice` | class | 29 |  |
| `PasswordPolice.Expiry` | enum | 2 |  |
| `PersistenceManager` | interface | 36 | Interface implemented by classes that provide persistence services. |
| `PersistenceManager.LockParameters` | class | 15 | Encapsulation of lock parameters. |
| `PolicyUtil` | class | 3 | Utilities for analyzing policies and policy violations. |
| `PolicyUtil.ApplicationSummary` | class | 3 | Model for entitlements on a specific application account. While the attribute/permission m |
| `PolicyUtil.EntitlementSummary` | class | 2 | Model for representing entitlements related to SOD violations. This is returned by summari |
| `PolicyUtil.ItemSummary` | class | 2 | Model for one entitlement in an application. Values will be unique. |
| `PolicyUtil.RoleSummary` | class | 1 | Represents a collection of application-specific entitlements, either "free" (the name is n |
| `Provisioner` | class | 48 | Utility class to process ProvisioningProjects and ProvisioningPlans. |
| `RequestManager` | class | 19 | A class providing an API for managing the request processor and submitting asynchronous re |
| `RoleChangeAnalyzer` | class | 1 | RoleChangeAnalyzer is a utility class to calculate provisioning items before and after cha |
| `SailPointContext` | interface | 20 | The primary API for accessing the persistent store and performing core system operations. |
| `SailPointFactory` | class | 32 | Factory service for SailPointContexts. The SailPointContext is the primary API that most o |
| `ScopeService` | class | 21 | Service to deal with scopes. While the Scoper is more aimed at scope services as they rela |
| `ScopeService.DeletionOptions` | class | 3 | DeletionOptions provide information about what to do with scope references when a scope is |
| `TaskManager` | class | 35 | A utility class providing task management services. |
| `Terminator` | class | 12 | Utility class that can delete SailPointObject subclasses while carefully pruning reference |
| `Workflower` | class | 64 | A class for managing the lifecycle and side effects of Workflows and WorkItems. For develo |
| `Workflower.AssignmentAudit` | class | 11 | A representation of a work item assignment audit event. This class is a wrapper around Aud |
| `Workflower.ForwardAudit` | class | 7 | A representation of a forwarding audit event. This class is a wrapper around AuditEvents t |
| `Workflower.ForwardType` | enum | 2 | Enumeration of types of forwards. |

### `sailpoint.integration`（49 個 class，526 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `AbstractIntegration` | class | 7 | A base implementation of IntegrationInterface that stubs out most methods methods to throw |
| `ApacheHttpClient` | class | 25 | An implementation of HttpClient that delegates all calls to the Apache HTTP client. |
| `AuthenticationUtil` | class | 13 | A utility to help perform authentication for REST requests. |
| `AuthenticationUtil.AuthType` | enum | 5 |  |
| `AuthenticationUtil.ValidationContext` | class | 3 | This class is used by the JWT validation process. It will keep track of any errors and the |
| `Authenticator` | interface | 1 | An interface used by the IntegrationServlet to provide pluggable authentication. |
| `Base64` | class | 17 | Encodes and decodes to and from Base64 notation. |
| `Base64.InputStream` | class | 2 | A Base64.InputStream will read data from another java.io.InputStream , given in the constr |
| `Base64.OutputStream` | class | 6 | A Base64.OutputStream will write data to another java.io.OutputStream , given in the const |
| `Cryptographer` | class | 5 |  |
| `HttpClient` | interface | 24 | An HttpClient issues HTTP requests. |
| `IIQClient` | class | 31 | Class providing a convenient interface for SailPoint IIQ web services. |
| `IIQClient.AuthorizationService` | class | 0 | Helper class IIQClient.checkAuthorization(String, String) . |
| `IIQClient.AuthorizationService.CheckAuthorizationResult` | class | 5 | Encapsulates the result of checking authorization. |
| `IIQClient.AuthorizationService.Consts` | class | 0 | Constants used by the authorization service. |
| `IIQClient.IdentityService` | class | 0 | Helper class for identity create and update methods. |
| `IIQClient.IdentityService.Consts` | class | 0 | Constants used for identity create and update. |
| `IIQClient.IdentityService.Consts.AttributeNames` | class | 0 | JSON attributes in the POST request bodies to create and update an identity. |
| `IIQClient.IdentityService.CreateOrUpdateResult` | class | 5 | Encapsulates the result or creating or updating an identity. |
| `IIQClient.PasswordService` | class | 0 | Helper class used by IIQClient.checkPasswordPolicy(String, String) . |
| `IIQClient.PasswordService.CheckPasswordResult` | class | 5 | Encapsulates results from IIQClient.checkPasswordPolicy(String, String) |
| `IIQClient.PasswordService.Consts` | class | 0 | Constants used for password policy checking. |
| `IntegrationInterface` | interface | 7 | Interface that defines the methods that may be supported by an integrated provisioning sys |
| `IntegrationServlet` | class | 7 | An HttpServlet to convert a set of REST request into calls to an IntegrationInterface clas |
| `JsonUtil` | class | 4 | Utility class for rendering and parsing JSON. Dates are rendered as strings, but they do n |
| `JsonUtil.JsonParseException` | class | 0 | This internal exception is thrown when this class encounters a parse exception during proc |
| `ListResult` | class | 8 | Transfer object that is used to send back a list of results which may be sorted and paged. |
| `ObjectResult` | class | 4 | Simple RequestResult that returns a single object. |
| `ProvisioningPlan` | class | 19 | Class used maintain a complex provisioning request involving several applications. |
| `ProvisioningPlan.AccountRequest` | class | 24 | A request to modify a single account. |
| `ProvisioningPlan.AttributeRequest` | class | 16 | A request to add, remove, or set the value(s) of an attribute on an object or account. |
| `ProvisioningPlan.ObjectRequest` | class | 14 | A request for a non-account object (eg - a group). |
| `ProvisioningPlan.PermissionRequest` | class | 18 | A request to add, remove, or set permissions. |
| `RemoteIntegration` | class | 8 | Implementation of IntegrationInterface that uses REST resources to communicate with the pr |
| `RequestResult` | class | 26 | A RequestResult holds information about a request on an integration system. Often requests |
| `RestClient` | class | 17 | Utility class for sending REST-style requests and parsing responses. Responses are assumed |
| `RestClient.ConnectionProblemException` | class | 2 | Exception indicating a connection exception. |
| `RestServlet` | class | 27 | An HttpServlet to handle REST requests. |
| `RoleDefinition` | class | 13 | Class used to convey a role definition through the web-services interface to a provisionin |
| `RoleEntitlement` | class | 13 | Class used to convey a role definition through the web-services interface to a provisionin |
| `RoleResource` | class | 10 | Class used to convey a role definition through the web-services interface to a provisionin |
| `SailPointHttpClient` | class | 52 | A custom implementation of HttpClient. By default we use the ApacheHttpClient . |
| `SailPointHttpClient.Cookie` | class | 13 | Helper class containing information about cookies. |
| `TraceExecutor` | class | 15 | Implementation of IntegrationExecutor interface used for system testing. This prints infor |
| `Util` | class | 29 | Various utilities copied over from the sailpoint.tools package. |
| `ValidationContext` | class | 3 | This class is used by the JWT validation process. It will keep track of any errors and the |
| `XmlUtil` | class | 19 | Utilities for creating and parsing XML. |
| `XmlUtil.SailPointEntityResolver` | class | 1 | Custom entity resolver that handles different locations. |
| `XmlUtil.SailPointErrorHandler` | class | 3 | Custom error handler that just throws exceptions. |

### `sailpoint.connector`（21 個 class，256 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `AbstractConnector` | class | 75 | A base abstract connector that is intended to be extended by all Connector classes. Extend |
| `AbstractFileBasedConnector` | class | 4 | A class that offers file transport services for File Based Connectors. Classes that extend |
| `AuthenticationFailedException` | class | 0 | The base exception thrown by components. |
| `CollectorServices` | class | 34 | A class that offers services that are common for all Connectors and Collectors in Identity |
| `ConnectionFailedException` | class | 0 | The base exception thrown by components. |
| `Connector` | interface | 45 | The Connector interface allows IIQ to authenticate and read data from to enterprise applic |
| `ConnectorException` | class | 1 | The base exception thrown by all connectors. |
| `ConnectorFactory` | class | 8 | The ConnectorFactory factory to aid in getting connectors. |
| `DelimitedFileConnector` | class | 29 | A connector that can be used to read data from one or more delimited text files. There are |
| `ExpiredPasswordException` | class | 8 | A connector exception indicating that authentication failed because of an expired password |
| `InsufficientPermissionException` | class | 0 | InsufficientPermissionException thrown when an user has insufficient permissions to perfor |
| `InvalidConfigurationException` | class | 0 | This exception thrown when an application lacking some configuration. During any operation |
| `InvalidRequestException` | class | 0 | InvalidRequestException thrown when the invalid input request is provided to the managed s |
| `InvalidResponseException` | class | 0 | InvalidResponseException thrown when an invalid response is detected. 1)During aggregation |
| `JDBCConnector` | class | 48 | A connector that can be used to read data from JDBC enabled database engines. This connect |
| `JDBCConnector.DatabaseType` | enum | 2 |  |
| `JDBCConnector.ProbeResult` | enum | 2 | Result of the canary probe: READY (strict TLS), NOT_READY (weak cipher), or INCONCLUSIVE ( |
| `ObjectAlreadyExistsException` | class | 0 | ObjectAlreadyExistsException thrown when object we are trying to create is already exist o |
| `ObjectNotFoundException` | class | 0 | The base exception thrown by components. |
| `SchemaNotDefinedException` | class | 0 | The base exception thrown by components. |
| `TimeoutException` | class | 0 | TimeoutException thrown when the managed system does not respond and number of attempts to |

### `sailpoint.api.nativeidentitychange`（20 個 class，71 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `AbstractNativeIdentityChangePropagator` | class | 9 | Abstract base class that implements NativeIdentityChangePropagator . This provides default |
| `AbstractNativeIdentityChangeRolePropagator` | class | 2 | This class provides an abstract implementation of NativeIdentityChangePropagator that prop |
| `AccountNativeIdentityChangeIdentityPropagator` | class | 1 | This will propagate account type native identity changes to Identity objects by creating ' |
| `GroupNativeIdentityChangeIdentityPropagator` | class | 1 | This will propagate group type native identity change to Identity object by creating 'Iden |
| `NativeIdentityChangeApplicationPropagator` | class | 2 | This class provides an implementation of NativeIdentityChangePropagator that propagates Na |
| `NativeIdentityChangeCorrelationConfigPropagator` | class | 2 | This class provides an implementation of NativeIdentityChangePropagator that propagates Na |
| `NativeIdentityChangeDynamicScopePropagator` | class | 2 | This class provides an implementation of NativeIdentityChangePropagator that propagates Na |
| `NativeIdentityChangeFormPropagator` | class | 2 | This class provides an implementation of NativeIdentityChangePropagator that propagates Na |
| `NativeIdentityChangeGenericPropagator` | class | 1 | This class provides an implementation of NativeIdentityChangePropagator that delegates all |
| `NativeIdentityChangeGroupDefinitionPropagator` | class | 2 | This class provides an implementation of NativeIdentityChangePropagator that propagates Na |
| `NativeIdentityChangeIdentityTriggerPropagator` | class | 2 | This class provides an implementation of NativeIdentityChangePropagator that propagates Na |
| `NativeIdentityChangePasswordPolicyHolderPropagator` | class | 2 | This class provides an implementation of NativeIdentityChangePropagator that propagates Na |
| `NativeIdentityChangePolicyPropagator` | class | 3 | This class provides an implementation of NativeIdentityChangePropagator that propagates Na |
| `NativeIdentityChangePropagator` | interface | 10 | Interface of NativeIdentityChangeEvent propagators. New implementations of this interface  |
| `NativeIdentityChangeRolePropagatorCorrelationModel` | class | 1 | A role propagator which searches the in-memory CorrelationModel for relevant Bundles rathe |
| `NativeIdentityChangeRulePropagator` | class | 2 | This class provides an implementation of NativeIdentityChangePropagator that propagates Na |
| `NativeIdentityChangeUtil` | class | 25 |  |
| `NativeIdentityStringReplacer` | class | 1 | Native Identity String replacement class. |
| `StringReplacer` | interface | 1 | Interface for string replacement. Can be implemented by custom replacer class. |
| `UnfinishedNativeIdentityChangeException` | class | 0 |  |

### `sailpoint.workflow`（19 個 class，359 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `AbstractWorkflowHandler` | class | 18 | Skeleton implementation of the WorkflowHandler class. Extend this when implementing a cust |
| `ApprovalLibrary` | class | 12 |  |
| `BatchRequestLibrary` | class | 9 | Workflow library for processing batch requests |
| `GroupLibrary` | class | 14 | Workflow library containing utilities for group management. |
| `IdentityLibrary` | class | 86 | Workflow library containing utilities for identity management. |
| `IdentityRequestLibrary` | class | 16 | A Collection of library method designed to handle the create, update and complete of an Id |
| `IdentityRequestLibrary.RequestItemizer` | class | 4 | Utility class to help derive RequestItems from the ProvisioningPlan(s) that are passed int |
| `LCMLibrary` | class | 0 |  |
| `MFALibrary` | class | 16 | Workflow library used in MultiFactor Authentication workflow providers. |
| `MFALibrary.DuoCred` | class | 0 |  |
| `PAMLibrary` | class | 7 | A workflow library with methods that are used with PAM workflows. |
| `PolicyViolationLibrary` | class | 7 | A workflow library with methods related to policy violation workflows. |
| `RapidSetupLibrary` | class | 26 |  |
| `RoleLibrary` | class | 15 | A workflow library with methods related to role model approvals. |
| `SAPGRCIntegrationLibrary` | class | 31 |  |
| `StandardWorkflowHandler` | class | 25 | Default WorkflowHandler for most IdentityIQ workflows. You should not need to replace this |
| `StandardWorkflowHandler.EmailArgument` | enum | 3 | Constants for WorkflowContext arguments when sending an email. |
| `WorkflowContext` | class | 58 | Runtime information maintained by the workflow engine as it advances through a workflow ca |
| `WorkflowHandler` | interface | 12 | The interface of a class that can be registered to handle notifications of progress throug |

### `sailpoint.tools`（16 個 class，388 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `CloseableIterator` | interface | 3 | Similar to the Iterator interface, but with an additional close() method that can clean up |
| `EmailException` | class | 4 | An exception for errors sending emails. |
| `GeneralException` | class | 3 | The base exception thrown by most IdentityIQ classes. |
| `JdbcUtil` | class | 44 | Various JDBC utilities. |
| `JdbcUtil.ClobHandler` | interface | 2 | Simple interface so the Oracle dependencies can be wrapped in a class that can be called b |
| `JdbcUtil.ConnectorType` | enum | 2 |  |
| `JsonHelper` | class | 63 | A utility class that helps to format various JSON responses. |
| `JsonHelper.JsonOptions` | enum | 2 |  |
| `Message` | class | 26 | A class containing all the elements needed to generate localized message text, including t |
| `Message.Type` | enum | 2 | Type or severity of the message. |
| `Util` | class | 233 | Various utilities. |
| `Util.IConverter` | interface | 1 |  |
| `Util.IMatcher` | interface | 1 |  |
| `Util.ListElementWrapper` | interface | 1 | A ListElementWrapper is responsible for wrapping (or transforming) each element of a List  |
| `Util.ListFilter` | interface | 1 | Interface that is used with filter(List , ListFilter ) to specify which elements should no |
| `Util.ParseException` | class | 0 | A runtime exception that is thrown when decoding fails. |

### `sailpoint.web.certification`（12 個 class，257 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `CertificationBean` | class | 153 | A JSF UI bean which is used for a user to certify to entitlements. |
| `CertificationBean.SaveListener` | interface | 1 | A listener interface that is notified when the certification bean is saved. |
| `CertificationBean.SubCertPager` | class | 2 | Used to construct paged results within a certification |
| `CertificationItemBean` | class | 43 | UI bean classes for items within certifications. |
| `CertificationItemBean.ApplicationLoader` | class | 1 | A Map Loader that returns applications given an application name. |
| `CertificationItemBean.BusinessRoleBean` | class | 12 | UI bean used to hold information about business role certification. |
| `CertificationItemBean.EntitlementBean` | class | 2 | Base bean for entitlement items. |
| `CertificationItemBean.ExceptionBean` | class | 24 | UI bean used to hold information about exceptional entitlement certification. |
| `CertificationItemBean.ExceptionBean.IdentityBeanLight` | class | 4 |  |
| `CertificationItemBean.GenericCertifiableBean` | class | 4 |  |
| `CertificationItemBean.ProfileBean` | class | 9 | UI bean which exposed the properties of a given profile under certification. Used to popul |
| `CertificationItemBean.ViolationBean` | class | 2 | UI bean used to hold information about PolicyViolations. PolicyViolation is already a dece |

### `connector.common`（8 個 class，94 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `JsonUtil` | class | 19 | Utility class for rendering and parsing JSON. Developers can makes use of methods from Jso |
| `JsonUtil.JsonParser` | class | 16 |  |
| `JsonUtil.JsonParserBuilder` | class | 6 | Builder for creating a JsonParser instance. |
| `LoggingUtil` | class | 18 |  |
| `SecurityUtil` | class | 1 | The SecurityUtil class contains methods for performing common basic security related opera |
| `XmlUtil` | class | 30 | Utilities for creating and parsing XML. |
| `XmlUtil.SailPointEntityResolver` | class | 1 | Custom entity resolver that handles different locations. |
| `XmlUtil.SailPointErrorHandler` | class | 3 | Custom error handler that just throws exceptions. |

### `openconnector.rest.request`（6 個 class，38 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `CreateRequest` | class | 4 | Represents a API request to create an object. |
| `DeleteRequest` | class | 1 | Represents a REST API request to delete an object. |
| `GetRequest` | class | 3 | Represents a API request to retrieve a specific object. |
| `QueryRequest` | class | 22 | Represents a API request to retrieve all objects matching specified criteria. |
| `Request` | class | 4 | Base class for all WSAPI requests. Subclasses classes should provide an implementation of  |
| `UpdateRequest` | class | 4 | Represents a API request to update an object. |

### `openconnector.rest.response`（6 個 class，20 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `CreateResponse` | class | 4 | Represents a WSAPI response from creating an object |
| `DeleteResponse` | class | 1 | Represents a WSAPI response from deleting an object |
| `GetResponse` | class | 2 | Represents a WSAPI response from retrieving a single object. |
| `QueryResponse` | class | 5 | Represents a WSAPI response from querying for objects. |
| `Response` | class | 4 | Represents a WSAPI response. |
| `UpdateResponse` | class | 4 | Represents a WSAPI response from updating an object. |

### `sailpoint.tools.ldap`（5 個 class，29 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `AttributeDefinition` | class | 6 | An AttributeDefinition represents an attribute definition defined in an LDAP schema. RFC:  |
| `LDAPUtil` | class | 7 | Utility class to help with LDAP access. |
| `ObjectClass` | class | 12 | An ObjectClass represents an object class defined in an LDAP schema. Note that the attribu |
| `ObjectClass.Type` | enum | 2 | Enumeration of the types of object classes. |
| `Schema` | class | 2 | A Schema represents the object classes and attribute definitions returned from an LDAP sch |

### `sailpoint.rapidsetup.plan`（4 個 class，44 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `BasePlanBuilder` | class | 11 | Base class for Joiner, Mover and Leaver plan builders. |
| `LeaverAppConfigProvider` | interface | 9 | Application configuration provider for Leaver. |
| `LeaverConfigBuilder` | class | 13 | Class allows to create and configure LeaverConfigBuilder. |
| `LeaverPlanBuilder` | class | 11 | Useful Leaver Plan Builder for building plan and deferred plans, adding and processing App |

### `openconnector.rest.Util`（3 個 class，10 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `Fetch` | class | 1 | Represents a list of fields to be returned in responses from the WSAPI. |
| `QueryFilter` | class | 5 | Represents a query filter to be applied to query requests. More on the WSAPI query syntax  |
| `Ref` | class | 4 | Provides utility methods for working with ref URLs. |

### `sailpoint.plugin`（3 個 class，38 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `PluginBaseHelper` | class | 11 | Helper methods that provide functionality that all base plugin classes will provide such a |
| `PluginContext` | interface | 10 | Interface for plugin developers to access a connection to the plugin database and retrieve |
| `PluginsUtil` | class | 17 | Utility methods for working with plugins. |

### `openconnector.oauth.jwt`（2 個 class，31 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `AbstractJwtClient` | class | 29 | AbstractJwtClient provides an abstraction for different JWT implementations to implement.  |
| `EncryptionAlgorithm` | enum | 2 | Enum containing supported encryption types of private key for JWT purposes. |

### `sailpoint.api.certification`（2 個 class，29 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `DataOwnerCertifiableEntity` | class | 13 | This implementation of CertifiableEntity is used for Data Owner certifications. Data Owner |
| `DataOwnerCertifiableEntity.DataItem` | class | 16 | Represents a data item used in DataOwnerCertifiableEntity. The DataItem class encapsulates |

### `sailpoint.connector.util`（2 個 class，19 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `JDBCUtil` | class | 17 | Various JDBC utilities. |
| `JDBCUtil.ConnectorType` | enum | 2 |  |

### `sailpoint.policy`（2 個 class，7 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `AbstractPolicyExecutor` | class | 4 | An implementation of PolicyExecutor that provides utility methods common to most executors |
| `BasePluginPolicyExecutor` | class | 3 | Base class that a plugin policy executor implementation should inherit from if it requires |

### `sailpoint.reporting.datasource`（2 個 class，6 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `JavaDataSource` | interface | 2 | This class allows a java datasource implement to be used with the GridReportExecutor. |
| `LiveReportDataSource` | interface | 4 | Extension of the TopLevelDataSource interface that allows us to execute the datasource out |

### `sailpoint.server`（2 個 class，7 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `BasePluginService` | class | 3 | Base class that a plugin service implementation should inherit from if it requires common  |
| `WorkItemHandler` | interface | 4 | The interface of a class that can be registered to handle modification to work items. Hand |

### `sailpoint.task`（2 個 class，12 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `AbstractTaskExecutor` | class | 9 | An implementation of TaskExecutor that provides a set of common utilities for executor cla |
| `BasePluginTaskExecutor` | class | 3 | Base class that a plugin task executor implementation should inherit from if it needs to l |

### `sailpoint.tools.xml`（2 個 class，21 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `AbstractXmlObject` | class | 10 | Base class for objects that want to provide an XML serialization but do not need to be fir |
| `XMLObjectFactory` | class | 11 | Primary control class for XML serialization and deserialization. To obtain the singleton f |

### `sailpoint.web`（2 個 class，141 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `UtilBean` | class | 17 | A request scoped bean providing several commonly used properties, primarily for populating |
| `WorkItemBean` | class | 124 | A JSF UI bean that displays and allows working with work items. |

### `openconnector.connector`（1 個 class，4 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `ConnectorProxy` | class | 4 |  |

### `openconnector.rest`（1 個 class，36 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `RestApi` | class | 36 | This is main interface to the Rest API. Provides CRUD and query operations. |

### `sailpoint`（1 個 class，15 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `Version` | class | 15 | Class providing static methods to obtain product version information. |

### `sailpoint.recommender`（1 個 class，20 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `RecommenderUtil` | class | 20 | Some useful high-level utility methods for dealing with recommendations for approvals and  |

### `sailpoint.rest.plugin`（1 個 class，4 個方法）

| class | 類型 | 方法 | 簡述 |
| --- | --- | --- | --- |
| `BasePluginResource` | class | 4 | The base class for all plugin REST resources. This class provides easy access to plugin se |

### `sailpoint.object`（587 個 class，11141 個方法）

資料模型套件，class 數量最多。以下只列方法數前 40 名；完整清單見 CSV。

| class | 方法 | 簡述 |
| --- | --- | --- |
| `CertificationDefinition` | 435 | Certification definitions hold information that specify how certifications should be creat |
| `Identity` | 267 | The core class representing the "identity cube". |
| `Certification` | 253 | The representation for one certification process. This class is different from most in tha |
| `Application` | 204 | The definition of an application. |
| `SailPointObject` | 170 | Common base class for all SailPoint objects with identity in the persistent store. |
| `CertificationItem` | 165 | The state of one item within an Certification. There are several types of certification it |
| `Certification.CertificationStatistics` | 145 |  |
| `Bundle` | 124 | A class used to represent roles. The class name is Bundle for historical reasons (represen |
| `ConnectorTestConfig.ConnectorTest` | 123 | Inner class ConnectorTests that describes the behavior of each individual test. |
| `WorkItem` | 118 |  |
| `Workflow.Approval` | 113 |  |
| `UIConfig` | 112 |  |
| `ManagedAttribute` | 109 | ManagedAttributes represent attribute or permission values on applications that are manage |
| `ProvisioningPlan` | 107 | Class used maintain a complex provisioning request involving several applications. |
| `Field` | 105 |  |
| `IdentityRequest` | 101 |  |
| `Schema` | 98 | Class used to describe each object type supported by an application. |
| `MetadataValidationDefinition` | 88 | Blueprint for metadata validation campaigns. Defines what to validate (e.g. entitlements o |
| `ProvisioningProject` | 88 | An object maintaining the state of a complex provisioning process. The project may include |
| `Form` | 87 |  |
| `CertificationEntity` | 81 | The state of one entity(Identity, AccountGroup/ManagedAttribute, etc) within an Certificat |
| `WorkItemArchive` | 78 |  |
| `ProvisioningPlan.AbstractRequest` | 75 | The common representation of a request for one resource object. This is subclassed by Obje |
| `Workflow.Step` | 71 | Structurally a step can be one of three types: action - an immediate action workflow - the |
| `Link` | 69 | Class used represent accounts on applications correlated to an identity. |
| `Policy` | 69 | A class encapsulating the definition of a policy. There are several types of policy but th |
| `Visitor` | 67 | Base visitor for objects in the SailPoint model. |
| `Workflow` | 67 |  |
| `PolicyViolation` | 65 | A class holding information about one policy violation for an Identity. |
| `CertificationAction` | 64 | An object that represents an certification decision. These can be stored on both Certifica |
| `ColumnConfig` | 62 | A ColumnConfig holds information about columns of a grid, including the header for the col |
| `ConnectorOperationData` | 60 |  |
| `AbstractCertificationItem` | 59 | Abstract superclass for a certifiable item in a certification. In some customer situations |
| `IdentityRequestItem` | 59 | An object to describe the items that were requested for provisioning. This object is a jus |
| `Plugin` | 59 | Plugin object to store information about a specific Plugin used by the Plugin framework. T |
| `QueryOptions` | 57 | Class used to specify options to a database query. |
| `TaskItem` | 57 |  |
| `TaskResult` | 57 |  |
| `NotificationConfig` | 55 | A class holding information about when and how to execute notifications, reminders, escala |
| `IntegrationConfig` | 54 | Class to hold configuration for an Identity Management (IDM) system integration. |

---

## 6. 完整逐方法清單（CSV）

| 項目 | 內容 |
| --- | --- |
| 路徑 | `analysis/inventory/iiq90-javadoc-api.csv` |
| 筆數 | 837 個 class、1111 個建構子、14426 個方法、3164 個欄位 |
| 欄位 | `package` · `class` · `kind` · `member_kind` · `return_or_modifier` · `signature` · `description` |
| 用途 | 用 grep 找「哪個 class 有哪個方法」，再回 javadoc 或 javap 確認細節 |
| 版控 | **不進版控**（`.gitignore` 已忽略）；本機產生後自行保留 |

重新產生方式：解出 WAR 內 `doc/javadoc/` 後，解析 `allclasses-index.html` 與各 class 頁的 `method-summary` / `constructor-summary` / `field-summary` 區塊。

---

## 7. 風險與注意

1. **javadoc 不等於可用清單** —— 未文件化的 class 仍可被 plugin 呼叫，但升級不保證相容
2. **委派與授權都在未文件化區** —— `sailpoint.rest.ui.*` 與 `sailpoint.authorization.*` 必須設版本區間並在升級時實測
3. **javadoc 的簽章以文件為準** —— 實際編譯請以 `javap` 或 IDE 為準（文件可能與 jar 不同步）
4. **CSV 是快照** —— 僅對應 9.0（2026-10 build）；8.5 的 javadoc 結構相同但內容不同

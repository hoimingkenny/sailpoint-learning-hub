# Plan — changing the IdentityIQ 9.0 Access Request source pages

Target: the request item on the Access Request page is not descriptive enough.
Prepared 14 Dec 2026 from the shipped IdentityIQ 9.0 drop at `~/Downloads/identityiq-9` (`identityiq.war`, Oct 2026 build).

Every claim below was verified against the shipped WAR and the 9.0 product help — file paths, class names, endpoints and line references are taken from the artifact, not from documentation.

> **Route decision: plugin only.** We cannot modify the shipped WAR, so Tiers 0–2 below are out of scope. The actionable plan is `analysis/access-request-plugin-plan.md` — fullPage plugin page, snippet enrichment, or both. The source chain documented here is what that plan is built on.

---

## 1. The finding that shapes everything

**The description is already in the browser. The page simply never binds it.**

`common/model/AccessRequestItem.js` — the model behind `itemsCtrl.items` — maps the payload field directly:

```js
this.id=d.id, this.accessType=d.accessType, this.displayableName=d.displayableName,
this.owner=d.owner, this.description=d.description, this.icon=d.icon,
this.application=d.application, this.attribute=d.attribute, this.value=d.value,
this.riskScoreWeight=d.riskScoreWeight, this.permitted=d.permitted,
this.classifications=d.classifications, this.recommendation=..., this.iiqElevatedAccess=...
```

The payload comes from `/ui/rest/requestAccess/accessItems`, served by `sailpoint.rest.ui.requestaccess.AccessItemListResource` (via `BaseAccessItemListResource`).

So the catalog page receives `description` on every item and renders only the name. **No new API, no new server field, no database change is needed to show a description.**

## 2. What the original page renders

`ui/accessRequest/addAccess.xhtml` — the catalog card (one `panel` per item):

```html
<div class="panel" ng-repeat="item in itemsCtrl.items">
  <div class="panel-heading bg-light lter">
    <div class="v-middle header-cell">
      <sp-select-button sp-selected="{{itemsCtrl.isItemSelected(item)}}" ... />
    </div>
    <div class="v-middle h5 header-cell-text">
      <strong>{{item.getDisplayableName() || item.getName()}}</strong>      <!-- the only item text -->
      <span ng-if="((item.isRole() || item.isEntitlement()) && item.isIiqElevatedAccess())"> ... </span>
    </div>
    <div ng-if="item.hasClassifications()" class="v-middle header-cell-button">
      <sp-access-item-classification-icon sp-item="item" />
    </div>
    <div ng-if="itemsCtrl.isRecommendationSearchType() && item.isRecommended()" class="v-middle header-cell-button">
      <sp-recommendation-icon sp-recommendation="item.getRecommendation()" ... />
    </div>
    <div class="v-middle header-cell-button">
      <button class="btn btn-white btn-sm" ng-click="itemsCtrl.showItemDetails(item)"
              aria-label="{{'ui_access_request_current_access_details_btn_sr' | spTranslate : (item.getDisplayableName() || item.getName()) }}">
        {{'ui_access_request_current_access_details_btn' | spTranslate }}     <!-- Details button -->
      </button>
    </div>
  </div>
  <!-- PERMITTED ROLES EXPANDO only -->
</div>
```

`ui/accessRequest/reviewAccess.xhtml` — the review step — repeats the pattern three times, for requested, permitted and removed items:

```html
<strong>{{ requestedItem.item.getDisplayableName() || requestedItem.item.getName() }}</strong>
<strong>{{ permittedItem.item.getDisplayableName() || permittedItem.item.getName() }}</strong>
<strong>{{ removedItem.item.getDisplayableName() || removedItem.item.getName() }}</strong>
```

The description is only reachable through the **Details** overlay. That is exactly the complaint.

### The rendering machinery already exists

- `sp-more-less-toggle` (`common/directive/MoreLessToggleDirective.js`, template `common/directive/template/more-less-toggle-directive.html`) — a show-more/show-less text block with an `srLabel` for screen readers, `smallMaxLength` 200 / `largeMaxLength` 400, and an `encodeHtml` option.
- `accessRequest/AccessRequestModule.js` **already imports `common/directive/DirectiveModule`** — so `sp-more-less-toggle` is available on the access request pages with no module wiring change.
- The violation-review and work-item panels already use exactly this pattern:
  ```html
  <p class="text-muted" ng-if="ctrl.getDescription()">
    <sp-more-less-toggle text="{{ ::ctrl.getDescription() }}"></sp-more-less-toggle>
  </p>
  ```
- `accessRequest/AccessRequestReviewCtrl.js` already exposes `getDescription()` (returns `requestedItem.getDescription()` or `requestedItem.description`). The review template just never calls it.
- `common/widget/RoleEntitlementDescriptionDirective.js` + `entitlement-description-directive.html` is the existing entitlement-description widget (renders `ctrl.entitlement.description` with `ng-bind-html`), used by the classic entitlement list.

## 3. The full source chain

**Two rendering stacks ship in 9.0.** The modern AngularJS one is what the request flow uses.

| Layer | Location |
| --- | --- |
| Facelets (AngularJS host pages) | `ui/accessRequest/` — `addAccess`, `removeAccess`, `reviewAccess`, `selectUser`, `manageAccess`, `userAccessRequest`, `userAccessRequestSelf`, `accessRequestData` (0 bytes) |
| AngularJS bundle | `ui/js/bundles/SailPointBundle.js` — 694 SystemJS modules, **218 HTML templates inlined as strings**; plus `SailPointBundleLibrary.js`, `SailPointClassicBundle.js` |
| Angular routes | `accessRequest/AccessRequestRoutingConfig.js` — `accessRequest.manageAccess.add` → `addAccess.jsf` / `AccessRequestItemsCtrl`; `accessRequest.review` → `reviewAccess.jsf` / `AccessRequestReviewCtrl`; self-service variants under `accessRequestSelf` |
| Controllers / services | `accessRequest/AccessRequestItemsCtrl.js`, `AccessRequestReviewCtrl.js`, `AccessRequestFlowCtrl.js`, `CurrentAccessItemsCtrl.js`, `AccessRequestItemsService.js`, `AccessRequestDataService.js` |
| Models | `common/model/AccessRequestItem.js` (catalog item), `accessRequest/model/RequestedAccessItem.js`, `CurrentAccessItem.js`, `RemovedAccessItem.js` |
| Shared card / column UI | `common/dataview/card/CardDataDirective.js`, `CardListConfig.js`, `common/dataview/column/MoreLessToggleColumnDirective.js` |
| Server REST (UI) | `sailpoint.rest.ui.requestaccess.*` → `/ui/rest/requestAccess/accessItems`, `/currentAccessItems`, `/accessItems/{id}/additionalQuestions` |
| Server REST (core) | `/rest/*`, `/scim/v2/*`, `/oauth2/token` (JAX-RS servlets in `WEB-INF/web.xml`) |
| Server column definitions | `sailpoint.service.useraccess.UserAccessSearchColumns` — `COLUMN_DISPLAYABLE_NAME`, `COLUMN_APP_NAME`, `COLUMN_RISK_SCORE`, `COLUMN_VALUE`, `COLUMN_PERMITTED_ROLE`, `COLUMN_POP_STATS` … **no description column** |
| Column config (XML) | `WEB-INF/config/init-lcm.xml` — `uiAccessItemsColumnsRole/Entitlement`, `uiCurrentAccessItemsColumnsRole/Entitlement`, `uiIdentityRequestItemsColumns`, `uiIdentityRequestItemsPasswordColumns`, `uiIdentityRequestItemsIdentityColumns`, `uiViolationReviewRequestedEntitlement/Role`, `uiAccessRequestItemPopulationColumns`, `uiBatchRequestItemsTableColumns` |
| Messages | `sailpoint/web/messages/iiqMessages.properties` (+ ~20 locales) inside `WEB-INF/lib/identityiq.jar` |
| Classic stack (for contrast) | `accessRequest/accessRequest.xhtml`, `manage/accessRequest/accessRequestDetails.xhtml`, `scripts/sailpoint/web/manage/accessRequests/AccessRequestsGrid.js` |
| CSS hooks | `css/iiq-custom.css`, `css/end-user-custom.css`, `css/brand/style.css` (empty), `css/sailpoint/web/manage/accessRequest/accessrequest.css` |

### How a field reaches the screen

```
column config (init-lcm.xml)  ──▶  /column-config/entries?key=...  ──▶  colConfig.getObjectValue(model)
                                                                              │
item payload (/ui/rest/requestAccess/accessItems)  ──▶  AccessRequestItem.js  ──▶  item.getDescription()
```

The card body renders `sp-column-data` per configured column; the **header** of the card (where the name sits) is hard-coded in the Facelets template and is not column-config driven. The description belongs in the header, so a column-config change alone will not put it there.

## 4. The changes, in four tiers

Pick the lowest tier that meets the goal. Each tier is cumulative.

### Tier 0 — configuration only (no code, no WAR change)

Extend the column config lists in `WEB-INF/config/init-lcm.xml`:

```xml
<entry key="uiAccessItemsColumnsEntitlement">
  <value>
    <List>
      <!-- Displayable fields -->
      <ColumnConfig dataIndex="displayableAccessType" headerKey="ui_access_type"/>
      <ColumnConfig dataIndex="owner" property="owner.displayName" headerKey="ui_access_owner" />
      <ColumnConfig dataIndex="application" property="application.name" headerKey="ui_access_application" />
      <ColumnConfig dataIndex="description" property="description" headerKey="ui_access_description" />   <!-- new -->
      ...
```

Add `ui_access_description` to `iiqMessages.properties` (and the locales you support).

**Caveat that decides whether this tier is enough:** these config entries are applied into the database at install/upgrade. Editing the XML in a new WAR does **not** change an existing instance — the stored `ColumnConfig` objects must also be updated (re-run the config, or ship an upgrade XML). It also only affects the *details panel / data table*, not the card header.

### Tier 1 — Facelets only (the actual fix for the complaint)

Edit the item header in `ui/accessRequest/addAccess.xhtml`:

```diff
  <div class="v-middle h5 header-cell-text">
    <strong>{{item.getDisplayableName() || item.getName()}}</strong>
    <span ng-if="((item.isRole() || item.isEntitlement()) && item.isIiqElevatedAccess())"> ... </span>
+   <div class="header-cell-description text-muted" ng-if="item.getDescription()">
+     <sp-more-less-toggle text="{{item.getDescription()}}"
+                           sr-label="{{item.getDisplayableName() || item.getName()}}"
+                           large-max-length="240"></sp-more-less-toggle>
+   </div>
  </div>
```

And in `ui/accessRequest/reviewAccess.xhtml`, for requested / permitted / removed items:

```diff
  <b>{{ requestedItem.item.getDisplayableName() || requestedItem.item.getName() }}</b>
+ <p class="text-muted" ng-if="requestedItem.item.getDescription()">
+   <sp-more-less-toggle text="{{ requestedItem.item.getDescription() }}"
+                         sr-label="{{ requestedItem.item.getDisplayableName() }}"></sp-more-less-toggle>
+ </p>
```

Verified: `reviewAccess.xhtml` contains **no** `getDescription` binding at all today, and the `getDescription()` in `AccessRequestReviewCtrl.js` belongs to the violation-review flow, not this template. The binding that works here is `requestedItem.item.getDescription()` — `common/model/AccessRequestItem.js` defines both the `description` property and a `getDescription()` method. The template's controller scope is `reviewCtrl` (the ui-router state `AccessRequestReviewCtrl`); the file itself only declares `flowCtrl` and `identitiesCtrl` via `ng-controller`.

**Cost:** edit 2–4 Facelets files, repackage the WAR, redeploy. No Java, no API change, no database change.
**Risk:** every upgrade replaces these files — keep the patch as a small, re-appliable diff or script.

### Tier 2 — Java (only if a payload lacks the field)

Needed if you want the description in the **catalog data table** columns or in other lists:

- `sailpoint.service.useraccess.UserAccessSearchColumns` — add `COLUMN_DESCRIPTION` and the `description` path.
- `sailpoint.rest.ui.requestaccess.BaseAccessItemListResource` / `AccessItemListResource` — ensure the DTO populates `description`.
- Rebuild `identityiq.jar` and the WAR.

**9.0 constraints for this tier:** the product moved from Java EE to **Jakarta EE** — `javax.*` → `jakarta.*`. Only relocated APIs are affected (`javax.sql`, `javax.crypto`, `javax.xml` stay). Customer BeanShell in rules, workflows and forms, custom plugins, connectors, deployment descriptors and `.xhtml` using Java EE 8 namespaces all break until updated. Supported servers: **Tomcat 10.1 / 11, JBoss EAP 8, WebSphere Liberty 25 / 26**. The **Upgrade Pre-Check** utility on the IIQ Download Center scans deployment artifacts for references that must change and can apply them.

### Tier 3 — replace the page rather than patch it

- **In-product custom page:** serve your own Facelets from `/plugin/*` (Plugin Servlet) or `/external/*`, reusing `/include/*` fragments, with your own Angular module and CSS. Same session, same workflow, upgrade-safe. SailPoint's taglib exposes 31 components; the Angular side is yours.
- **Standalone front-end:** your own app authenticating with `POST /oauth2/token` and calling `/ui/rest/requestAccess/accessItems`, `/ui/rest/requestAccess/currentAccessItems`, `/ui/rest/identityrequest/IdentityRequestResource` and `/rest/*`. This touches no product source at all, and 9.0's own ExtJS → Angular 18 migration shows SailPoint accepts a modern front end here.

### Tier 4 — templates inside the bundle (avoid if possible)

The 218 Angular templates are **inlined as strings** in `ui/js/bundles/SailPointBundle.js` (keys like `common/dataview/card/template/card-data-directive.html!github:systemjs/plugin-text@0.0.3.js`). The JSPM sources are **not** shipped — only the compiled bundle. Changing a template therefore means editing the bundle in the WAR, which is minified and will be regenerated on upgrade. Tier 1 avoids this: the Facelets are plain files that you can diff and re-apply.

## 5. Data prerequisite — descriptions must exist and stay true

A UI fix renders empty strings if the metadata is missing. 9.0 ships two features for this, both new in 9.0:

- **GenAI Descriptions for Entitlements** — select up to 100 entitlements on the Entitlement Catalog, generate descriptions with GenAI, and track state via the magic-wand icon on the Description column (grey requested, purple suggested, red failed, yellow pending approval, green approved, amber rejected). Approval usually sits with the Entitlement Owner; configurable. Requires the *AI Entitlement Description Administrator* capability.
- **Metadata Campaigns** — scheduled recurring reviews of role and entitlement metadata; reviewers validate in *My Metadata Reviews* and sign off. Validated changes flow to the Role Editor, Entitlement Catalog, Access Reviews, Access Request Approvals and the Identity Warehouse, with audit reporting.

Plan the data work first or in parallel with Tier 1 — otherwise the new line renders blank.

## 6. Constraints and gotchas

1. **Descriptions may contain HTML.** The classic widget uses `ng-bind-html`; `sp-more-less-toggle` escapes by default (`encode-html` opt-in). Decide deliberately — plain text is safer.
2. **Length.** `sp-more-less-toggle` truncates at 200 chars (small) / 400 (large) and appends "...". Set `large-max-length` for longer descriptions, or use the existing `RoleEntitlementDescriptionDirective` collapse pattern.
3. **Accessibility.** Pass `sr-label` so the read-more/read-less control announces the item name.
4. **i18n.** Any new label goes into `iiqMessages.properties` and the locale files you support.
5. **Audit.** The request, justification, approvals and provisioning must stay inside IdentityIQ's business process — do not bypass it. Tier 3 (standalone) is fine as long as it submits through the normal request objects.
6. **Classic vs modern.** The classic pages (`accessRequest/accessRequest.xhtml`, `manage/accessRequest/accessRequestDetails.xhtml`) are a separate stack; the request flow you are changing is the AngularJS one.
7. **Upgrade cost.** Tier 1 and Tier 2 are re-applied on every upgrade; Tier 3 (plugin / external page) is not.
8. **Column configs live in the database** for an existing instance — Tier 0 needs a config re-apply, not just a new WAR.

## 7. What I still need from you

1. **Do you control the deployment?** If you can repackage and redeploy the WAR, Tier 1 is a small change. If the instance is vendor-managed or hosted, Tier 3 (plugin or external page) is the only route that does not modify vendor files.
2. **Do you have a Java build for your instance**, or only the shipped WAR? This decides whether Tier 2 (catalog table columns) is available at all.
3. **Which lists must change?** The catalog card (`addAccess`), the review step (`reviewAccess`), the current-access list (`removeAccess`), the approval view (`uiIdentityRequestItemsColumns`), the request detail card, the violation review — they are separate templates and separate column configs.
4. **Who owns description quality?** Entitlement owners via Metadata Campaigns, or a central team via GenAI approvals.
5. **Is the target the in-product page, or a separate app?** That is Tier 1/2 versus Tier 3.

## 8. Related artifacts

- `analysis/identityiq-9.0-file-analysis.md` — full inventory of the 9.0 drop (WAR, help, install guide, release notes, DB scripts, connectors).
- `prototype/access-request/index.html` — design reference for the target page (mock data; shows the new rendering against the original one).
- `prototype/access-request/IMPLEMENTATION.md` — the earlier framing of the same problem; the source-chain detail above supersedes its Path A/B/C summary.

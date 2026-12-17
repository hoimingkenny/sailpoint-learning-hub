# Plugin-only plan — a new IdentityIQ 9.0 Access Request page

Decision taken: **we cannot modify the shipped WAR**. Everything below ships as a plugin `.zip`.

Companion documents: `analysis/iiq-ui-replacement-technical-options.md` (**consolidated technical options**, incl. the decompilation answer and the five routes A–E), `analysis/access-request-source-change-plan.md` (the full source chain, Tier 0–4) and `analysis/identityiq-9.0-file-analysis.md` (the 9.0 drop). All facts below were verified against the shipped 9.0 WAR and the 9.0 product help.

---

## 1. The three ways a plugin adds UI in 9.0

| Mechanism | What it is | Fit for this problem |
| --- | --- | --- |
| **fullPage** | a `page.xhtml` in the build — a whole page application on top of IdentityIQ | **the replacement Access Request page** |
| **Snippet** | JS + CSS injected into normal IdentityIQ pages, matched by a `regexPattern` run against the current URL | enrich the built-in page in place; add the nav entry |
| **Widget** | a block on the Home page; the directive must be named `sp<WidgetName>Widget` | a shortcut tile to the new page |

Each is independent — a single plugin can carry all three.

## 2. Packaging and deployment (from the 9.0 help)

- A plugin is a **`.zip`**. It is stored in the IdentityIQ database (`spt_file_bucket` / `spt_persisted_file`), extracted and cached after installation or an application-server restart.
- Plugin resources are served at **`/identityiq/plugin/<pluginName>/<path in the build structure>`**.
- **`manifest.xml`** defines the Plugin XML object: `name`, `displayName`, `rightRequired`, `version` (numeric, dot-separated — `1.004.alpha` parses as `1.4.0`), `minSystemVersion`, `maxSystemVersion`, settings, **snippets**, **widgets**, REST resources, XML artifacts.
- Classes must be **declared in the manifest** to be visible to the rest of IdentityIQ; an undeclared class fails to instantiate when the plugin is opened.
- Build: **Ant `build.xml` + `build.properties`**. The documented example targets `jdk.home.21` and `iiq.home=/usr/local/apache-tomcat-11.0.x/webapps/identityiq/`; output lands in `build/<pluginName>/dist/<plugin>.zip`. Parameterise the `javac` target to match the server's Java version.
- Install: gear → **Plugins** → Installed Plugins → **New** → upload the zip. On install: `db/install` scripts run, `import/install` XML is imported into the database, compiled classes load into a dedicated plugin classloader, and the manifest is imported as the Plugin object.
- Uninstall: `db/uninstall` scripts run and the Plugin object is removed.
- Plugin REST resources extend **`sailpoint.rest.BasePluginResource`**: `getConnection`, `getPluginName`, `getSettingBool/Int/String`, `prepareStatement(Connection, String, Object...)`, and `authorize` (by default only SystemAdministrator may see the endpoint).

**No Java is required for this work** — Java is only needed if we add our own REST endpoints.

## 3. Route P1 — fullPage plugin page (the real replacement)

### 3.1 What the page has to reproduce

The built-in flow is not one screen; it is a three-step SPA plus a lot of per-item behaviour. From the built-in `addAccess.xhtml` / `reviewAccess.xhtml` and the 9.0 help:

| Step | Behaviour to reproduce |
| --- | --- |
| 1 — Select users | search identities, filters, card selection, "User Details" overlay, self-service card first when enabled, max 100 |
| 2 — Manage access | tabs Add/Remove access; catalog with keyword search, `Find User's Access`, `Filter Population`, filters by role source / entitlement attribute / owner / classification; per-item select; **permitted/optional roles** expando; classification icons; AI recommendation badge; elevated-access badge; **Details** overlay |
| 3 — Review and submit | bulk change of dates/comments; per-item justification, attachments, comments, start/end **date and time** with timezone; request priority; additional questions; permitted-role warnings; submit → request ID banner |
| Request level | work item list, approvals, `Track My Access Requests` grid, violation reviews |

Server-side the engine does the rest — workflow, approvals, provisioning, audit — so **the plugin replaces the client only**.

### 3.2 Endpoints the page calls (verified in the 9.0 bundle)

```
GET  /ui/rest/requestAccess/accessItems          catalog search
GET  /ui/rest/requestAccess/currentAccessItems   current access (Remove tab)
POST /ui/rest/requestAccess/accessItems/{id}/additionalQuestions
POST /ui/rest/requestAccess/accessItems/{id}/checkUniqueAssignment
     /ui/rest/requestAccess                      review / submit  (AccessRequestReviewService base)
     /ui/rest/workItems/...                      work items
     /ui/rest/violationReviews                   violation reviews
     /rest/identityrequest/...                   core identity request API
     /oauth2/token                               service-to-service token
```

The payload already carries the field we need: `common/model/AccessRequestItem.js` maps `this.description = d.description` and defines `getDescription()`, along with `owner`, `application`, `classifications`, `riskScoreWeight`, `populationStatistics`, `permitted`, `recommendation`, `iiqElevatedAccess`. **The description needs no server change at all.**

### 3.3 Front-end stack

- Our own AngularJS module, shipped in the plugin, depending on the SailPoint library modules: `sailpoint.dataview.card`, `sailpoint.dataview.column`, `sailpoint.directive`, `sailpoint.modal`, `sailpoint.form`, `sailpoint.search`, `sailpoint.filter`, `sailpoint.i18n`, `sailpoint.requestitem`, `sailpoint.widget`, `sailpoint.util`, `sailpoint.http`.
- The plugin **must include its own copy of `SailPointBundleLibrary.js`**, taken from the target IdentityIQ 9.0 install, and `page.xhtml` must reference it in a `<script>` element so IdentityIQ can resolve the SailPoint Angular directives. The library version must match the IdentityIQ version it is deployed against.
- The built-in request app's module is `sailpoint.accessrequest` and its controllers live in the full `SailPointBundle.js` (not the library). Our page therefore implements **its own controllers** and does not depend on the built-in access-request module.
- Because the shipped column configs (`uiAccessItemsColumns*`) live in the WAR's `WEB-INF/config/init-lcm.xml` and are loaded into the config store, a plugin cannot change them. Our page defines **its own column set** in our own JS instead.

### 3.4 Plugin layout

```
build/AccessRequestUI/
  manifest.xml
  build.xml
  build.properties
  page.xhtml                     <- the fullPage entry point
  js/SailPointBundleLibrary.js   <- copy from the target IIQ 9.0 install
  js/access-request-module.js    <- our Angular module + routing
  js/access-request-items-ctrl.js
  js/access-request-review-ctrl.js
  js/access-request-item-card.js <- the card with description, owner, app, risk
  js/access-request-details-dialog.js
  css/access-request.css
  import/install/access-request-quicklink.xml   <- optional quicklink / settings objects
  db/install/  db/uninstall/                     <- only if we add tables
```

### 3.5 manifest.xml sketch

```xml
<Plugin name="AccessRequestUI"
        displayName="Descriptive Access Request"
        version="1.0.0"
        minSystemVersion="9.0.0"
        maxSystemVersion="9.9.99">
  <Snippet regexPattern=".*/accessRequest.*"
           rightRequired="AccessRequest"
           scripts="js/access-request-nav.js"
           styleSheets="css/access-request.css"/>
  <RESTResources>
    <!-- only if we need our own endpoints; extend sailpoint.rest.BasePluginResource -->
  </RESTResources>
</Plugin>
```

### 3.6 The item card — the actual fix

Our own card, in our own template, using SailPoint's card and column components:

```html
<div class="panel" ng-repeat="item in itemsCtrl.items">
  <div class="panel-heading bg-light lter">
    <div class="v-middle header-cell">
      <sp-select-button sp-selected="{{itemsCtrl.isItemSelected(item)}}"
                        sp-on-select="itemsCtrl.selectItem(item, null)"
                        sp-on-deselect="itemsCtrl.deselectItem(item)"
                        sp-label="{{item.getDisplayableName()}}" sp-role="checkbox"/>
    </div>
    <div class="v-middle h5 header-cell-text">
      <strong>{{item.getDisplayableName() || item.getName()}}</strong>
      <span ng-if="item.isIiqElevatedAccess()"> ... elevated-access icon ... </span>
    </div>
    <div ng-if="item.hasClassifications()" class="v-middle header-cell-button">
      <sp-access-item-classification-icon sp-item="item"/>
    </div>
    <div class="v-middle header-cell-button">
      <button class="btn btn-white btn-sm" ng-click="itemsCtrl.showItemDetails(item)">Details</button>
    </div>
  </div>

  <!-- the addition: the item now explains itself -->
  <div class="panel-body">
    <p class="text-muted" ng-if="item.getDescription()">
      <sp-more-less-toggle text="{{item.getDescription()}}"
                            sr-label="{{item.getDisplayableName() || item.getName()}}"
                            large-max-length="240"></sp-more-less-toggle>
    </p>
    <ul class="list-inline access-item-facts">
      <li><span class="fact-label">Application</span> {{item.application}}</li>
      <li><span class="fact-label">Owner</span> {{item.owner}}</li>
      <li ng-if="item.riskScoreWeight"><span class="fact-label">Risk</span> {{item.riskScoreWeight}}</li>
      <li ng-if="item.populationStatistics"><span class="fact-label">Adoption</span> {{item.populationStatistics}}</li>
    </ul>
  </div>
</div>
```

`sp-more-less-toggle` is available to a plugin page through `sailpoint.directive` (the built-in `DirectiveModule`); it truncates at 200 chars small / 400 large, supports `srLabel` for screen readers and an `encode-html` option for HTML descriptions.

### 3.7 How users reach the page

- **Quick Link** object imported from `import/install`, pointing at the plugin page URL — the least invasive.
- **Widget** on the Home page: directive named `spAccessRequestWidget`.
- **Snippet** that injects an entry into the navigation menu bar.
- Progressive replacement: a snippet that rewrites the built-in "Manage Access" link to our page URL, so existing bookmarks and menu habits land on the new page while the built-in page stays as fallback.

## 4. Route P2 — snippet that enriches the built-in page (smallest change)

A snippet whose `regexPattern` matches the access request URL, with a JS file that:

1. observes the catalog container with a `MutationObserver` (the page is AngularJS, so items render asynchronously — a one-shot injection on load would miss them),
2. for each new card, reads the model with `angular.element(cardEl).scope()` and pulls `scope.item.getDescription()`,
3. injects the description (and optionally owner / application / risk) next to the item title.

**Pros:** hours rather than days; fixes the complaint in place; no flow reimplementation; ships as the same plugin zip.
**Cons:** couples to SailPoint's markup, so it breaks on upgrade; cannot add genuinely new affordances (prerequisites, peer stats, filters) without ever more DOM surgery; accessibility and i18n are hand-rolled; no permission model beyond the snippet's `rightRequired`; brittle against the Angular re-render.

## 5. Route P3 — staged hybrid (recommended)

1. Ship **P2** first: the complaint is answered within days.
2. Build **P1** in parallel as the long-term replacement.
3. When P1 is ready, switch the nav entry (or the link-rewriting snippet) to the new page, and keep P2 as the fallback for the built-in page.

## 6. Data prerequisite (unchanged, still required)

The UI renders descriptions that must exist. 9.0 ships two features for this, both new in 9.0:

- **GenAI Descriptions for Entitlements** — up to 100 entitlements per request on the Entitlement Catalog; status shown by the magic-wand icon (grey requested, purple suggested, red failed, yellow pending approval, green approved, amber rejected); approval normally by the Entitlement Owner; needs the *AI Entitlement Description Administrator* capability.
- **Metadata Campaigns** — scheduled recurring reviews of role and entitlement metadata; reviewers validate in *My Metadata Reviews* and sign off; validated changes flow to the Role Editor, Entitlement Catalog, Access Reviews, Access Request Approvals and the Identity Warehouse, with audit reporting.

## 7. Constraints and gotchas

1. **Jakarta EE.** Plugin Java in 9.0 must use the `jakarta.*` namespace for relocated APIs (`javax.sql`, `javax.crypto`, `javax.xml` are unchanged). The build example targets Java 21 and Tomcat 11; Tomcat 10.1/11, JBoss EAP 8 and WebSphere Liberty 25/26 are the supported servers.
2. **Plugin isolation.** Classes load into a dedicated plugin classloader; classes not declared in the manifest fail to instantiate when the plugin is opened.
3. **Library version match.** `SailPointBundleLibrary.js` shipped in the plugin must match the IdentityIQ version it deploys against — re-copy it on every 9.x upgrade.
4. **Snippet rights.** A snippet is gated by `rightRequired` (an SPRight), so the injection only appears for users who hold it.
5. **Audit.** Submit through the standard identity request objects so the request, justification, approvals and provisioning stay in the IdentityIQ audit trail.
6. **Deep links.** `Track My Access Requests`, work items, approvals and violation reviews stay on the built-in pages — that is fine; our page is the *request* surface.
7. **Version pinning.** Set `minSystemVersion` / `maxSystemVersion` in the manifest so an unexpected IdentityIQ upgrade fails loudly instead of silently breaking the REST contract.
8. **i18n.** Any new label needs entries in the message bundle for every locale you support.

## 8. Effort shape

| Route | Work | Notes |
| --- | --- | --- |
| P2 snippet | ~1 day | DOM-level; fix in place; upgrade-fragile |
| P1 fullPage, catalog only | ~1–2 weeks | Our own module, controllers, card, filters, details overlay |
| P1 fullPage, complete flow | ~3–5 weeks | Adds review step, dates/timezone, attachments, comments, additional questions, permitted roles, priority, submit |
| Data side (GenAI + campaigns) | ~1 week + per-cycle review | Runs in parallel; nothing renders without it |

## 9. Open questions

1. Does the target instance allow a SystemAdministrator to upload a plugin zip (gear → Plugins → New)?
2. Do we want any Java at all? A pure front-end plugin is possible; Java only if we add our own REST endpoints.
3. Which step is the priority — the catalog (where the complaint happens) or the whole flow?
4. Do we want our page to become the default for everyone, or opt-in per identity/right?
5. Who owns description quality — entitlement owners via Metadata Campaigns, or a central team via GenAI approvals?

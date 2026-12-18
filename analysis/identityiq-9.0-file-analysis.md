# IdentityIQ 9.0 File Analysis

## 簡介（5 分鐘版）

**這份文件講什麼**：IdentityIQ 9.0 產品檔案盤點——WAR、產品說明、資料庫腳本、整合套件。
**結論**：產品組成與規模的事實基準，後續分析都建立在這份盤點上。
**你需要知道**：與架構決策無關，純參考資料。
**狀態**：仍有效。

> ⚠️ **狀態：仍有效（2026-12-18）**
> 產品檔案盤點（WAR / help / database / integration），屬參考資料，與架構決策無關。

Source: `~/Downloads/identityiq-9` — 761 MB, 91 entries, the full SailPoint IdentityIQ 9.0 product drop.
Archive build dates: 14–21 Oct 2026 (WAR), help 14 Oct 2026, release notes 21 Oct 2026.

Analyzed 14 Dec 2026 against `sailpoint-learning-hub` (Fumadocs 16.19.4 / Next 16.4.6 / React 19 / Tailwind 4).

---

## 1. Archive inventory

| Path | Size | Contents |
| --- | --- | --- |
| `identityiq.war` | 767 MB | 8,046 entries — the IdentityIQ 9.0 application |
| `doc/product-help-html.zip` | 22 MB | 696 entries / **399 HTML pages** / 110 images — official 9.0 product help (MkDocs Material 9.7.6) |
| `doc/install-guide-html.zip` | 869 KB | Install guide (MkDocs build) |
| `doc/release-notes-html.zip` | 762 KB | 9.0 release notes (MkDocs build) |
| `doc/ThirdPartyLicenses.txt` | 390 KB | Dependency licenses |
| `database/` | — | DDL + upgrade scripts, 4 engines × 5 schema families |
| `integration/` | — | 9 connector / integration packages |

## 2. Inside the WAR — product anatomy

| Extension / area | Count | Notes |
| --- | --- | --- |
| `.js` | 1,663 | `scripts/` — UI bundles, CodeMirror, JSPM packages |
| `.gif` | 1,583 | Legacy icon set |
| `.html` | 1,466 | Includes the bundled copy of the 9.0 help |
| `.xhtml` | 733 | **JSF screen templates** — the real product UI |
| `.png` | 500 | `images/` (355 top-level) |
| `.xml` | 281 | Hibernate mappings, Spring config, SailPoint taglib |
| `.jar` | 250 | Dependencies |
| `.css` / `.scss` | 210 / 149 | `css/sailpoint/` design system + `css/brand/` theming |
| `.jrxml` | 99 | Report templates |
| `.ts` | 67 | TypeScript sources |

Screen areas inside the WAR (top-level page folders): `define/` 187, `analyze/` 143, `systemSetup/` 84, `monitor/` 83, `workitem/` 64, `manage/` 55, `identity/` 45, `certification/` 5, `lcm/` 5, `pam/` 3, `policyViolation/` 2, `identityRequest/` 2, `include/` 47.

Notable runtime artifacts: `WEB-INF/classes/identityiq-9.0.bom` (dependency manifest), `iiq.properties`, `log4j2.properties`, `packtag.properties`, `META-INF/sailpoint.taglib.xml`.

## 3. The 9.0 product help — 399 pages across 31 sections

| Section | Pages | Section | Pages |
| --- | --- | --- | --- |
| system_configuration | 40 | policies | 11 |
| tasks | 38 | navigation_menu_bar | 10 |
| roles_groups_and_populations | 28 | business_processes | 9 |
| reports | 25 | system_administration | 8 |
| ms_teams | 23 | iiq_console | 7 |
| application_configuration | 23 | metadata_campaigns | 7 |
| certifications_and_access_reviews | 21 | forms / provisioning / work_items / application_management / identity_management | 6 each |
| lifecycle_manager | 17 | classifications / risk_score_management / saf_integration | 4 each |
| password_management | 16 | access_history | 3 |
| plugins | 15 | getting_started_iiq | 2 |
| privileged_account_management | 14 | | |
| advanced_analytics | 13 | | |
| rapid_setup / ai_driven_identity_security | 12 each | | |

Second level: `tasks/task_types` (30) is the densest cluster, then `application_configuration/configure` (18) and `system_configuration/identityiq_global_settings` (17).

Content is clean semantic HTML inside `md-content__inner`: `<h1>`, `<p>`, `<ul>`, `<table>`, `<img>`, internal cross-links — directly convertible to MDX. 110 images are available to reuse.

## 4. What is new in 9.0 (release notes)

- **Time-Based Access Request** — access start/end times + timezones; optional required end date and max access time on entitlement/role level.
- **Metadata Campaigns** — scheduled recurring reviews of role/entitlement metadata; reviewers validate via *My Metadata Reviews*; validated changes flow to Role Editor, Entitlement Catalog, Access Reviews, Access Request Approvals, Identity Warehouse, with audit reporting.
- **Application Definition Modernization** — all supported connector Add/Edit/View pages migrated **ExtJS → Angular 18**.
- **Jakarta EE** — `javax.*` → `jakarta.*`; customer BeanShell, plugins, connectors, deployment descriptors, `.xhtml` must be updated. Upgrade Pre-Check utility scans deployment artifacts. Now supports Tomcat 10.1 / 11, JBoss EAP 8, WebSphere Liberty 25 & 26.
- **Twilio Verify API** — alternative to the traditional SMS gateway.
- **Agentic Fabric integration** — govern AI agents and non-human identities using IdentityIQ human identity context.
- UI/UX: certification search "Contains" logic, Semi-Annual execution frequency, unified Access Reviews pagination, "Jump to page", configurable items-per-page via UI Config XML.
- Also: connector/integration enhancements, dropped connector support, supported platforms, resolved issues.

## 5. Database scripts

Engine matrix: MySQL, Oracle, PostgreSQL, SQL Server × schema families:
core (`create_identityiq_tables-9.0.*`, `upgrade_*`, `post_upgrade_*`, `drop_identityiq_tables-9.0.*`), `accessHistory/`, `plugins/`, `arcsightDataExport/`, `cefDataExport/`, `dataExport/` (plus `drop_views.sql`), `JdbcExecutor/` integration tables.

## 6. Integration / connector packages

OracleEBS (zip) · SAP UME (`.sda`) · SAP Direct (`.TAR`) · SAP ABAP addon (zip + ReadMe) · OracleHRMS (zip) · EPIC (Axis2 `.xml`) · ITIM (`.war`) · OIM (`.jar` + `oim-client.zip`) · openConnector (`.zip`).

---

## 7. Gap analysis against `sailpoint-learning-hub`

Current state: the `identityiq` section is **12 empty placeholder pages** — frontmatter title only, no body, and per-folder `meta.json` deleted in the working tree. The `identity-security-cloud` section is populated.

Two different axes are in play:

- The hub's `identityiq` page names follow **SailPoint University course names** (introduction, essentials, rules-scripts-api, custom-reports, advanced-provisioning-workflows, advanced-plugins).
- The 9.0 product help is organised by **product feature area**.

Mapping from hub page → 9.0 help sections:

| Hub page | 9.0 help sections |
| --- | --- |
| introduction | getting_started_iiq, iiq_console, identity_management, navigation_menu_bar |
| essentials | system_administration, system_configuration, rapid_setup, tasks |
| reporting | reports, advanced_analytics, reports/developing_custom_reports |
| roles | roles_groups_and_populations, roles_groups_and_populations/roles |
| certification | certifications_and_access_reviews, access_reviews, manage_certs |
| policies | policies, metadata_campaigns |
| explore-access-history-data | access_history, advanced_analytics |
| rules-scripts-api | plugins/develop_plugins, business_processes, forms |
| custom-reports | reports/developing_custom_reports, reports/iiq_std_reports |
| advanced-provisioning-workflows | provisioning, lifecycle_manager, manage_user_access |
| advanced-plugins | plugins, plugins/develop_plugins |

The sibling repo `~/Project/sailpoint-uni-identityiq-engineer` already holds study notes for the same course names as a static offline HTML book generated by `tools/build_reader.py` — it is the current "UI" for that material and is worth keeping in sync with, or migrating into, whatever is built here.

## 8. Conversion feasibility

- Help HTML → MDX: mechanical (semantic tags only, no complex layout), 399 pages.
- Images: 110 in the help tree, copyable to `public/images/iiq/`.
- Release notes and install guide: separate MkDocs builds, same conversion path.
- The learning hub already exposes `/api/search`, `/llms.txt`, `/llms.mdx`, `/llms-full.txt`, and OG image routes, so a new section UI can plug into the existing Fumadocs pipeline (custom layout, tabs, cards) rather than replacing the framework.

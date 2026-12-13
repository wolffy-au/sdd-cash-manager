# Feature Specification: UI Makeover

**Feature Branch**: `feature/006-ui-makeover`  
**Created**: 2026-03-23  
**Updated**: 2026-12-12  
**Status**: Partially Implemented  
**Input**: User description: "create a ui similar to gnucash ui look but with a much more intuitive feel using the best pattern suited for the project"

## What Was Built

The implementation delivers a GnuCash-inspired ledger workspace with a modern dark/light theme, MVVM-style state management via Zustand, and a context-sensitive toolbar — all without page reloads.

### App Shell (`App.tsx`)

- The reconciliation workspace is a **closeable tab**, consistent with the fully-tabbed interface: clicking the toolbar "Reconcile" button opens (or focuses) a "Reconcile" tab next to Accounts and any open Register tabs; its `✕` in the tab strip closes it. There is no separate side panel — `App.tsx` renders only `LedgerFeature`, which owns all tabs.

### Theme System (`layout.css`)

A full CSS custom-property token set covers both dark (default) and light (`prefers-color-scheme: light`) themes:

| Token group | Purpose |
|---|---|
| `--app-*` | Shell background gradient, text, muted text, panel bg/border |
| `--ledger-panel-*` | Account tree and register panel surfaces |
| `--tbl-*` | Table header, row hover/selected, totals footer, text hierarchy |
| `--balance-positive / --balance-negative` | Cyan (dark) / forest green (light) vs red |
| `--ctrl-*`, `--accent` | Inputs, buttons, focus ring |
| `--recon-*` | Reconciliation input and row surfaces |

### Account Tree (`AccountTree.tsx`)

Replaced the recursive div renderer with a **flat-row table** approach:

- Columns: **Account Name**, **Type**, **Account Code**, **Total**
- Hierarchical indent is an inline `width` spacer; expand/collapse is a `▸`/`▾` `<button>` (accessible, stops event propagation).
- Placeholder/group rows render in a distinct muted style; leaf rows show an SVG account icon.
- **Double-click** on a leaf row opens it as a register tab.
- Grand Total footer row spans the name/type/code columns.
- `AccountNode` type extended with `type: string`, `code?: string`, `placeholder?: boolean`.

### Register (`Register.tsx`)

Replaced the `<ul>` + prev/next pagination with a **full table**:

- Columns: **Date**, **Num**, **Description**, **Transfer**, **R** (reconciliation status), **Amount**, **Balance**.
- Reconciliation status displays as `R` (reconciled), `c` (cleared), or blank (uncleared).
- Amounts and balances are formatted with `en-AU` locale (2 dp, absolute value, sign prefix).
- `LedgerRow` type extended with `num?: string`, `transfer?: string`, `reconciled?: 'n' | 'c' | 'y'`, `balance: number`.

### Ledger Feature (`features/ledger.tsx`)

Major rewrite introducing two sub-systems:

1. **Tab bar**: a fully-tabbed workspace, GnuCash-style — one view per tab, no split panes. An Accounts tab (permanent, tree only) plus closeable per-account Register tabs and a closeable Reconcile tab. Opening a register tab from the tree (double-click or toolbar button), or a Reconcile tab from the toolbar button, adds a tab; closing it returns focus to Accounts. On first load, once accounts resolve, the first account's register is auto-opened as a tab too — so it's one click away rather than requiring the user to discover double-click — while the Accounts tab stays active/focused. Deleting an account closes its register tab if one is open.
2. **Toolbar awareness**: `LedgerToolbar` receives `tabType` and `canActOnSelected`; buttons are disabled/enabled accordingly. The toolbar itself is hidden while a Reconcile tab is active, since `ReconciliationFeature` carries its own controls.

An earlier version of this feature used a draggable split pane (tree + register side by side on the Accounts tab, via a `useSplitPane` hook) and a side panel for reconciliation. Both were replaced with the tab model above so every view is reachable the same way, through the tab strip.

Sample data uses a realistic multi-level hierarchy: Assets (Bank × 3, Investments × 2), Equity, Expenses (Groceries, Utilities, Dining, Auto × 2), Income, and Liabilities.

### LedgerToolbar (`components/ledger/LedgerToolbar.tsx`) — new file

Context-sensitive icon toolbar with two variants:

| Tab context | Buttons |
|---|---|
| Accounts | New · Edit · Delete \| Open Register \| Reconcile \| Filter |
| Register | Enter · Blank \| Delete \| Schedule |

Each button uses an inline SVG icon (no icon-font dependency) and a text label below. Disabled state is propagated from `canActOnSelected`. The Reconcile button carries an `--active` modifier class when the reconciliation panel is open.

### TabBar (`components/common/TabBar.tsx`) — new file

Generic tab strip with ARIA `role="tablist"` / `role="tab"` / `aria-selected`. Closeable tabs render a `✕` button that fires `onClose` without triggering `onSelect`.

---

## Remaining Work (from reference screenshots)

Items 1–3 below (from the GnuCash reference screenshots in `specs/006-ui-makeover/screenshots/`) now
have a working implementation (Phases 7–11 in `tasks.md`), each with a few documented gaps where the
backend doesn't yet expose the data needed for full parity. Item 4 (the Account Hierarchy Setup Wizard)
remains a stretch goal deferred to a separate feature.

### 1. New / Edit Account Dialog (`account-new-*`, `account-edit-*`) — implemented, with gaps

`frontend/src/components/ledger/AccountDialog.tsx` delivers the 3-tab modal (General / More Properties /
Opening Balance), wired to `POST /accounts/` and `PUT /accounts/{id}` via `useCreateAccount` /
`useUpdateAccount`, with the parent-account tree picker, account type dropdowns, colour swatch, and
placeholder/hidden checkboxes. Not implemented, because the backend has no supporting field or endpoint
for them:
- Smallest fraction (commodity value) dropdown
- Auto interest transfer / Tax related checkboxes
- "Include sub accounts" checkbox (More Properties tab)
- Opening Balance tab's transfer-account radio group (equity vs. select account) — there is no
  opening-balance-transaction endpoint to post it to, so the UI only collects balance + date
- Dialog title showing the full account path — it shows just the account name

### 2. Filter Accounts Dialog (`accounts-filter-*`) — implemented, with one gap

`frontend/src/components/ledger/FilterDialog.tsx` delivers the 2-tab modal (Account Type checkboxes +
Select All/Clear All/Default, and the Other tab's show-hidden/zero-total/unused toggles), applied
client-side via `frontend/src/lib/filterTree.ts` and persisted to `localStorage['account-filter']` via
`useFilterState`. The account type list covers the five `AccountingCategory` values the backend models
(Asset, Liability, Equity, Income, Expense) rather than GnuCash's finer `BankingProductType` breakdown.
"Show unused accounts" is a pass-through (never excludes anything) because the backend doesn't expose a
per-account transaction count to determine "unused" from.

### 3. Richer Account Tree Columns (`acount-register-2`) — implemented

`frontend/src/components/ledger/AccountTree.tsx` adds all six columns: Description (`account.notes`),
Last Reconcile Date (renders `—` — no reconciliation-history-per-account endpoint yet), Future Minimum
(always `—`, pending the Scheduled Transactions feature), C (`ColourSwatch`, `localStorage`-backed),
H (checkbox, `PUT /accounts/{id}` via `useUpdateAccount`), and P (read-only). The Reports-menu tabs
(Income & Expense, Balance Sheet, Dashboard) remain a future reporting phase, as noted below.

---

### 4. Account Hierarchy Setup Wizard (`account-hierarchy-*`) ⚠️ Stretch Goal

> **Deferred** — this wizard is a stretch goal and is likely to be implemented as a separate feature once the account CRUD dialog (item 1 above) is stable. It is documented here for reference only and should not block delivery of items 1–3.

A 5-step wizard triggered by "New Account Hierarchy…" for seeding a new book. Steps shown in a left-side progress nav:

1. **New Account Hierarchy Setup** — intro text explaining the wizard
2. **New Book Options** — tabbed settings (Accounts, Budgeting, Business, Counters, Tax); Accounts tab has "Day Threshold for Read-Only Transactions", "Use Trading Accounts", "Use Split Action Field for Number"
3. **Choose Currency** — single dropdown (defaults to AUD Australian Dollar)
4. **Choose accounts to create** — left panel: category list (A Simple Checkbook, Business Accounts, Car Loan, CD and Money Market, Childcare Expenses, Common Accounts, Education Loan, Fixed Assets, …) with checkboxes and language/region pickers; right panel: live preview tree of accounts the selected category will create; category description area; Select All / Clear All buttons; link to GnuCash Account Template Wiki
5. **Setup selected accounts** — flat tree with columns Account Name, Type, Placeholder (checkbox), Opening Balance (editable); placeholder-flagged rows are highlighted
6. **Finish Account Setup** — summary with Apply / Back / Cancel

---

## Clarifications

### Session 2026-05-10

- Q: Should the New/Edit Account dialog save to a backend REST API or local Zustand state only? → A: Backend API (POST /accounts, PATCH /accounts/{id}); UI must refresh automatically via a reactive hook when the server confirms the change.
- Q: Should the Account Hierarchy Setup wizard (FR-009) be built in this cycle or deferred? → A: Deferred — implement FR-008 (dialog) first; wizard is a separate follow-up feature once the CRUD API is stable.
- Q: Does the Filter Accounts dialog filter client-side or re-fetch from the backend? → A: Client-side only — filter applied in React to the already-fetched tree; state persisted to `localStorage`.
- Q: How should the Future Minimum column in FR-011 be calculated? → A: Computed from upcoming scheduled transactions (backend endpoint), but scheduled transactions are deferred — column renders a dash/placeholder until that feature ships.
- Q: Which data-fetching layer should drive the auto-refresh after account saves? → A: React Query (TanStack Query) — `useQuery` for `GET /accounts`, `useMutation` + `invalidateQueries` for `POST`/`PATCH`/`DELETE`.

---

## User Scenarios & Testing

### User Story 1 - Modern Ledger Workspace (Priority: P1)

A finance operator opens the application and immediately sees a GnuCash-inspired account tree and register that feel familiar but emphasize clarity, spacing, and responsive layout.

**Why this priority**: The ledger workspace is the primary entry point; delivering a polished layout first ensures every subsequent workflow feels consistent and intuitive.

**Independent Test**: Load the workspace and verify the tree table, the tab bar, and the Accounts tab (tree only, full width — no split pane) all render; confirm expand/collapse, account selection, and double-click-to-register-tab all work without page reload.

**Acceptance Scenarios**:

1. **Given** the user has multiple accounts, **When** they click a disclosure triangle, **Then** child accounts collapse/expand in place and the selected account row is highlighted.
2. **Given** the user double-clicks a leaf account, **When** the action is processed, **Then** a closeable register tab opens full-width and the toolbar switches to register context (Enter/Blank/Delete/Schedule buttons).
3. **Given** the account tree has finished loading, **When** the workspace first renders, **Then** a register tab for the first visible leaf account (post-filter, excluding hidden accounts) opens automatically, so a register is one click away without requiring a double-click to discover.

---

### User Story 2 - Reconciliation Kit (Priority: P2)

An accountant opens the reconcile workspace, sees the unreconciled list, enters a statement balance, checks transactions, and observes the difference updating without modal reloads.

**Why this priority**: Reconciliation is the feature built on the backend; the UI must let users exercise it quickly to prove the workflow end-to-end.

**Independent Test**: Click "Reconcile" in the toolbar with a leaf account selected; confirm a "Reconcile" tab opens in the tab strip and ReconciliationFeature renders in it. Close it via the tab's `✕` and confirm it unmounts cleanly.

**Acceptance Scenarios**:

1. **Given** the user selects a leaf account and clicks Reconcile, **When** the action fires, **Then** a Reconcile tab opens in the same tab strip as Accounts/Register, without a full-page reload, and becomes the active tab.
2. **Given** the user enters an ending balance and fetches unreconciled, **When** the MVVM command completes, **Then** the list renders with `R`/`c`/blank status indicators and a Difference badge.
3. **Given** the user checks several rows, **When** the selection is applied, **Then** the difference badge updates in real time using `difference_status` and `remaining_uncleared` from the service payload.

---

### User Story 3 - Guided Discrepancy Insights (Priority: P3)

A reviewer watches the difference stay above zero and receives contextual tips while the view model tracks previously reconciled entries.

**Why this priority**: This story enhances confidence and reduces help requests by surfacing meaningful cues when reconciliation is not yet zeroed out.

**Independent Test**: Simulate a difference > 0 and confirm the guidance area updates with iconography, accessible messaging, and a link to filter UNCLEARED rows.

**Acceptance Scenarios**:

1. **Given** the difference remains positive, **When** the reviewer reads the guidance panel, **Then** it offers actionable next steps and the badge is colored orange/amber.

---

### Edge Cases

- Large transaction sets (>1,000 rows): the register table currently renders all rows; virtualization should be added if scroll performance degrades.
- Reconciliation API errors: guidance panel should show a retry prompt; network errors currently fall back to the reconciliation feature's own error handling.
- Missing data (no statement snapshot): layout must not break; empty-state copy should guide the user.

---

## Requirements

### Functional Requirements

- **FR-001**: The application MUST render a GnuCash-inspired account tree table (Name / Type / Account Code / Total) and register table (Date / Num / Description / Transfer / R / Amount / Balance), each full-width in its own tab (no split pane) within a fully-tabbed workspace.
- **FR-002**: The reconcile workspace MUST open as a tab from the toolbar Reconcile button and bind to view-model commands that call `/reconciliation/sessions`, `/reconciliation/sessions/unreconciled`, and `/reconciliation/sessions/{session_id}/transactions` without full-page reloads.
- **FR-003**: The register MUST display reconciliation status per row (`R`, `c`, blank) and the reconciliation panel MUST surface `difference_status`, `remaining_uncleared`, and guidance text from the backend payload.
- **FR-004**: The interface MUST use an MVVM-inspired pattern (React Query for server state + Zustand for local UI state + hooks) so business logic stays testable outside the DOM and the view updates declaratively. React Query owns account tree data; Zustand owns ephemeral UI state (selected account, register rows, tab list).
- **FR-005**: The toolbar, tab bar, and tree disclosure buttons MUST carry semantic ARIA attributes (`role`, `aria-selected`, `aria-label`) and respect keyboard focus order.
- **FR-006**: ~~The split-pane divider MUST persist its position to `localStorage`...~~ Superseded: there is no split pane. Each tab (Accounts, Register, Reconcile) is full-width.
- **FR-007**: The context-sensitive toolbar MUST switch button sets between Accounts context and Register context and disable inapplicable actions when no leaf account is selected.
- **FR-008**: The New / Edit Account dialog MUST present a three-tab modal (General, More Properties, Opening Balance) with a parent-account tree picker, account type dropdown, currency display, colour selector, placeholder/hidden flags, balance limits, and opening balance with transfer-account selection. Edit mode pre-fills all fields from the selected account. On OK, the dialog MUST call `POST /accounts` (new) or `PATCH /accounts/{id}` (edit) and the account tree MUST refresh automatically via a reactive hook (e.g. React Query invalidation or SWR revalidation) when the backend confirms the change — no manual page reload.
- **FR-009**: ~~A New Account Hierarchy wizard MUST guide users through 5 steps~~ **DEFERRED** — the Account Hierarchy Setup wizard is out of scope for this cycle. It will be specified as a separate feature once the account CRUD API (FR-008) is stable.
- **FR-010**: The Filter Accounts dialog MUST provide an Account Type tab (per-type checkboxes + Select All / Clear All / Default) and an Other tab (show hidden / show zero total / show unused). Filtering MUST be applied client-side to the already-fetched account tree (no backend re-fetch); filter state MUST be persisted to `localStorage` and applied reactively on load and on change.
- **FR-011**: The account tree MUST support additional columns: Description, Last Reconcile Date, Future Minimum, and C/H/P indicator columns (colour swatch, hidden checkbox, placeholder checkbox), with the colour swatch opening an inline colour picker. Future Minimum MUST be computed from scheduled transactions via a backend endpoint; until the Scheduled Transactions feature ships, the column MUST render a `—` placeholder and must not block layout or other columns.

### Key Entities

- **AccountNode**: `{ id, name, type, code?, balance, placeholder?, description?, colour?, hidden?, lastReconcileDate?, futureMinimum?, children? }` — extended to carry account type, optional BSB/account code, display flags, and a flag distinguishing group rows from transactable accounts. Sourced from `GET /accounts` and mutated via `POST /accounts` / `PATCH /accounts/{id}` / `DELETE /accounts/{id}`.
- **LedgerRow**: `{ id, date, num?, description, transfer?, reconciled?, amount, balance }` — extended with transaction number, transfer account, reconciliation flag, and running balance.
- **Ledger Workspace ViewModel** (`useLedgerStore`): exposes `registerRows`, `selectedAccountId`, and `commands` (`expandAccount`, `selectRow`). Account tree data is owned by React Query (`useQuery(['accounts']`) and no longer held in Zustand; mutations invalidate the `accounts` query key to trigger automatic refetch.
- **Reconciliation ViewModel**: manages statement balance input, unreconciled list, selected IDs, and difference insight metadata.

---

## Implementation Map

| File | Change |
|---|---|
| `frontend/src/App.tsx` | Renders only `LedgerFeature`; no side panel — tabs are fully owned by the ledger feature |
| `frontend/src/features/ledger.tsx` | Fully-tabbed workspace — Accounts (tree only), Register, and Reconcile (`RECONCILE_TAB`) are each a full-width tab; no split pane, no side panel |
| `frontend/src/types.ts` | Extended `AccountNode` and `LedgerRow` types |
| `frontend/src/styles/layout.css` | Full CSS token system (dark + light), all new component class definitions |
| `frontend/src/components/ledger/AccountTree.tsx` | Flat-row table with expand/collapse, icons, Grand Total footer |
| `frontend/src/components/ledger/Register.tsx` | Full table with R-status column, locale-formatted amounts, running balance |
| `frontend/src/components/ledger/LedgerToolbar.tsx` | **New** — SVG icon toolbar, Accounts and Register variants; hidden while a Reconcile tab is active |
| `frontend/src/components/common/TabBar.tsx` | **New** — generic ARIA tab strip with closeable tabs |
| `frontend/src/services/apiClient.ts` | Real reconciliation HTTP calls + backend↔frontend status/difference mapping |
| `frontend/src/stores/reconciliationStore.ts` | Async commands calling `apiClient`, no hardcoded sample data |
| `frontend/src/components/common/TabBar.tsx` | Roving-tabindex keyboard handling (Enter/Space/Arrow) per FR-005 |
| `frontend/src/services/accountsApi.ts` | **New** — typed Axios wrappers for `GET/POST/PUT/DELETE /accounts/` |
| `frontend/src/lib/buildAccountTree.ts` | **New** — flat `AccountResponse[]` → hierarchical `AccountNode[]` |
| `frontend/src/lib/filterTree.ts` | **New** — client-side account filtering per `FilterState` |
| `frontend/src/hooks/useAccounts.ts` | **New** — React Query hooks: `useAccounts`, `useCreate/Update/DeleteAccount` |
| `frontend/src/hooks/useFilterState.ts` | **New** — `localStorage`-backed filter state |
| `frontend/src/hooks/useAccountColours.ts` | **New** — `localStorage`-backed per-account colour map |
| `frontend/src/components/common/Modal.tsx` | **New** — focus-trapped accessible dialog wrapper |
| `frontend/src/components/common/ColourSwatch.tsx` | **New** — colour picker + reset, used in the dialog and tree's C column |
| `frontend/src/components/ledger/AccountDialog.tsx` | **New** — 3-tab New/Edit Account dialog (FR-008) |
| `frontend/src/components/ledger/DeleteConfirmDialog.tsx` | **New** — delete confirmation (FR-008) |
| `frontend/src/components/ledger/FilterDialog.tsx` | **New** — 2-tab Filter Accounts dialog (FR-010) |
| `frontend/src/components/ledger/AccountTree.tsx` | Description/Last Reconcile/Future Minimum/C/H/P columns (FR-011) |
| `frontend/src/main.tsx` | Wrapped in `QueryClientProvider` |
| `frontend/tests/ui/fixtures.ts` | **New** — Playwright route mocks for `/accounts` and `/reconciliation` |

---

## Success Criteria

### Measurable Outcomes

- **SC-001**: At least 90% of pilot users rate the new workspace "intuitive" or "very intuitive" on a quick survey (3 options) after using it for reconciliation tasks.
- **SC-002**: Primary reconciliation workflow (enter balance → check transactions → difference zero) completes in under 3 minutes for 85% of test scenarios.
- **SC-003**: The register and reconcile panels load in under 1 second with up to 250 transactions present (measured in the UI test harness with mock data).
- **SC-004**: Guidance text/visual states reduce help-desk references about "why difference isn't zero" by at least 40% compared to historical logs.

***

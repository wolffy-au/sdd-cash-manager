# Feature Specification: GnuCash XML Interoperability

**Feature Branch**: `007-gnucash-xml-interop`

**Created**: 2026-12-01

**Status**: Draft

**Updated**: 2026-12-16

**Input**: User description: "Add native GnuCash XML import/export for accounts and transactions (GitHub issue #48), informed by the companion research spike surveying reusable GnuCash Python libraries (issue #49), so existing GnuCash users can migrate their books into sdd-cash-manager and take data back out." Updated 2026-12-16 to adopt the strategy recorded in #86 and the follow-on issues #81 (account-type mapping), #82 (commodity/currency scope) and #83 (skipped-item reporting). N-way split transactions (#80) are delivered by their own, separate spec, which this feature depends on.

## Clarifications

### Session 2026-12-01

- Q: Which user roles should be allowed to perform a GnuCash import or export? → A: Any authenticated user with ledger-write access — the same level required to create an ordinary transaction; no elevated privilege is required for either import or export.
- Q: What scale of GnuCash book should import and export be expected to handle, and in how much time? → A: Both run as an asynchronous background job; a book of up to 10,000 transactions completes within 5 minutes.

### Session 2026-12-16

- Q: Does this feature change the core transaction model to hold more than two legs? → A: No. N-way split transactions are delivered by the separate spec for #80, which is a prerequisite. This feature imports and exports a GnuCash transaction with any number of splits as one balanced transaction with the same number of legs, relying on that model.
- Q: How are GnuCash account types represented? → A: Through a documented, bidirectional mapping onto the existing accounting category and banking product type, without reshaping those types (#81, #86). Each imported account keeps its original GnuCash type so export reproduces it exactly.
- Q: What happens to accounts held in a non-currency commodity (stocks, mutual funds) or to price history? → A: Currency commodities map to the account's currency. Non-currency commodities, the accounts and splits that use them, and price history are skipped and reported, not rejected; the rest of the book still imports (#82).
- Q: How are skipped items surfaced? → A: Through an import result that lists every skipped item with its type, source identifier and reason, returned to the requester and shown to the account holder, and designed so other importers (e.g. QIF) can reuse it (#83).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Import an existing GnuCash book (Priority: P1)

A user who already keeps their books in GnuCash points sdd-cash-manager at their `.gnucash` file (plain XML or GnuCash's default gzip-compressed form) and imports it. The system creates the full account hierarchy with correct types, and records every double-entry transaction with all of its splits, so the user's existing financial history is available in sdd-cash-manager without re-entering it by hand.

**Why this priority**: This is the single biggest switching cost for a prospective user — without it, adopting sdd-cash-manager means abandoning years of financial history. It must work before export or round-trip verification are worth building.

**Independent Test**: Supply a representative `.gnucash` book (plain and gzip-compressed variants) to the import operation and verify every account's type, hierarchy position, and resulting balance matches the source file, and every transaction appears as a balanced double-entry record.

**Acceptance Scenarios**:

1. **Given** a valid GnuCash XML book file, **When** the user imports it, **Then** every account is created with its type, hierarchy position and parent relationships preserved, every transaction is recorded as one balanced transaction with the same number of legs as its source splits, and each account's resulting balance matches the balance recorded in the source file.
2. **Given** a gzip-compressed GnuCash book file (GnuCash's default save format), **When** the user imports it, **Then** the system transparently decompresses it and imports it with the same fidelity as an uncompressed file.
3. **Given** a GnuCash book containing data with no equivalent in sdd-cash-manager (e.g., scheduled transactions, budgets, investment lots, price history), **When** the user imports it, **Then** the system completes the import of everything it does support and produces an explicit, reviewable list of what was skipped and why, instead of silently dropping it.
4. **Given** a GnuCash book containing a transaction with more than two splits (e.g. a paycheck split across net pay, tax withholding and a retirement contribution), **When** the user imports it, **Then** it is recorded as a single balanced transaction carrying every split as its own leg, not broken into separate two-leg transactions.
5. **Given** a GnuCash book with an account held in a non-currency commodity (e.g. a stock account), **When** the user imports it, **Then** that account, its splits and any related price history are listed in the skipped-item report with a reason, and the rest of the book imports normally.
6. **Given** an import target that already holds accounts or transactions, **When** the user imports a GnuCash book that overlaps with existing data, **Then** overlapping transactions are flagged as duplicate candidates for manual review rather than being silently merged or duplicated.

```plantuml
@startuml
title Import an existing GnuCash book

start

:User supplies a GnuCash book file\n(plain XML or gzip-compressed);
:Detect and decompress if needed;

if (File is a well-formed GnuCash book?) then (no)
  :Reject import with an\nactionable error;
  stop
else (yes)
endif

:Parse accounts, commodities and transactions;
:Map accounts to typed, hierarchical\naccounts (type, hierarchy, parent refs);
:Map transactions to balanced transactions,\none leg per split (N-way, per #80);

if (Transaction overlaps existing data?) then (yes)
  :Flag as duplicate candidate\nfor manual review;
else (no)
endif

if (Data has no equivalent in this system?\n(scheduled transactions, budgets, lots,\nprices, non-currency commodities)) then (yes)
  :Record in Skipped-Item Report;
else (no)
endif

:Commit entire supported import atomically\n(all accounts and transactions, or none);

stop
@enduml
```

---

### User Story 2 - Export sdd-cash-manager data as native GnuCash XML (Priority: P2)

A user who wants to move data out of sdd-cash-manager, or keep a copy that interoperates with the wider GnuCash ecosystem, exports their accounts and transactions. The system produces a single GnuCash-native XML file that GnuCash itself can open directly.

**Why this priority**: Depends on having a mapped data model from User Story 1, and matters once there is data in the system worth taking out; it is the other half of interoperability but less urgent than getting data in.

**Independent Test**: Export a known set of accounts and transactions, then open the resulting file in GnuCash (or validate it against the round-trip fixture from User Story 3) and confirm it loads without error and shows the same accounts, hierarchy and balances.

**Acceptance Scenarios**:

1. **Given** an existing set of accounts and transactions in sdd-cash-manager, **When** the user requests a GnuCash XML export, **Then** the system produces a single file containing every account (with hierarchy, type, and balance) and every transaction with all of its legs as splits, valid against the GnuCash native file format.
2. **Given** the exported file, **When** it is opened in GnuCash itself, **Then** GnuCash loads it without error and shows the same account structure and balances as the exported source.
3. **Given** an account that was originally imported from GnuCash, **When** it is exported, **Then** it carries its original GnuCash account type, and an account created in sdd-cash-manager gets the type defined by the documented mapping.

```plantuml
@startuml
title Export sdd-cash-manager data as native GnuCash XML

actor User
participant "sdd-cash-manager" as System
participant "GnuCash" as GnuCash

User -> System : Request export
activate System
System -> System : Serialize accounts\n(hierarchy, types, balances)
System -> System : Serialize transactions
System --> User : GnuCash-native XML book file
deactivate System

User -> GnuCash : Open exported file
activate GnuCash
GnuCash -> GnuCash : Load book
GnuCash --> User : Show matching accounts\nand balances
deactivate GnuCash

@enduml
```

---

### User Story 3 - Verify import/export round-trip fidelity (Priority: P3)

Before relying on import/export for a real migration, a user or administrator runs a round-trip check: import a reference book, export it back out, and confirm nothing was lost or changed along the way.

**Why this priority**: This is a safety net that builds confidence in Stories 1 and 2 rather than new user-facing capability on its own, so it is valuable once both directions exist but is not required to deliver value independently.

**Independent Test**: Run the round-trip fixture (import a reference book, export it, re-import the export) and confirm account structure and balances match at every step without manual correction.

**Acceptance Scenarios**:

1. **Given** a representative GnuCash book fixture, including transactions with more than two splits, **When** it is imported and then immediately exported again, **Then** the resulting file's account structure, account types, every transaction's splits and every account's balance match the original fixture exactly, apart from items listed in the skipped-item report.
2. **Given** the re-exported file is imported a second time, **When** its resulting state is compared to the first import, **Then** no discrepancies appear in accounts, transactions, or balances.

```plantuml
@startuml
title Verify import/export round-trip fidelity

start

:Import reference GnuCash book;
:Export the imported data back\nto a GnuCash XML book;
:Re-import the exported book;
:Compare account structure and balances\nat each step;

if (Everything matches?) then (yes)
  :Report round-trip success;
else (no)
  :Report discrepancies found;
endif

stop
@enduml
```

---

### Edge Cases

- What happens when a GnuCash file contains data with no sdd-cash-manager equivalent (investment lots, scheduled transactions, budgets, prices, non-currency commodities)? The supported portion still imports, and the unsupported portion is explicitly reported as skipped, never silently dropped.
- What happens when a GnuCash file is malformed, truncated, or is not a valid book? The import is rejected with an actionable error, and nothing is partially applied.
- What happens when a GnuCash file references a non-currency commodity (stock, mutual fund) or an ISO 4217 currency the project's currency validation rejects? The affected accounts and their splits are skipped and reported with a reason, rather than imported with an invalid currency, and the rest of the book still imports (#82). A transaction with a split in a skipped account is itself skipped and reported, so no imported transaction is left unbalanced. [NEEDS CLARIFICATION: skipping such a transaction also removes its effect on the retained accounts (e.g. a bank account that funded a stock purchase), so their balances no longer match the source as SC-001 requires — should the skipped leg be redirected to a designated holding account instead, or is the balance difference accepted and stated in the report?]
- What happens when a GnuCash transaction has more than two splits? It is imported as one balanced transaction with one leg per split, relying on the N-way transaction model from #80; it is never reduced to several two-leg transactions.
- What happens when a GnuCash account type has no reasonable mapping (e.g. `TRADING`, `STOCK`, `MUTUAL`)? The account is skipped and reported with a reason, per the documented mapping (#81).
- What happens when a GnuCash file contains a single-entry ("dangling") transaction, which GnuCash allows but sdd-cash-manager's enforced double-entry model does not? The import must reconcile it into a balanced double-entry transaction or explicitly flag it for review rather than silently forcing an incorrect balance.
- What happens if an import is interrupted partway through (large book, crash, conflict)? The import is atomic — either the entire supported portion succeeds, or none of it is applied, leaving no partially-imported accounts or transactions.
- What happens if the background import or export job fails, crashes, or the process restarts while it is running? The requester sees the job reported as failed (not left silently "in progress" forever), and a failed import leaves no partially-applied data, consistent with the atomicity guarantee.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST import GnuCash native XML book files, in both plain-text and gzip-compressed forms, creating accounts that match the source file's account types, hierarchy and parent relationships.
- **FR-002**: The system MUST import each GnuCash transaction as one balanced transaction with one leg per split, for any number of splits, preserving transaction dates, descriptions, memos, per-split amounts and account associations from the source file. This relies on the N-way transaction model delivered by #80's spec.
- **FR-003**: The system MUST export sdd-cash-manager's accounts and transactions as a single valid GnuCash native XML book file that GnuCash itself can open without error, preserving account hierarchy, types, balances and transaction history, with every transaction leg written as a GnuCash split.
- **FR-004**: When importing GnuCash data with no equivalent in sdd-cash-manager (e.g., scheduled transactions, budgets, investment lots, price history, non-currency commodities, unmappable account types), the system MUST exclude it from the imported ledger and produce an explicit, reviewable record of what was skipped and why, rather than silently dropping it. The record MUST list each skipped item's type, source identifier and reason, MUST be returned to the requester and shown to the account holder (not only logged), and MUST be defined so other importers can reuse it (#83).
- **FR-005**: When importing into a target that already has existing accounts or transactions, the system MUST detect transactions that duplicate existing data and route them to manual review for consolidation rather than auto-merging or creating duplicate records.
- **FR-006**: The system MUST provide a round-trip validation capability (import, export, re-import, compare) that verifies account structure and balances are preserved end to end, so interoperability can be confirmed before a real migration.
- **FR-007**: The system MUST reject an import with an actionable error, without partially applying it, when the source file is not a well-formed GnuCash book (malformed, truncated, or not a GnuCash book at all). Data that is well formed but cannot be represented (unsupported currencies, non-currency commodities, unmappable account types) MUST NOT cause rejection; it is skipped and reported per FR-004.
- **FR-008**: The system MUST apply imports atomically: either the entire supported portion of a book imports successfully, or none of it does, leaving no partially-imported accounts or transactions.
- **FR-009**: The system MUST permit import and export to any user holding the same ledger-write access level required to create an ordinary transaction; neither operation requires elevated (e.g., admin-only) privilege.
- **FR-010**: The system MUST run import and export as asynchronous background jobs that report progress and completion, rather than blocking the requester synchronously, so books too large for an immediate response can still be processed.
- **FR-011**: The system MUST map GnuCash account types to and from the project's existing accounting category and banking product type using a documented, bidirectional mapping covering every GnuCash type an import can encounter, without changing those existing types. Each imported account MUST retain its original GnuCash account type so export reproduces it exactly (#81).
- **FR-012**: The system MUST map GnuCash ISO 4217 currency commodities to the account's currency. Non-currency commodities and price history are out of scope for v1 and MUST be handled per FR-004 (#82).

### Key Entities *(include if feature involves data)*

- **GnuCash Book**: The top-level import source or export target — a file in GnuCash's native XML schema, in either plain or gzip-compressed form, containing accounts, commodities and transactions.
- **Imported Account Mapping**: The correspondence between a GnuCash account (its identifier, original GnuCash type, commodity and parent reference) and the typed, hierarchical account it becomes in sdd-cash-manager. The original GnuCash type is retained for export.
- **Imported Transaction Mapping**: The correspondence between a GnuCash transaction and its splits, and the balanced transaction it becomes in sdd-cash-manager, with one leg per split.
- **Skipped-Item Report**: A record, produced during import and returned to the requester, of GnuCash data with no sdd-cash-manager equivalent, listing each item's type, source identifier and reason, so nothing is silently lost. Defined so other importers (e.g. QIF) can reuse it.
- **Round-Trip Validation Result**: The outcome of comparing an import, its export, and a re-import of that export against each other and against the original reference book.

```plantuml
@startuml
title Key Entities

class GnuCashBook {
  form: plain or gzip-compressed
}

class ImportedAccountMapping {
  gnucashAccountId
  gnucashAccountType
  gnucashCommodity
  gnucashParentId
}

class ImportedTransactionMapping {
  gnucashTransactionId
  gnucashSplitIds
}

class SkippedItemReport {
  itemType
  sourceIdentifier
  reason
}

class RoundTripValidationResult {
  comparisonOutcome
}

class Account <<existing entity>> {
}

class Transaction <<existing entity>> {
}

GnuCashBook "1" *-- "many" ImportedAccountMapping : contains accounts for
GnuCashBook "1" *-- "many" ImportedTransactionMapping : contains transactions for
GnuCashBook "1" -- "1" SkippedItemReport : produces during import

ImportedAccountMapping "1" --> "1" Account : maps to
ImportedTransactionMapping "1" --> "1" Transaction : maps to

RoundTripValidationResult ..> GnuCashBook : compares original,\nexported and re-imported books

note right of Account
  Defined in
  specs/001-account-management
end note

note right of Transaction
  Defined in
  specs/004-transaction-management;
  N-way legs (Entry rows) per #80's spec
end note

@enduml
```

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can import a full GnuCash book in one operation and every resulting account balance matches the source file exactly, for books with no skipped items (see the open clarification on skipped transactions under Edge Cases).
- **SC-002**: A user can export their current data and open the resulting file directly in GnuCash with no load errors and no visible difference in account structure or balances.
- **SC-003**: Running the round-trip check (import, export, re-import) against a reference book, including multi-split transactions, produces zero discrepancies in account structure, account types, transaction splits or balances, apart from items listed in the skipped-item report.
- **SC-004**: 100% of GnuCash data with no sdd-cash-manager equivalent is explicitly reported as skipped rather than silently lost, verified against a reference book that exercises every unsupported feature.
- **SC-005**: Importing a book that overlaps with existing data produces zero unreviewed duplicate transactions — every overlap is routed to manual consolidation review.
- **SC-006**: A book of up to 10,000 transactions imports or exports as a background job that completes within 5 minutes, with progress visible to the requester throughout.
- **SC-007**: A reference book containing non-currency commodity accounts and unmappable account types imports successfully, with every such item listed in the skipped-item report and every imported transaction balanced.

## Assumptions

- The feature targets the GnuCash XML book format produced by actively maintained GnuCash versions — the double-entry, hierarchical-account schema described in `specs/PROJECT_SPECIFICATION.md` §6.1 ("Version 2" onward). Pre-double-entry (Version 1) files are out of scope for v1.
- GnuCash features with no current sdd-cash-manager equivalent (scheduled transactions, budgets, investment lots, price history) are out of scope for import/export in v1 and are explicitly reported as skipped rather than migrated or approximated.
- Both the plain-text and gzip-compressed forms of a GnuCash book are accepted as import input, since gzip compression is GnuCash's default save behavior; requiring users to pre-decompress would make the feature unusable for most real files.
- Import merges into existing account/transaction data using duplicate detection and manual-review consolidation consistent with the project's existing transaction-management workflow, rather than requiring an empty target or a separate merge mechanism.
- Export always produces a complete book (all accounts and transactions), matching GnuCash's own file-level unit of exchange; partial or filtered export is out of scope for v1.
- The library question from #49 is settled in #86: an existing MIT-licensed GnuCash XML library reads and writes the file format, and the project's own models are aligned with GnuCash only where the mismatch causes lossy import (N-way splits, #80). Account types and commodities stay a boundary mapping. The planning phase records this in `research.md`.
- **Dependency:** this feature depends on the N-way split transaction model from #80, delivered by its own spec, and does not start implementation until that model has landed on `develop`. This feature does not change the core transaction model itself.
- Non-currency commodities, investment accounts and price history are out of scope for v1 (#82); sdd-cash-manager is a cash-management and reconciliation tool, not an investment tracker.

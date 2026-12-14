# sdd-cash-manager Architecture

sdd-cash-manager is a single-user, locally run cash management and reconciliation system: a Python/FastAPI
service over a SQL ledger, with a web workspace delivered by `specs/006-ui-makeover`. This document is the
narrative; the canonical description is the ArchiMate model in [`architecture/model/`](architecture/model/README.md),
and every diagram below is generated from it by frictionless-architect's `modelling-specification` package
(`scripts/model.sh all`). Change the model, not the pictures — CI fails when they drift apart.

## 1. Why: motivation

The account holder needs to trust their figures and keep their financial history; the maintainer needs a
codebase that stays correct as features land. Those drivers lead to one goal, *accurate, reconciled personal
books*, realised through the outcome *accounts reconcile at zero difference*. The constitution's principles
(financial accuracy, data longevity, state integrity, security, test-first) shape the functional requirements
from [`specs/PROJECT_SPECIFICATION.md`](specs/PROJECT_SPECIFICATION.md) and the constraints from
[`specs/NONFUNCTIONALS.md`](specs/NONFUNCTIONALS.md).

![Motivation](architecture/model/diagrams/vision/motivation.svg)

Requirements trace to the capabilities and components that realise them. Reports and QIF import are specified
but not built yet (`status: planned` in the model), which is why nothing realises them here:

![Requirements realization](architecture/model/diagrams/vision/requirements-realization.svg)

See also the [stakeholder view](architecture/model/diagrams/vision/stakeholder.svg).

## 2. What: capabilities and the business

Four capabilities (account management, transaction recording, balance adjustment, statement reconciliation,
plus planned reporting) serve one value stream: *Keep Books Reconciled* — record activity, correct balances,
reconcile to the statement.

![Value stream](architecture/model/diagrams/strategy/value-stream.svg)

The account holder performs four business processes, each served by one application service:

![Business process cooperation](architecture/model/diagrams/business/process-cooperation.svg)

## 3. System context and containers (C4)

The C4 views are projections of the model around the `SDD Cash Manager` grouping (mapping:
`.claude/skills/diagram-c4/references/archimate-to-c4-mapping.md`).

![C4 context](architecture/model/diagrams/c4/context.svg)

![C4 container](architecture/model/diagrams/c4/container.svg)

The database is SQLite by default (`SDD_CASH_MANAGER_DATABASE_URL`, `sqlite:///./sdd_cash_manager.db`); PostgreSQL
is supported and recommended where reliability and recovery matter.

## 4. Application structure

The API is layered: routers handle HTTP, services own the domain rules, SQLAlchemy models persist, and `lib/` is
the shared kernel every layer uses.

![Application structure](architecture/model/diagrams/application/structure.svg)

- **Application entry & configuration:** `src/sdd_cash_manager/main.py` wires FastAPI, CORS, a `/health` check, and
  the account, transaction, quick-fill, adjustment, reconciliation and reconcile-window routers, each with its own
  prefix and sharing middleware, version metadata and JWT guards. `core/config.py` loads `SDD_CASH_MANAGER_*`
  settings from the environment or `.env`.
- **Database plumbing:** `database.py` bootstraps the SQLAlchemy engine, manages sessions and seeds the balancing
  account, so services open scoped sessions without scattering engine creation across files.
- **API routers:** `api/accounts.py` serves accounts, transactions and quick-fill; `api/v1/endpoints/` holds
  `adjustment.py`, `reconciliation.py` and `reconcile_window.py`. Schema validation, filtering and HTTP status
  handling stay close to the routes.
- **Service layer:** `AccountService`, `TransactionService`, `AdjustmentService` and `ReconciliationService` enforce
  the domain invariants (double-entry balancing, hierarchy caching, duplicate detection, reconciliation status
  transitions) and are injected per request, so each can be tested in isolation.
- **Domain models & schemas:** `models/` defines `Account`, `Transaction`, `Entry`, `ManualBalanceAdjustment`,
  `AdjustmentTransaction`, `ReconciliationSession`, `BankStatementSnapshot`, `ReconciliationViewEntry`,
  `QuickFillTemplate`, `DuplicateCandidate` and `AccountMergePlan`; `schemas/` declares the Pydantic contracts.
- **Shared library:** `lib/auth.py`, `validation.py`, `security_events.py`, `logging_config.py`, `encryption.py`,
  `utils.py` and `state_management.py` cover JWT auth, sanitisation, structured logging, encryption, security
  auditing and application state.

The services are grouped into three bounded contexts — accounts, transactions (including adjustments) and
reconciliation — with the API host, `lib/` and the technology as the shared `platform` kernel:

![Context map](architecture/model/diagrams/overview/context-map.svg)

Further views: [application usage](architecture/model/diagrams/application/usage.svg),
[information structure](architecture/model/diagrams/application/information-structure.svg),
[layered overview](architecture/model/diagrams/overview/layered.svg).

## 5. Data model & transaction guarantees

- **Double-entry integrity:** every transaction persists paired debit and credit `Entry` rows through
  `TransactionService`, which checks balance invariants before changing account balances, records snapshots, and
  commits the ledger in one atomic operation.
- **Hierarchical totals:** `AccountService` keeps an in-memory cache for quick lookups, falls back to recursive
  CTEs when needed, and returns `hierarchy_balance` so parent accounts show aggregated totals without replaying
  entries.
- **Quick-fill & reconciliation:** historical transactions feed `QuickFillTemplate`s; adjustments and
  reconciliation flows emit `ReconciliationViewEntry` records with status metadata the reconcile window consumes.
- **Adjustment auditing & security:** `AdjustmentService` creates `ManualBalanceAdjustment` /
  `AdjustmentTransaction` rows and logs sanitised metadata through `lib/security_events`, giving auditors a
  forensic trail. Zero-difference adjustments are still recorded.

The full entity reference is [`docs/data-model.md`](docs/data-model.md).

### Adjustment sequence

```plantuml
@startuml
actor User
participant "API Router" as Router
participant "AdjustmentService" as Adjustment
participant "AccountService" as Account
database "Database" as DB

User -> Router: POST /accounts/{id}/adjust-balance
Router -> Adjustment: validate payload; sanitize
Adjustment -> Account: create/record ManualBalanceAdjustment
Adjustment -> DB: insert AdjustmentTransaction + entry rows
Account -> DB: update account balances + hierarchy snapshots
Adjustment -> Account: record reconciliation view entry
Account -> Router: return 201 with updated balances
@enduml
```

## 6. Technology and deployment

The API runs under Uvicorn on the account holder's machine (or the devcontainer), with the ledger database
alongside it.

![Runtime technology](architecture/model/diagrams/technology/runtime.svg)

![Implementation and deployment](architecture/model/diagrams/technology/deployment.svg)

CI (`.github/workflows/ci.yml`) is the other technology node: pre-commit hooks, pyright and mypy, behave, pytest
against the 90% coverage gate, the architecture-model check, SonarQube and CodeQL. Snyk runs locally in `scripts/pre_push_checks.sh`, not in CI.

![CI quality gates](architecture/model/diagrams/technology/ci-quality-gates.svg)

## 7. Roadmap

The API-only baseline (`plat-baseline-api`) is now historical: the web workspace from `specs/006-ui-makeover` has
landed, and its model elements have dropped `status: planned` and joined the C4 container view.

![Migration roadmap](architecture/model/diagrams/migration/roadmap.svg)

The delivery roadmap comes from GitHub: each milestone is imported as a plateau with its issues as work packages
(`scripts/refresh_gh_roadmap.sh`, see [`architecture/model/README.md`](architecture/model/README.md)).

![Roadmap: Web workspace (006)](architecture/model/diagrams/migration/plat-web-workspace-006-1.svg)

![Roadmap: GnuCash interoperability](architecture/model/diagrams/migration/plat-gnucash-interoperability-2.svg)

![Roadmap: Engineering quality](architecture/model/diagrams/migration/plat-engineering-quality-3.svg)

## 8. Patterns in use

| Pattern | Where | What it gives us |
|---|---|---|
| Layered architecture (API → service → model/DB) | `api/`, `services/`, `models/` | Each layer has one job; controllers never touch SQL. `scripts/check_layer_boundaries.py` checks the direction. |
| Dependency injection (FastAPI `Depends`) | routers | Sessions, services and auth context are injected per request — testable, no globals. |
| Service layer | `services/` | Use cases and domain rules live in one place, with clear transaction boundaries. |
| ORM data mapping (SQLAlchemy) | `models/`, `database.py` | Pythonic persistence; SQLite and PostgreSQL from one code base. |
| Unit of work | per-request session | Services commit or roll back as a unit, so no partial ledger updates. |
| DTOs / validation (Pydantic) | `schemas/` | Validated, typed API contracts decoupled from the ORM models. |
| RESTful resource controllers | `APIRouter`s | Resource-oriented routes with standard verbs and status codes. |
| Authentication & RBAC (JWT) | `lib/auth.py`, `require_role` | Stateless identity and per-route role checks (e.g. operator-only adjustments). |
| Cross-cutting modules | `lib/` | Logging, security events and encryption reused across layers. |
| Defensive input sanitisation | `lib/validation.py`, routers | Injection resistance and invalid-state rejection at the boundary and in services. |
| Enum adapters | `models/enums.py` | Legacy and external values map to canonical internal ones (e.g. banking product types). |
| Error-to-HTTP mapping | routers | Domain errors become consistent 400/404/500 responses. |
| Configuration-driven behaviour | `core/config.py` | 12-factor settings from the environment, no code changes per environment. |
| Domain value normalisation | services, `lib/utils.py` | Currency quantisation and canonical forms keep calculations exact. |
| In-process API testing | `tests/api/` | `httpx.AsyncClient` + `ASGITransport` exercises the real app without a server; fixtures seed and clean up through the API. |
| Spec-driven governance | `specs/`, `.specify/` | Specs, plans and tasks are first-class; Spec Kit keeps them aligned with the constitution. |
| Model-driven architecture docs | `architecture/model/` | The ArchiMate model is validated and the diagrams regenerated in CI, so the pictures can't drift. |

**Notable omissions:** no database migration tool (e.g. Alembic) and no CQRS, event sourcing or message bus.

## 9. Spec-driven evolution

- **Account management** (`specs/001-account-management/`): account types, hierarchy, balance snapshots and manual
  adjustments.
- **API pytest coverage** (`specs/002-add-api-pytests/`): JWT enforcement, quick-fill helpers and validation errors
  covered by `tests/api`.
- **Adjust balance window** (`specs/003-adjust-balance/`): the adjustment payload, timing and logging that
  `AdjustmentService` implements.
- **Transaction management** (`specs/004-transaction-management/`): quick-fill heuristics, duplicate consolidation
  and double-entry guarantees.
- **Reconcile window** (`specs/005-add-reconcile-window/`): `/reconciliation/sessions`, `/sessions/unreconciled` and
  `/sessions/{session_id}/transactions`, with difference-insight metadata so the UI can confirm zero-difference
  reconciliation and guide the user through outstanding gaps.
- **UI makeover** (`specs/006-ui-makeover/`, delivered): the GnuCash-inspired web ledger workspace.

## 10. Supporting quality infrastructure

- **Local gates:** pre-commit hooks (`.pre-commit-config.yaml`) lint and fix on commit and run type checks and tests
  on push; `scripts/pre_commit_checks.sh` and `scripts/pre_push_checks.sh` run everything by hand, and the
  pre-push script adds the Snyk open-source scans (root and `architecture/` locks) and Snyk Code.
- **CI:** pre-commit over all files, pyright, mypy, behave, pytest with `--cov-fail-under=90`, the architecture
  model build and stale-diagram check, SonarQube quality gate, and CodeQL. Snyk is local-only: CI scans used up
  the account's test quota.
- **Agents:** the maintenance agents in `.claude/agents/` (quality, coverage, docs, vulnerabilities, spec
  alignment, refactoring, commits, wiki, releases) run weekly via `scripts/*_weekly.sh` and before PRs via the
  `pr-preflight` skill.

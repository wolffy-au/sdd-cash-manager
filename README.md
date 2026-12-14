
# sdd-cash-manager

sdd-cash-manager is a single-user, locally run cash management and reconciliation
system: a Python/FastAPI service over a SQL ledger, with a React web workspace
(`frontend/`). This document covers running the project. For development conventions,
the toolchain, and the quality gates, see [`AGENTS.md`](AGENTS.md) and
[`CONTRIBUTING.md`](CONTRIBUTING.md); for the system design see
[`ARCHITECTURE.md`](ARCHITECTURE.md).

## Prerequisites

- Python (`>=3.11,<3.13`)
- [Poetry](https://python-poetry.org/) — the only supported dependency manager for this
  project (never `pip install` the dependencies directly, and never `uv`)
- Node.js (for the web UI in `frontend/`)

## Installation

1. **Clone the repository:**

    ```bash
    git clone <repository_url>
    cd sdd-cash-manager
    ```

2. **Install the API's dependencies with Poetry:**

    ```bash
    poetry install --all-groups
    ```

3. **Install the web UI's dependencies** (only needed if you want the frontend; see
   [Web UI](#web-ui) below):

    ```bash
    cd frontend && npm install
    ```

## Configuration

The project uses `pydantic`-backed settings to drive environment-specific values.
You can override the defaults by exporting these variables before running the app:

- `SDD_CASH_MANAGER_DATABASE_URL` – SQLAlchemy URL for the application's database (default: `sqlite:///./sdd_cash_manager.db`).
- `SDD_CASH_MANAGER_DATABASE_ECHO` – Enable SQLAlchemy logging when debugging (default `false`).
- `SDD_CASH_MANAGER_LOG_LEVEL` – Default log level consumed by the structured logger (`INFO`, `DEBUG`, etc.).
- `SDD_CASH_MANAGER_JWT_ALGORITHM` – JWT signing algorithm (default `RS256`).
- `SDD_CASH_MANAGER_JWT_PRIVATE_KEY` and `SDD_CASH_MANAGER_JWT_PUBLIC_KEY` – PEM-encoded RSA keypair for signing/verifying tokens. When unset, an ephemeral per-process keypair is generated — fine for a single dev process, but tokens won't verify across restarts or multiple workers, so production deployments MUST set both explicitly.
- `SDD_CASH_MANAGER_ENCRYPTION_KEY` – Symmetric key used when encrypting sensitive account metadata at rest.
- `SDD_CASH_MANAGER_SECURITY_ENABLED` – Toggle JWT/RBAC enforcement (`false` by default for local development).

Settings are automatically loaded from a `.env` file in the project root when present.

1. **Configure Database:**
    The project is configured to use SQLite for development purposes. The default
    connection settings are defined in `src/sdd_cash_manager/core/config.py`.

    **For Production Environments (Reliability & Recovery)**:
    For production deployments, a PostgreSQL database is highly recommended to meet reliability (T052) and recovery (T053) non-functional requirements. The `psycopg2-binary` driver is already included.

    To configure PostgreSQL, set the `SDD_CASH_MANAGER_DATABASE_URL` environment variable to your PostgreSQL connection string, e.g.:
    `export SDD_CASH_MANAGER_DATABASE_URL="postgresql://user:password@host:port/dbname"`

    *Note: Ensure your PostgreSQL instance is properly secured and backed up according to your RPO/RTO requirements.*

2. **Run Tests:**
    All tests can be run using Poetry:

    ```bash
    poetry run pytest
    ```

    See [`AGENTS.md`](AGENTS.md#commands) for the fast (`scripts/pre_commit_checks.sh`) and
    full (`scripts/pre_push_checks.sh`) local quality gates.

## API Pytest Quickstart

The dedicated API regression suite lives under `tests/api` and exercises the FastAPI endpoints through `httpx` clients. Follow these steps to run it:

1. **Prepare the environment**
   - Install project dependencies: `poetry install --all-groups`.
   - These tests exercise the app in-process (`httpx.AsyncClient` + `ASGITransport`), so
     you don't need a separately running server.

2. **Set required environment variables**
   - `SDD_CASH_MANAGER_SECURITY_ENABLED=true` (enforces JWT auth during the suite).
   - Optionally set `SDD_CASH_MANAGER_JWT_PRIVATE_KEY`/`SDD_CASH_MANAGER_JWT_PUBLIC_KEY` (RS256 PEM keys); the suite otherwise falls back to an ephemeral in-process keypair.
   - Optionally adjust `SDD_CASH_MANAGER_DATABASE_URL` if you want to run against a specific database.

3. **Run the API tests**

   ```bash
   poetry run pytest tests/api
   ```

   These tests seed deterministic accounts, rely on JWT-authenticated requests, and clean up after each scenario. Failures indicate regressions in account creation, listings, adjustments, or validation behavior.

4. **Key API endpoints covered by tests:**
   - Transaction management: `POST /transactions/` (tested in `tests/api/test_transactions.py`)
   - QuickFill suggestions and approvals: `GET /quickfill/`, `POST /quickfill/templates/{template_id}/approve` (tested in `tests/api/test_quickfill.py`)
   - Duplicate detection and merging: `GET /duplicates/`, `POST /duplicates/merge` (tested in `tests/api/test_duplicates.py`)
   - Account merging: `POST /accounts/merge` (tested in `tests/api/test_accounts.py`)

5. **Interpret results**
   - Passing suite: all acceptance criteria (account creation, hierarchy balances, validation errors, authentication guards) are satisfied.
   - Failing test: inspect the HTTP response payload logged by pytest; it pinpoints the endpoint or fixture needing attention.

6. **Optional workflows**
   - Run individual tests for faster iteration: `pytest tests/api/test_accounts.py::test_create_and_get_account`.
   - Use `-k` filters (e.g., `pytest tests/api -k balance`) to scope the suite.

Refer to `specs/002-add-api-pytests/quickstart.md` and [`tests/api/README.md`](tests/api/README.md) for further context.

## Running the Application

The API can be run using Poetry and uvicorn:

```bash
poetry run uvicorn sdd_cash_manager.main:app --reload
```

The API will be available at `http://127.0.0.1:8000`.

## Web UI

A GnuCash-inspired web ledger workspace lives under `frontend/` (React, TypeScript,
Vite, Tailwind, TanStack Query, zustand; see `specs/006-ui-makeover/`, status:
delivered). It talks to the FastAPI backend at `http://127.0.0.1:8000`, so
start the API first:

```bash
poetry run uvicorn sdd_cash_manager.main:app --reload
cd frontend
npm install   # first run only
npm run dev   # serves the workspace at http://127.0.0.1:4173
```

Run `npm run test:ui` from `frontend/` for the Vitest unit suite and the Playwright
end-to-end suite (API responses mocked via `frontend/tests/ui/fixtures.ts`). See
[`specs/006-ui-makeover/quickstart.md`](specs/006-ui-makeover/quickstart.md) for the
full walkthrough, including the account management, ledger register and reconciliation
tutorials.

## Benchmarking

Use `poetry run python scripts/benchmark_account_workflow.py` to gather average timings
for account creation, balance adjustments, and hierarchy queries. The script runs
against an in-memory SQLite database and prints the per-operation latency so you can
compare before/after tuning.

## Manual Balance Adjustments

Manual balance adjustments live behind the `/accounts/{account_id}/adjust-balance` endpoint and always require the `operator` role (`require_role(Role.OPERATOR)` guards the route). The API writes a `ManualBalanceAdjustment` record even when the requested balance matches the ledger (zero-difference scenarios), and it routes approved adjustments through `TransactionService` to keep double-entry accounting intact.

Every adjustment call is recorded via `log_security_event(SecurityEvent.SENSITIVE_DATA_ACCESS)` (look for JSON blobs in `security.log`) and traced with duration metadata so you can monitor the milliseconds spent computing balances and persisting transactions. Failures emit `SecurityEvent.SYSTEM_ALERT` entries, providing an audit trail for denied adjustments.

To explore the feature manually:

1. Start the app (`poetry run uvicorn sdd_cash_manager.main:app --reload`) and source a JWT for an operator (`Role.OPERATOR`).
2. POST to `/accounts/{account_id}/adjust-balance` with `target_balance`, `effective_date`, and `submitted_by_user_id`.
3. Check `/accounts/{account_id}/reconciliation` for the accompanying reconciliation entry and examine `security.log` for the structured audit record.

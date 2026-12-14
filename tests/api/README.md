# API Pytest Suite

This directory holds httpx-based pytest modules that exercise the FastAPI app, mimicking
Postman coverage with code. The `api_client` fixture (`tests/api/conftest.py`) talks to
the app in-process via `httpx.ASGITransport`, so no separately running server is
needed; it falls back to a real HTTP client against `SDD_CASH_MANAGER_API_URL`
(default `http://127.0.0.1:8000`) only if the in-process transport can't be built.
Follow the quickstart steps documented in `specs/002-add-api-pytests/quickstart.md`:

1. Install project dependencies: `poetry install --all-groups`.
2. Set `SDD_CASH_MANAGER_SECURITY_ENABLED=true` before running tests. JWT signing defaults to RS256 with an ephemeral in-process keypair; set `SDD_CASH_MANAGER_JWT_PRIVATE_KEY`/`SDD_CASH_MANAGER_JWT_PUBLIC_KEY` (PEM) if you need stable keys.
3. Execute `poetry run pytest tests/api` to run the regression suite. Each test seeds deterministic accounts, posts transactions, or verifies validation errors with httpx clients.
4. For the Reconcile Window flow, run `poetry run pytest tests/api/test_transactions.py::test_reconcile_window_flow -v` to focus on the new endpoints described in `specs/005-add-reconcile-window/contracts/reconcile.yaml`.

Use `pytest -k <pattern>` to run subsets (e.g., `-k balance`), and refer back to this file for environment hygiene.

## v0.6.0 (2026-12-13)

### Feat

- **api**: add per-account register endpoint with running balance
- **ui**: auto-open the default account's register tab on load
- **ui**: wire live account CRUD, filtering, and richer tree columns
- **ui**: add GnuCash-inspired ledger workspace scaffold
- **ui**: add discrepancy insight guidance
- **ui**: reconciliation kit
- **ui**: ledger tree and register
- **ui**: add stores and API client
- **ui**: scaffold frontend workspace
- adopt frictionless-architect tooling and architecture model (#44)
- adopt frictionless-architect tooling and architecture model (#44)
- add CodeQL analysis job to CI workflow
- adopt quality improvements from pyArchimate

### Fix

- **ui**: derive difference status from uncleared amount on fetch
- **devcontainer**: trust git worktrees under .claude/worktrees/
- **deps**: document unfixable Snyk HIGH findings in architecture/.snyk
- **adjustments**: log handled exceptions with logger.exception
- **transactions**: replace None asserts with an explicit service guard
- **devcontainer**: make release lookups and playwright setup reliable
- **api**: reject accounting_category values the UI can't display
- **ui**: don't auto-open a hidden account's register tab
- **api**: remove accounts.py's duplicate AccountingCategory enum
- **ui**: normalize accounting_category casing from the backend
- **ui**: drop the Accounts-tab split pane, one view per tab
- **ui**: make reconciliation a tab instead of a side panel
- **ui**: wire reconciliation to the backend, make tabs keyboard-operable
- **playwright**: stabilize ui harness
- **ci**: skip SonarQube quality job on Dependabot PRs
- **tests**: replace broken named SQLite in-memory db with proper fixtures
- **ci**: remove feature/** and bugfix/** from push triggers
- **ci**: correct download-artifact SHA to actual commit hash
- correct NOSONAR comment syntax for SonarCloud suppression
- remove develop from CI push triggers
- suppress Sonar S6794 on TypeAlias kept for Python 3.10/3.11 compatibility
- replace Python 3.12 type alias syntax with TypeAlias for 3.10/3.11 compatibility
- update mypy command to specify source directory and clean up endpoint response models
- replace uv sync with poetry install and add develop branch to CI triggers
- move asyncio_mode to pytest.ini_options and fix stale date in test
- lower coverage threshold to 80% for branch coverage
- add --asyncio-mode=auto to run_api_tests.sh
- correct run_api_tests.sh to use poetry run instead of uv run

### Refactor

- code restructure for improved readability and maintainability

## v0.5.0 (2026-03-23)

### Feat

- add discrepancy insight metadata
- add unreconciled transactions endpoint
- add reconciliation schema and docs
- add reconciliation session plumbing

### Fix

- use timezone aware timestamps
- persist reconciliation session updates

## v0.4.1 (2026-03-22)

### Fix

- sanitize critical logging

## v0.4.0 (2026-03-21)

### Feat

- finalize transaction management workflows
- add quickfill suggestions and approval
- add transaction schema dtos
- extend security logging and coverage
- add transaction management spec

### Fix

- cleanup dependents before deleting account
- resolve SonarCloud issues
- sonarqube issues
- fixed snyk test in ci.yml
- sonarqube coverage

## v0.3.0 (2026-03-19)

### Feat

- Harden manual adjustment audit
- expose reconciliation view entries
- finalize adjustment workflow
- Add Adjust Balance Window feature specification and tasks
- installed sonarqube and snyk in container build

### Refactor

- Refactor code structure for improved readability and maintainability
- code structure for improved readability and maintainrability

## v0.2.0 (2026-03-14)

### Feat

- add available_balance, balance adjustment endpoint, and role auth
- enhance API documentation and implementation plan for pytest coverage
- add api pytest specification

### Fix

- **specs/002**: apply speckit.analyze remediation fixes
- **app**: add uvicorn entrypoint and support legacy banking types

## v0.1.0 (2026-03-13)

### Feat

- Update account management features and security measures
- **state-management**: Implement state management for entities and lifecycle transitions
- **account-management**: Implement data model, API plan, and quickstart guide
- add speckit prompts for constitution, implementation, planning, specification, task generation, and issue conversion
- Add Speckit agents for project management and implementation workflows
- Add speckit commands for project constitution, implementation, planning, specification, task generation, and issue conversion
- mvp specifications

# Contributing to sdd-cash-manager

Thanks for taking the time to contribute. This document covers how work
actually happens in this repo: the toolchain, branch/commit conventions, the
spec-driven workflow, and the quality gates a change has to clear. For the
project's shape and rationale, start with [`README.md`](README.md),
[`ARCHITECTURE.md`](ARCHITECTURE.md), and the business requirements in
[`specs/PROJECT_SPECIFICATION.md`](specs/PROJECT_SPECIFICATION.md). Day-to-day
development guidance for both human and AI-agent contributors lives in
[`AGENTS.md`](AGENTS.md) — this file is the narrative front door to it.

By participating in this project you agree to abide by the
[Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- Check open [issues](../../issues) and [pull requests](../../pulls) so you're
  not duplicating work in flight.
- For anything non-trivial, open an issue first (use the **User story**,
  **Feature request**, or **Bug report** template under
  `.github/ISSUE_TEMPLATE/`) so the approach can be discussed before code is
  written.
- Security vulnerabilities are **not** reported via public issues — see
  [`SECURITY.md`](SECURITY.md).

## Toolchain

The devcontainer (`.devcontainer/`) sets everything up. Without it:

- **Poetry only** for dependency management — never `uv`.
  `poetry install --all-groups` installs the project and every dependency group.
- Python 3.12. Lint / types: `ruff`, `pyright`, `mypy`, `pymarkdownlnt`.
  Tests: `pytest` (+ `pytest-cov`), `behave`.
- The architecture-model tooling has its own Poetry env under `architecture/`;
  use it through `scripts/model.sh`.

```bash
poetry install --all-groups          # project + all dependency groups
poetry run pytest                    # full test suite
bash scripts/pre_commit_checks.sh    # fast gate: pymarkdown, ruff, pyright, mypy, tests/unit/
bash scripts/pre_push_checks.sh      # full gate: + API suite, behave, pytest >= 90%, model check
scripts/model.sh all                 # rebuild and re-render the architecture model
pre-commit install --hook-type pre-commit --hook-type pre-push --hook-type commit-msg
```

## Branching and commits

- Branch from `develop` as `feature/**` or `bugfix/**` — never commit directly
  to `main` or `develop`. For spec-driven work use `feature/NNN-short-name`
  (e.g. `feature/007-qif-import`): current Spec Kit releases strip the
  `feature/` segment before checking the `NNN-` feature-branch pattern.
- Commit messages follow **Conventional Commits**, enforced by commitizen and
  `scripts/check_commit_messages.py`. Use the `commit-message` skill for the
  ruleset and the allowed scopes, or the `commit-auditor` agent to check a whole
  branch before opening a PR. Tags are `v$version` (`cz bump` owns
  `CHANGELOG.md`, the version and the tag).

## Spec-driven feature work

Non-trivial features go through the Spec Kit workflow rather than straight to
code:

`speckit-specify` → `speckit-clarify` → `speckit-plan` → `speckit-tasks` →
`speckit-implement`, checked against
[`.specify/memory/constitution.md`](.specify/memory/constitution.md) and
[`specs/PROJECT_CONSTITUTION.md`](specs/PROJECT_CONSTITUTION.md).

Each skill is documented in [`.claude/skills/README.md`](.claude/skills/README.md).
Without the Claude Code tooling the same phases still apply: write down what
and why before how, get it reviewed, break it into ordered tasks, then
implement against them.

## The architecture model

`architecture/model/` is the canonical ArchiMate model of the system; the
diagrams in [`ARCHITECTURE.md`](ARCHITECTURE.md) are generated from it. If your
change adds or alters a router, service, data object, requirement or bounded
context, update the model YAML in the same PR and run `scripts/model.sh all`.
CI fails when committed diagrams don't match the model. See
[`architecture/model/README.md`](architecture/model/README.md).

## Submitting a pull request

1. Fork the repo (or branch directly if you have write access) and create a
   `feature/**` or `bugfix/**` branch from `develop`.
2. Make your change, with tests. New behaviour needs new tests; bug fixes
   need a regression test that fails before the fix and passes after.
3. Run `bash scripts/pre_commit_checks.sh` while working and
   `bash scripts/pre_push_checks.sh` before opening the PR.
4. Update relevant docs (`README.md`, `ARCHITECTURE.md`, specs, the
   architecture model) in the same PR as the code change — the `docs-uplift`
   agent exists to help catch what's missed, not to replace doing it.
5. Open the PR against `develop` (`main` only takes the release PR — see
   [`RELEASE.md`](RELEASE.md)) using the PR template. Link the issue it closes.
6. A green CI run is required before merge.

## Code style

Follow standard Python conventions; `ruff`, `pyright`, and `mypy` enforce the
specifics (see `pyproject.toml`), and `specs/TECHNICAL.md` covers the rest.
Don't fight the linters — if a rule seems wrong for a specific case, raise it
rather than silently suppressing it.

## Questions

Open an [issue](../../issues) if anything here is unclear — that's useful
signal that this document needs updating.

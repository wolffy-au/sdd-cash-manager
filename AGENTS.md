# Development Guidelines

This file orients agents and people doing **development work on this repo**. If you
only want to understand or run the project, read [`README.md`](README.md) instead.

[`.specify/memory/constitution.md`](.specify/memory/constitution.md) is the head of the
document tree: it holds the core principles and quality gates and points to the deeper
documents. [`specs/PROJECT_CONSTITUTION.md`](specs/PROJECT_CONSTITUTION.md) adds the
domain principles (financial accuracy, data longevity, cross-platform consistency).

The tooling here (devcontainer, pre-commit, Claude agents and skills, the architecture
model pipeline) is ported from
[frictionless-architect](https://github.com/wolffy-au/frictionless-architect); the model
pipeline uses its `modelling-specification` package directly.

## Active Technologies

- Python 3.12 (supported range `>=3.11,<3.13` in `pyproject.toml`; CI tests 3.11 and
  3.12). FastAPI, uvicorn, SQLAlchemy 2, pydantic v2, `python-accounting`, PyJWT,
  `cryptography`.
- SQLite by default (`SDD_CASH_MANAGER_DATABASE_URL`), PostgreSQL supported.
- Tests: `pytest` (+ `pytest-cov`, `pytest-asyncio`, `httpx`), `behave`.
- Web UI (`frontend/`, specs/006-ui-makeover): React 18 + TypeScript, Vite, Tailwind,
  TanStack Query, zustand. Tests: Vitest for units, Playwright (`frontend/tests/ui/`,
  API mocked in `fixtures.ts`) end to end; `npm run test:ui` runs both. Not yet wired
  into CI or the gate scripts.
- Lint / types: `ruff`, `pyright`, `mypy`, `pymarkdownlnt`.
- Architecture model: ArchiMate 3.2 YAML in `architecture/model/`, built with
  frictionless-architect's `modelling-specification` (pyArchimate + PlantUML).

## Project Structure

```text
src/sdd_cash_manager/   # application: api/, services/, models/, schemas/, lib/, core/
tests/                  # unit/, api/, integration/, security/, features/ (behave)
frontend/               # web UI (React + Vite); tests/ui/ holds the Playwright specs
specs/                  # Spec Kit feature specs (NNN-*/) plus PROJECT_*, TECHNICAL, NONFUNCTIONALS
architecture/           # canonical ArchiMate model (model/) + its own Poetry env for the tooling
wiki/                   # generated project wiki (wiki-librarian); edit wiki/sources.yaml only
performance-tests/      # locust + benchmarks
scripts/                # gate, model, audit and DB scripts
.claude/                # tracked agents/ and skills/ (everything else there is local)
.specify/               # Spec Kit: memory/ (constitution) tracked, scaffolding regenerated
```

## Commands

```bash
poetry install --all-groups          # project + every dependency group
poetry run pytest                    # full suite (unit, api, integration, security), 90% gate in CI
poetry run uvicorn src.main:app --reload
bash scripts/pre_commit_checks.sh    # fast gate: lock sync, pymarkdown, ruff, pyright, mypy, tests/unit/
bash scripts/pre_push_checks.sh      # full gate: + layer boundaries, API suite, Snyk, behave, pytest >= 90%, model check
scripts/model.sh all                 # architecture model: build + validate + render diagrams
scripts/model.sh render --check      # fail if committed diagrams are stale (CI runs this)
scripts/refresh_gh_roadmap.sh        # regenerate the gh-roadmap/ model layer from GitHub (needs `gh`; --check, --no-diagrams)
pre-commit run --all-files           # the hook-level checks CI runs
```

**GitHub roadmap layer.** `architecture/model/gh-roadmap/` is generated from GitHub by
`architecture/model/import_gh_roadmap.py`: each milestone becomes a Plateau, each release a
Deliverable, and each issue *with a milestone* a WorkPackage, with sub-issues and blocked-by
links as Aggregation and Triggering. Issues without a milestone are left out. It sits
alongside the hand-authored migration elements. `pre_push_checks.sh` fails when GitHub has
moved on; run `scripts/refresh_gh_roadmap.sh`, review and commit.

**Snyk runs locally only.** CI doesn't run it (scans there exhausted the account's test
quota), but `pre_push_checks.sh` does: open-source scans of the root and `architecture/`
locks plus Snyk Code. It needs a `SNYK_TOKEN`, read from the environment or the gitignored
`.env`, and fails without one.

`scripts/pre_commit_checks.sh` never updates `poetry.lock`; it fails if the lock is out of
sync with `pyproject.toml`. Run `poetry lock` (or `poetry update <pkg>`) deliberately.

## Development guide

### Toolchain

- **Poetry only** for dependency management — never `uv`.
- The architecture-model tooling lives in its **own** Poetry project under
  `architecture/` (own lock and venv; it needs Python >=3.11 and heavy dependencies the
  app must not inherit). Always reach it through `scripts/model.sh`, which points it at
  `architecture/model/`. See [`architecture/model/README.md`](architecture/model/README.md).
- Run app commands through `poetry run …` or `poetry env activate`.

### Git hooks

`.pre-commit-config.yaml`, installed by `.devcontainer/post-create.sh`:

- **pre-commit**: whitespace/YAML/TOML checks, `ruff check --fix`, `pymarkdownlnt fix`,
  and `scripts/model.sh render --check` when `architecture/` changes.
- **commit-msg**: commitizen plus `scripts/check_commit_messages.py` (scopes, length,
  case, mood).
- **pre-push**: pyright, mypy, behave, the full pytest suite.

### The architecture model

`architecture/model/{elements,relationships,views}.yaml` is the canonical description of
the system: motivation (from the constitution, specs and NFRs), strategy, business,
application, technology and implementation & migration. The XML and every diagram under
`architecture/model/diagrams/` are generated. When a change alters something the model
depicts — a router, service, data object, bounded context, requirement or a planned
element landing — update the YAML with the `model-archimate` skill and run
`scripts/model.sh all` in the same PR. CI fails on a stale diagram.

### Known environment quirks

- **drvfs/9p workspace, `chmod`/`chown` → EPERM:** when the devcontainer's workspace is
  bind-mounted off a Windows drive, every file shows as mode `0777` and any
  `chmod`/`chown` under the workspace fails with `Operation not permitted`, including
  chmods tools run internally (git writing `.git/config.lock`, `sed -i` preserving
  permissions, `specify integration upgrade`). The edit itself usually lands; the error
  is from the permission step. **Prefix a genuinely failing command with `sudo`**
  (`sudo -n true` works passwordless). `.devcontainer/post-create.sh` relocates
  `.git/hooks` to the container filesystem so `pre-commit install` works.

### Conventions

- **Conventional Commits**, enforced by commitizen and `scripts/check_commit_messages.py`.
  Use the `commit-message` skill for the ruleset (types and this repo's scopes) and
  `commit-auditor` to check a branch before a PR. Tags are `v$version`; `cz bump` owns
  `CHANGELOG.md` and the tag (`version_provider = "pep621"`).
- **Branching:** `main` and `develop` only change via PR. Work on `feature/**` or
  `bugfix/**` branches off `develop` (spec work: `feature/NNN-short-name`, which Spec Kit
  accepts) and open PRs against `develop`; CI runs on those PRs. Releases go `develop` → `main` through a human-merged PR ([`RELEASE.md`](RELEASE.md)).
- Feature work is spec-driven: `speckit-specify` → `speckit-plan` → `speckit-tasks` →
  `speckit-implement`, against `.specify/memory/constitution.md`.
- Before opening a PR, run the `pr-preflight` skill; after it merges, `pr-wrapup`.

## Skills & Workflows

Available skills are cataloged in [`.claude/skills/README.md`](.claude/skills/README.md).
Invoke each by its directory name (e.g. `speckit-plan`, `model-archimate`).

Subagents are cataloged in [`.claude/agents/README.md`](.claude/agents/README.md)
(`quality-uplift`, `coverage-uplift`, `acceptance-author`, `docs-uplift`,
`refactor-analyst`, `spec-alignment`, `vulnerability-remediator`, `release-runner`,
`commit-auditor`, `wiki-maintenance`). `scripts/*_weekly.sh` run the audit agents on a
cadence; `scripts/register_audit_reminders.ps1` schedules Windows reminders for them.

The end-to-end release procedure lives in [`RELEASE.md`](RELEASE.md).

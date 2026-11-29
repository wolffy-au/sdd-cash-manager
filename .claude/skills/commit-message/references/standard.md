# Commit message standard (internal)

Baseline: **Conventional Commits 1.0.0**. Enforced by commitizen
(`[tool.commitizen]` in `pyproject.toml`, ruleset `cz_conventional_commits`).
This file records the repo-specific choices layered on top.

## Format

```
<type>(<scope>)?<!>?: <description>

<body>

<footers>
```

Only the subject line is mandatory.

## Types

| Type       | Use for                                                        | Bumps |
|------------|---------------------------------------------------------------|-------|
| `feat`     | a new capability, user- or agent-visible                       | minor |
| `fix`      | a bug fix                                                      | patch |
| `docs`     | documentation only (README, ARCHITECTURE, specs prose, wiki)   | –     |
| `style`    | formatting/whitespace, no code-behaviour change                | –     |
| `refactor` | code change that neither fixes a bug nor adds a feature        | –     |
| `perf`     | performance improvement                                        | patch |
| `test`     | adding or correcting tests only                                | –     |
| `build`    | build system, dependencies, packaging, devcontainer            | –     |
| `ci`       | CI config (`.github/`, workflows) and gate/audit scripts under `scripts/`, speed-ups and fixes included | – |
| `chore`    | maintenance that fits nothing above (lockfile pins, cleanup)   | –     |
| `revert`   | reverts a previous commit; body has `Refs: <sha>`              | –     |

> **Agents and skills:** a change to `.claude/agents/` or `.claude/skills/` that
> alters behaviour (new input, step, command or gate) is `feat(agents|skills)` or
> `fix(agents|skills)`. Wording or clarification only is `docs(agents|skills)`.

A `!` before the colon, or a `BREAKING CHANGE:` footer, marks an incompatible
change and forces a major bump regardless of type.

## Scopes

Optional but expected when a change is localised. Lower-case, `[a-z0-9-]+`.
`scripts/check_commit_messages.py` accepts exactly the scopes listed below.
Derived from the scopes already in this repo's history plus its main areas.

**Domain scopes**: the application, by bounded context or layer:

- `api`: FastAPI app and routers (`src/sdd_cash_manager/main.py`, `api/`)
- `accounts`: account management (`AccountService`, account models/schemas)
- `transactions`: transactions, entries, QuickFill, duplicate detection
- `adjustments`: manual balance adjustment (`AdjustmentService`)
- `reconciliation`: reconciliation sessions and the reconcile window back end
- `security`: `lib/auth.py`, `lib/encryption.py`, `lib/security_events.py`, validation
- `db`: database plumbing (`database.py`, `core/config.py`, backup/restore scripts)
- `ui`: the web frontend (`frontend/`)
- `playwright`: the Playwright UI test harness
- `tests`: test-suite infrastructure (fixtures, `conftest.py`, harness changes)

**Area scopes**: cross-cutting parts of the repo:

- `agents`: `.claude/agents/` and `.claude/skills/`
- `skills`: a single skill when `agents` is too broad
- `devcontainer`: `.devcontainer/`
- `speckit`: Spec Kit integration, `.specify/`
- `specs`: feature specs under `specs/`
- `architecture`: `ARCHITECTURE.md` and structural decisions
- `model`: the ArchiMate model pipeline (`architecture/`: the model YAML,
  generated XML and diagrams, and its tooling env)
- `wiki`: the generated `wiki/` (content produced by the `wiki-librarian` skill)
- `ci`: workflows and release/versioning plumbing
- `scripts`: gate and audit scripts under `scripts/`
- `perf`: `performance-tests/` (locust, benchmarks)
- `deps`: dependency bumps (`chore(deps):`, `build(deps):`)
- `deps-dev`: development-only dependency bumps (Dependabot's default)

Omit the scope for genuinely repo-wide changes. Add a new area scope to this list
in the same commit that first needs it.

## Subject rules

- imperative mood: "add", "fix", "remove" — not "added" / "adds"
- lower-case first word (after the colon)
- no trailing period
- ≤ 72 characters including the `type(scope):` prefix
- describe the change, not the file touched ("prevent duplicate scope" not
  "edit validator.py")

## Body

- required only when the reason for the change is not evident from the diff
- blank line between subject and body
- wrap at 72 columns
- explain *why* and any non-obvious *how*; the diff already shows *what*

## Footers

- `BREAKING CHANGE: <description + migration path>` — mandatory prose for any
  `!`-marked commit
- `Refs: #<n>`, `Closes: #<n>`, `Fixes: #<n>` — issue links
- `Co-Authored-By:` and `Claude-Session:` / harness trailers — keep as appended
- `Revert: <sha>` on `revert` commits

## Tags & versioning

- release tags are `v$version` (`tag_format = "v$version"`), PEP 440 /
  `poetry-dynamic-versioning`, semver style
- `cz bump` reads the log since the last tag, applies the bump implied by the
  types above, and updates the changelog (`update_changelog_on_bump = true`);
  its own `bump: version <A> → <B>` commit is tool-generated and exempt from
  the type list, like `Merge` commits
- never hand-edit the changelog or move a `v*` tag

## Tooling

```bash
poetry run cz check --message "<msg>"             # lint one message
poetry run cz check --rev-range <base>..HEAD      # lint a range
poetry run cz commit                              # interactive prompt
poetry run python scripts/check_commit_messages.py --range develop..HEAD   # scopes, length, case, body wrap
```

`scripts/check_commit_messages.py` reads the scope list from this file.
It runs as a `commit-msg` hook (`.pre-commit-config.yaml`); it applies a heuristic
imperative-mood check (first-word `-ed`/`-ing`/`-s` endings and a short noun list), and the
`commit-auditor` agent covers body quality and the borderline mood calls the heuristic misses.
Body lines over 72 columns fail in the hook but
are only warned about over a range (trailers, indented code and bare URLs are exempt).

commitizen is declared in the `dev` dependency group (`poetry install --with dev`).
If `poetry run cz` does not work, fall back to the regex/checklist in the
`commit-message` skill.

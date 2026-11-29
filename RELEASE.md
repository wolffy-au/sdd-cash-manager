# Release Process

How to cut a release of `sdd-cash-manager`, end to end. Adapted from
frictionless-architect's release process to this repo's tooling (`commitizen`,
`.github/workflows/ci.yml`, `scripts/pre_push_checks.sh`). The `release-runner` agent
executes this document step by step.

## Versioning model

- **The version lives in `pyproject.toml`** (`[project] version`), and `commitizen`
  owns it: `[tool.commitizen]` has `version_provider = "pep621"`,
  `tag_format = "v$version"`, `update_changelog_on_bump = true`. Never hand-edit the
  version, `CHANGELOG.md` or a `v*` tag.
- **Bump size** is computed from the Conventional Commit history since the last tag
  (`fix:` → patch, `feat:` → minor, `feat!:` / `BREAKING CHANGE:` → major).
- `cz bump` writes the new version into `pyproject.toml`, updates `CHANGELOG.md`, makes
  a bump commit and a tag. The tag it creates sits on `develop`, so it is deleted and
  re-created on `main` after the PR merge (§5, §8).

## Branch model

- Feature work on `feature/**`, fixes on `bugfix/**`, both branched from `develop`; CI
  runs on their PRs against `develop`.
- **Release via a `develop` → `main` PR.** `main` only changes via PR and a **human**
  reviews and merges it. Tags are created on `main`, after that merge.

## Keeping releases fast

Release day should only **verify** a clean state, never **produce** one.

- **Run the maintenance agents continuously on `develop`, not at release time.**
  `scripts/*_weekly.sh` run `quality-uplift`, `vulnerability-remediator`,
  `docs-uplift`, `spec-alignment`, `refactor-analyst`, `commit-auditor` and
  `wiki-maintenance` on a weekly cadence (`scripts/register_audit_reminders.ps1`
  schedules reminders), so §2–§4 below should be a quick read of already-green status.
- **The session driving the release dispatches agents, not `release-runner`.** It has no
  `Agent` tool, so it stops and hands back the agents it needs, including
  `commit-auditor` at preflight. The session runs them and resumes it with the results.
- **If §2–§4 do find something**, dispatch the independent agents **in parallel**:
  `quality-uplift` + `vulnerability-remediator` are independent of each other and of
  `docs-uplift` + `spec-alignment`.
- **The full quality gate (§6) runs exactly once, last**, after the doc/spec refresh
  (§4) and the version bump (§5), so it validates the exact commit that is pushed and
  tagged. The pre-push hook then re-checks an unchanged tree on `git push`.
- **A release that needed remediation is a signal to fix the schedule**, not the new
  normal.

## Preconditions

- Working tree clean, no untracked files that belong in the release.
- On `develop`, up to date with `origin/develop`.
- Every commit since the last tag follows Conventional Commits — verify with the
  `commit-auditor` agent first.
- CI is green on `develop`.

## Steps

### 1. Sync `develop` with `main`

```bash
git fetch origin
git checkout develop && git pull --ff-only origin develop
git merge --ff-only origin/main
```

This must be a fast-forward. If it isn't — `main` picked up hotfix commits `develop`
doesn't have — stop. Rebase `develop` onto `main` and force-push `develop` yourself
before triggering the release agent; it never force-pushes. Never merge or
fast-forward `main` locally.

### 2. SonarCloud — no open issues

CI already ran the scan on the last push. Confirm nothing is `OPEN`
(`specs/TECHNICAL.md` → "SonarCloud Remediation Workflow"). The project is public, so
no token is needed:

```bash
curl -s "https://sonarcloud.io/api/issues/search?componentKeys=wolffy-au_sdd-cash-manager&branch=main&statuses=OPEN&ps=50"
```

If it finds something, finish the step 3 check before dispatching `quality-uplift`, so
both remediators go out in parallel.

### 3. Security — no unresolved high/critical vulnerabilities

```bash
snyk test --package-manager=poetry --severity-threshold=high --org=wolffy-au
(cd architecture && snyk test --package-manager=poetry --severity-threshold=high --org=wolffy-au --file=poetry.lock)
gh api repos/wolffy-au/sdd-cash-manager/dependabot/alerts --paginate -X GET -f state=open
gh api repos/wolffy-au/sdd-cash-manager/code-scanning/alerts --paginate -X GET -f state=open
```

If not clean, dispatch `vulnerability-remediator` alongside `quality-uplift`.

### 4. Refresh documentation, specs and the architecture model

- `docs-uplift`: docstrings, README/quickstarts, `AGENTS.md`, `ARCHITECTURE.md`, and the
  architecture model plus its generated diagrams.
- `spec-alignment`: spec-vs-code-vs-model gap check (report only — action material
  findings). Clear any `status: planned` from model elements that have since shipped.
- `wiki-librarian` on any stale topics (`wiki-maintenance` reports which).

Commit any regenerated artefacts:

```bash
scripts/model.sh render --check
git status --porcelain
git add -A && git commit -m "docs: refresh docs, model and specs pre-release"
```

### 5. Bump the version and update the changelog (on `develop`)

```bash
poetry run cz bump --dry-run     # confirm the computed version
poetry run cz bump               # pyproject.toml version, CHANGELOG.md, bump commit, tag v<X.Y.Z>
git tag -d v<X.Y.Z>              # drop the develop-side tag; it is re-created on main (§8)
```

Review the generated `CHANGELOG.md` entry first.

### 6. Run the full quality gate

```bash
bash scripts/pre_push_checks.sh
```

Run this once, here, after §4 and §5. It runs `scripts/pre_commit_checks.sh` (lock
sync, pymarkdown, ruff, pyright, mypy, unit tests), the layer-boundary check, the API
suite, `behave`, the full `pytest` suite against the 90% coverage gate, and
`scripts/model.sh render --check`. Must pass clean. Dependency bumps are deliberate (`poetry update`, see
`vulnerability-remediator`); the gate only checks that `poetry.lock` is in sync.

### 7. Open the `develop` → `main` PR (human merge gate)

```bash
git push origin develop          # fast-forward only, never force
gh pr create --base main --head develop    # or update the existing PR
```

Wait until every check is resolved and green (test matrix, architecture model, CodeQL,
SonarCloud quality gate), then **stop**. A human reviews the PR and merges it
using a merge commit (not squash or rebase, so the bump commit stays reachable from
`main`). Never `gh pr merge`, merge locally, or push to `main`.

Snyk is not a PR check; it runs locally in §3 and §6 (`pre_push_checks.sh`). If those
scans fail on account quota ("Code test limit reached", "used your limit of private
tests") rather than on findings, the human decides whether to accept that.

### 8. Tag `main` after the merge

```bash
gh pr view --json state,mergedAt   # must be MERGED
git fetch origin
git tag -a v<X.Y.Z> -m "bump: version <A> → <X.Y.Z>" origin/main
git tag -l 'v*' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$'   # confirm the name
git merge-base --is-ancestor v<X.Y.Z> origin/main && echo ok
git push origin v<X.Y.Z>         # push only the tag
```

### 9. Create the GitHub release

Draft notes from the `CHANGELOG.md` entry (subject plus a summary of the commits since
the last tag), then:

```bash
gh release create v<X.Y.Z> --verify-tag --title "v<X.Y.Z>" --notes "<release notes>"
```

### 10. Merge `main` back into `develop`

```bash
git checkout develop && git pull --ff-only origin develop
git merge --ff-only origin/main   # or a plain merge if develop moved on
git push origin develop
```

## Not yet configured

**Package publishing.** There is no release workflow or PyPI project; the MVP is a
locally run application (`specs/PROJECT_SPECIFICATION.md`). Releases stop after step 9
(tag + GitHub release, no artifact upload). frictionless-architect's `RELEASE.md` has a
ready-made trusted-publisher workflow to adapt if that changes.

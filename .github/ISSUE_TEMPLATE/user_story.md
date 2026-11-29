---
name: User story
about: File a dev-workflow issue with acceptance criteria and work items
title: ''
labels: ''
assignees: ''

---

## Summary

A clear and concise one- or two-sentence description of what is changing. Link related commits/specs. Ex. Let the account holder close a reconciliation session with a non-zero difference after confirming an explanation.

## Why

The motivation — a problem being fixed, a standard being followed, a spec being implemented. Ex. Statement fees sometimes post after the statement date, so a session can't reach $0.00 and the account holder has no way to finish it. Delete this section if the Summary already covers it.

## What changed / approach

Concrete bullets of the actual change (structure, files, config, schema). Fine to leave as an outline while work is in progress; fill in fully once done. Ex.
- New `close_with_difference` transition on `ReconciliationSession`, guarded by an explanation field.
- `specs/005-add-reconcile-window/` and `architecture/model/` updated to match.

## Work items

A checklist of concrete steps, in the order they'll be done. Mark any already-staged/committed steps `[x]`. Delete this section if the issue is filed after the fact (i.e. "What changed" above already covers it).

- [ ] Ex. Write the failing service and API tests for the new transition
- [ ] Implement the transition and its validation
- [ ] Update the spec and the architecture model

## Acceptance criteria

Each item should be objectively verifiable — an exact command plus its expected output/exit code/count, a grep that returns nothing, a specific file/state that must exist. Prefer criteria a reviewer (or CI) can check without re-deriving intent.

- [ ] Ex. `poetry run pytest tests/api/test_reconciliation.py` passes, including a case closing at a non-zero difference.
- [ ] `bash scripts/pre_commit_checks.sh` passes.

## Verification (this work)

Fill in once done: which of the above commands/checks were actually run, and their result. Ex.
- `bash scripts/pre_push_checks.sh`: lint/pyright/mypy/tests all green.

Delete this section while still in progress.

## Roadmap

The architecture model's roadmap is imported from GitHub (`scripts/refresh_gh_roadmap.sh`). It only picks up an issue with a milestone, and reads its parent and "blocked by" links. Set these in the issue's sidebar:

- [ ] Milestone set (without one, the issue isn't on the roadmap)
- [ ] Parent issue linked, if this is part of a larger issue (shown as a sub-issue)
- [ ] "Blocked by" links added for any issue that must land first

## Follow-ups (not in this branch)

Anything explicitly deferred, so it isn't silently dropped. Ex. The web workspace doesn't show the explanation yet. Delete if none.

Branch: `<branch-name>`

Claude Code session link, if applicable: https://claude.ai/code/session_...

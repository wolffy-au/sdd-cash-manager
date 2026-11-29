#!/bin/bash
# Weekly run of the vulnerability-remediator agent (.claude/agents/vulnerability-remediator.md).
# By default: an interactive session in worktree ../<repo>-vuln-audit on bugfix/vuln-remediation-<date> (opened in
# Herdr when run inside it), with its own Poetry venv and the main checkout's .env linked in for Snyk. The
# agent gathers the advisories, asks which to remediate, then bumps/patches those, runs the full gate and commits.
# --report-only: the unattended advisory table in .cache/vuln-audit/<date>.md; bumps no dependency, edits no lock file,
# opens no PR. It runs in the CURRENT checkout, not a temp worktree: the scanners need the Poetry venv and gh/Snyk auth.
#
# Usage: scripts/vuln_audit_weekly.sh [--report-only]

set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/_agent_report.sh"
agent_parse_flags "$@"; set -- "${AGENT_ARGS[@]+"${AGENT_ARGS[@]}"}"

AGENT=vulnerability-remediator
OUT_NAME=vuln-audit
MODE=root
BRANCH="bugfix/vuln-remediation-$(date +%F)"
SETUP="venv secrets"
FIX_TASK="Follow your Steps 3-5 (remediate, run the full gate and re-scan, commit) for the chosen advisories; \
never force a major bump without asking me."
TOOLS="Read,Grep,Glob,Bash(gh api repos/*/dependabot/alerts*),Bash(poetry run pip-audit:*),Bash(poetry run snyk --version),Bash(poetry run snyk test:*),Bash(poetry run snyk code test:*),Bash(poetry show:*),Bash(poetry check:*),Bash(git log:*),Bash(git -C * log:*)"
# pip-audit would audit whatever is installed in the venv. Instead export the lock's pinned deps to a file and audit
# that (the agent may not create files itself). Exports never touch the venv. The architecture/ tooling env (its own
# lock, frictionless-architect's modelling-specification) is a dev tool and is audited separately for awareness.
agent_workdir
ROOT_REQS=".cache/$OUT_NAME/root-requirements.txt"
ARCH_REQS=".cache/$OUT_NAME/architecture-requirements.txt"
agent_cleanup_on_exit "$ROOT_REQS" "$ARCH_REQS"
poetry export -f requirements.txt --without-hashes --all-groups > "$ROOT_REQS" \
  || agent_fail "could not export poetry.lock (is poetry-plugin-export installed?)"
poetry -C architecture export -f requirements.txt --without-hashes > "$ARCH_REQS" \
  || agent_fail "could not export architecture/poetry.lock"

TASK="Follow your Steps 2-3 only: skip Steps 1 and 4-9. Gather advisories from every scanner that is available; \
if one is unavailable, say so in the report rather than failing. Cover BOTH dependency sets: the application \
(pyproject.toml, poetry.lock) and the architecture-model tooling (architecture/pyproject.toml, architecture/poetry.lock; \
a dev-only tool env, so rank its findings below the application's). \
$AGENT_BASH_RULE \
Run these, one call each: 'gh api repos/{owner}/{repo}/dependabot/alerts --paginate -X GET -f state=open' (without --paginate \
it silently truncates to the first page of 30, mixing open and fixed alerts; without -X GET, passing -f switches gh api to POST \
and 404s); 'poetry run pip-audit -r $ROOT_REQS --no-deps --disable-pip' (application); \
'poetry run pip-audit -r $ARCH_REQS --no-deps --disable-pip' (architecture/); 'poetry run snyk --version'; then, if snyk is \
present, 'poetry run snyk test --package-manager=poetry --include-ignores' (application) and \
'poetry run snyk code test --include-ignores' (first-party code). Open findings are the vulnerabilities; list every ignored \
finding separately with its ID, package/file, severity and ignore reason and expiry, so the ignores can be reviewed. If a \
'.snyk' policy file exists, Read it for ignore reasons and expiries (flag any expiring within 14 days or already expired); \
otherwise say ignores are Snyk-UI-managed and 'not shown'. Known, expected caveat: pip-audit skips the git-sourced \
frictionless-architect packages in architecture/ (modelling-specification and its siblings are not on PyPI), so note it \
in one line without treating it as a gap. Report which dependency set and scanner each finding came from. Do not read .env, \
run poetry add/lock/update, or install anything. Instead of remediating, give the Output advisory table (advisory ID | \
package/file | severity | current -> fixed | recommended action) plus the unresolved list, under '## Findings'."

agent_run

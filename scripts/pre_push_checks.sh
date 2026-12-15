#!/bin/bash

set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

run_quiet() {
    echo "."
    local label="$1"; shift
    local output
    output=$("$@" 2>&1) || {
        echo "❌ $label failed:"
        echo "$output"
        exit 1
    }
}

run_quiet "pre-commit checks"    poetry run scripts/pre_commit_checks.sh
run_quiet "layer boundaries"      python scripts/check_layer_boundaries.py
run_quiet "api tests" poetry run scripts/run_api_tests.sh

# Frontend UI harness (Vitest + Playwright). node_modules is a named Docker
# volume in the devcontainer (not the drvfs-mounted workspace), so `npm`
# writes to the container filesystem and `install --with-deps` can chmod.
if [ -f frontend/package.json ]; then
    run_quiet "frontend: npm ci" bash -c 'cd frontend && npm ci'
    run_quiet "frontend: playwright install" bash -c 'cd frontend && node ./node_modules/playwright/cli.js install --with-deps chromium'
    run_quiet "frontend: test:ui (vitest + playwright)" bash -c 'cd frontend && npm run test:ui'
fi

# --- Code Quality Checks ---
# poetry run pysonar --sonar-token=<token> --exclude .git || true

# --- Security Checks ---
# Snyk runs here, not in CI: CI scans exhaust the account's test quota.
# SNYK_TOKEN lives in the gitignored .env; load it if not already exported.
echo "."
if [ -z "${SNYK_TOKEN:-}" ] && [ -f .env ]; then
    SNYK_TOKEN="$(grep -m1 '^SNYK_TOKEN=' .env | cut -d= -f2- | tr -d "\"'")"
    export SNYK_TOKEN
fi
: "${SNYK_TOKEN:?SNYK_TOKEN must be set (environment or .env) to run the Snyk scans}"
run_quiet "snyk auth" snyk auth "$SNYK_TOKEN"

# The three scans are independent, so run them in parallel; snyk code test is
# the long pole. architecture/ has its own lock, and `snyk test` scans one
# project per directory (Snyk Code already walks the whole repo).
mkdir -p build
SNYK_ARGS=(--package-manager=poetry --severity-threshold=high --org=wolffy-au)
pids=(); logs=(); labels=()
snyk test "${SNYK_ARGS[@]}" > build/snyk-test-root.log 2>&1 &
pids+=("$!"); logs+=("build/snyk-test-root.log"); labels+=("snyk open-source (root)")
(cd architecture && snyk test "${SNYK_ARGS[@]}" --file=poetry.lock) > build/snyk-test-architecture.log 2>&1 &
pids+=("$!"); logs+=("build/snyk-test-architecture.log"); labels+=("snyk open-source (architecture/)")
snyk code test "${SNYK_ARGS[@]}" --include-ignores > build/snyk-code-test.log 2>&1 &
pids+=("$!"); logs+=("build/snyk-code-test.log"); labels+=("snyk code")

snyk_status=0
for i in "${!pids[@]}"; do
    if ! wait "${pids[$i]}"; then
        echo "❌ ${labels[$i]} failed:"
        cat "${logs[$i]}"
        snyk_status=1
    fi
done
if [[ $snyk_status -ne 0 ]]; then
    exit 1
fi

run_quiet "behave"                  poetry run behave

# Full suite (unit, integration, security, api) against the 90% gate, as CI runs it.
run_quiet "pytest (coverage >= 90%)" poetry run pytest --cov-fail-under=90
run_quiet "architecture model"       scripts/model.sh render --check
# Fails if GitHub milestones/issues/releases have moved on since the last import;
# fix with scripts/refresh_gh_roadmap.sh, review and commit.
run_quiet "gh roadmap layer"         scripts/refresh_gh_roadmap.sh --check

echo "✅ Pre-push checks completed."
exit 0

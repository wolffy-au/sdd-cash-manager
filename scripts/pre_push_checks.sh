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

# --- Code Quality Checks ---
# poetry run pysonar --sonar-token=<token> --exclude .git || true

# --- Security Checks ---
# poetry run snyk test --package-manager=poetry || true

run_quiet "behave"                  poetry run behave

# Full suite (unit, integration, security, api) against the 90% gate, as CI runs it.
run_quiet "pytest (coverage >= 90%)" poetry run pytest --cov-fail-under=90
run_quiet "architecture model"       scripts/model.sh render --check

echo "✅ Pre-push checks completed."
exit 0

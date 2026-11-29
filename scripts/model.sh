#!/bin/bash
# Build, render and validate the architecture model in architecture/model/.
#
# The logic lives in frictionless-architect's modelling-specification
# package, installed into its own Poetry env under architecture/ (see
# architecture/pyproject.toml). This script points that package at this repo's
# model and forwards the subcommand:
#
#   scripts/model.sh build                 # YAML -> sdd-cash-manager.xml (+ validate)
#   scripts/model.sh render [--check] [--no-svg]
#   scripts/model.sh validate [MODEL.xml] [--json]
#   scripts/model.sh check-derived         # flag explicit relationships a chain already implies
#   scripts/model.sh viewpoints list|show <slug>
#   scripts/model.sh all                   # build + render (the usual edit loop)
#
# First run installs the env (poetry install in architecture/).

set -euo pipefail

export PATH="$HOME/.local/bin:$PATH"
unset VIRTUAL_ENV

root="$(git rev-parse --show-toplevel)"
tools="$root/architecture"
model_dir="$tools/model"

export FRICTIONLESS_MODEL_DIR="$model_dir"
export FRICTIONLESS_MODEL_NAME="sdd-cash-manager"
export FRICTIONLESS_C4_SYSTEM="SDD Cash Manager"

run() {
    poetry run --directory "$tools" "$@"
}

if ! poetry env info --directory "$tools" --path >/dev/null 2>&1 \
    || ! run python -c "import modelling_specification" >/dev/null 2>&1; then
    echo "Installing architecture tooling (first run)..." >&2
    poetry install --directory "$tools" --no-interaction >&2
fi

cmd="${1:-}"
shift || true

case "$cmd" in
    build | render)
        run python -m modelling_specification.cli "$cmd" "$@"
        ;;
    validate)
        if [[ $# -eq 0 || "$1" == --* ]]; then
            set -- "$model_dir/$FRICTIONLESS_MODEL_NAME.xml" "$@"
        fi
        run python -m modelling_specification.cli validate "$@"
        ;;
    check-derived)
        run python "$root/.claude/skills/model-archimate/scripts/check_derived.py" "$@"
        ;;
    viewpoints)
        run python "$root/.claude/skills/model-archimate/scripts/viewpoints.py" "$@"
        ;;
    all)
        run python -m modelling_specification.cli build
        run python -m modelling_specification.cli render "$@"
        ;;
    *)
        sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'
        exit 2
        ;;
esac

#!/bin/bash
# Refresh the generated GitHub roadmap layer (architecture/model/gh-roadmap/): import
# milestones, releases and milestoned issues from GitHub, rebuild the model XML and
# re-render the diagrams, then show what changed for review. Needs an authenticated `gh`.
# Writes nothing if GitHub is unreachable (importer exit 2). Review and commit yourself.
# Ported from frictionless-architect's scripts/refresh_gh_roadmap.sh.
#
# Usage: scripts/refresh_gh_roadmap.sh [--check] [--no-diagrams]
#   --check        only report whether the layer is stale (exit 1 if so); change nothing
#   --no-diagrams  rebuild the XML but skip re-rendering diagrams

set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

CHECK=0
DIAGRAMS=1
for arg in "$@"; do
  case "$arg" in
    --check) CHECK=1 ;;
    --no-diagrams) DIAGRAMS=0 ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done

# The importer needs only pyyaml and gh; run it in the architecture/ env, where the
# rest of the model tooling lives.
IMPORT=(poetry run --directory architecture python "$PWD/architecture/model/import_gh_roadmap.py")

if [ "$CHECK" -eq 1 ]; then
  exec "${IMPORT[@]}" --check
fi

"${IMPORT[@]}"
scripts/model.sh build
if [ "$DIAGRAMS" -eq 1 ]; then
  scripts/model.sh render
fi

echo
echo "Changes to review (nothing is committed):"
git --no-pager status --short -- architecture/model

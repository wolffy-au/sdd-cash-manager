#!/bin/bash

# Exit immediately on error, treat unset variables as an error, and fail if any command in a pipeline fails.
set -euo pipefail

# postStartCommand normally sets this, but that runs *after* postCreateCommand
# (this script) on first boot, and this script shells out to git below (hook
# relocation, pre-commit install) before postStartCommand ever runs. On a
# 9p/drvfs-mounted workspace, git's ownership check fails without it:
#   fatal: detected dubious ownership in repository at '...'
# Belt-and-suspenders: postStartCommand still sets it too, for later shells.
git config --global --replace-all --fixed-value safe.directory "$(pwd)" "$(pwd)"

# Claude Code's `isolation: "worktree"` creates a fresh git worktree per agent
# invocation under .claude/worktrees/<random-name>, owned by root rather than
# this container's user, which trips the same dubious-ownership check above —
# but each one has a different, unpredictable name, so a single safe.directory
# entry can't name them all ahead of time. git's safe.directory does accept a
# trailing `*` as a path-prefix wildcard (verified: it matches directories
# created after this config is set, not just ones that already existed), so
# one entry for the whole subtree covers every worktree a session creates,
# without trusting every repository on the machine the way the bare `*` value
# (safe.directory = all directories) would.
git config --global --replace-all --fixed-value safe.directory "$(pwd)/.claude/worktrees/*" "$(pwd)/.claude/worktrees/*"

readonly DONE_MSG="✅ Done"

# Function to run a command and show logs only on error
run_command() {
    local command_to_run="$*"
    local output
    local exit_code

    # Capture all output (stdout and stderr)
    output=$(eval "$command_to_run" 2>&1) || exit_code=$?
    exit_code=${exit_code:-0}

    if [[ $exit_code -ne 0 ]]; then
        echo -e "\033[0;31m[ERROR] Command failed (Exit Code $exit_code): $command_to_run\033[0m" >&2
        echo -e "\033[0;31m$output\033[0m" >&2

        exit $exit_code
    fi
}

# Prints the tag_name of a GitHub repo's latest release, or nothing if it
# can't be resolved. jq reads the whole response: `grep -m1` exits at the first
# match and closes the pipe while curl is still writing a large release body,
# so curl fails with (23) "Failure writing output" and pipefail fails the lookup.
github_latest_release_tag() {
    local repo="$1"   # e.g. github/spec-kit
    curl -fsSL --proto "=https" --proto-redir "=https" "https://api.github.com/repos/${repo}/releases/latest" \
        | jq -er '.tag_name'
}

# Installing UV (Python package manager)
echo -e "\n🐍 Installing UV - Python Package Manager..."
run_command "pip install uv"
echo "$DONE_MSG"

# Installing Poetry (Python package manager)
echo -e "\n🐍 Installing Poetry - Python Package Manager..."
run_command "pip install poetry"
# Poetry 2.x dropped `export` as a built-in; scripts/vuln_audit_weekly.sh exports
# the locks to requirements files for pip-audit.
run_command "pip install poetry-plugin-export"
echo "$DONE_MSG"

# Installing CLI-based AI Agents

echo -e "\n🤖 Installing Copilot CLI..."
run_command "npm install -g @github/copilot@latest"
echo "$DONE_MSG"

echo -e "\n🤖 Installing Claude CLI..."
run_command "curl -fsSL https://claude.ai/install.sh | bash"
echo "$DONE_MSG"

echo -e "\n🤖 Installing herdr..."
run_command "curl -fsSL https://herdr.dev/install.sh | sh"
echo "$DONE_MSG"

echo -e "\n🤖 Installing Specify CLI (latest release)..."
SPEC_KIT_TAG=$(github_latest_release_tag "github/spec-kit") || SPEC_KIT_TAG=""
if [[ -z "$SPEC_KIT_TAG" ]]; then
    echo "⚠️  Could not resolve latest spec-kit release — falling back to main"
    run_command "uv tool install --force specify-cli --from git+https://github.com/github/spec-kit.git"
else
    run_command "uv tool install --force specify-cli --from git+https://github.com/github/spec-kit.git@${SPEC_KIT_TAG}"
fi
echo "$DONE_MSG"

# ── Spec Kit scaffolding: regenerate to match the installed CLI ──────────────
# .specify/{templates,scripts,integrations} and .claude/skills/speckit-* are
# git-ignored and rebuilt here. .specify/speckit.lock (tracked) pins the version;
# if a rebuild changes it, the working tree goes dirty so the bump gets reviewed
# and committed. .specify/memory/ is hand-owned and never touched.
echo -e "\n🧩 Regenerating Spec Kit scaffolding..."
export PATH="$HOME/.local/bin:$PATH"
# postCreateCommand runs from the workspace folder.
WORKSPACE_DIR="$(pwd)"
SPECKIT_MANIFEST="$WORKSPACE_DIR/.specify/integrations/speckit.manifest.json"
LOCK_FILE="$WORKSPACE_DIR/.specify/speckit.lock"

# `specify integration upgrade`/`init` writes managed files atomically:
# tempfile → chmod → rename. The chmod raises EPERM on 9p/drvfs bind mounts
# (repo hosted on a Windows drive), which aborts the install and leaves the
# git-ignored scaffolding incomplete — skills such as speckit-tasks then call
# scripts that were never written. Backfill any file listed in
# speckit.manifest.json but missing on disk, straight from the installed CLI's
# bundled assets with a plain cp (no chmod; drvfs files are already 0777).
speckit_backfill_missing() {
    local manifest="$1"
    [[ -f "$manifest" ]] || return 0

    local core_pack
    core_pack=$(find "$(uv tool dir 2>/dev/null)/specify-cli" -type d -name core_pack 2>/dev/null | head -1)
    if [[ -z "$core_pack" ]]; then
        echo "⚠️  specify core_pack not found — cannot backfill missing managed files."
        return 0
    fi

    local rel dst src base backfilled=0
    while IFS= read -r rel; do
        [[ -n "$rel" ]] || continue
        dst="$WORKSPACE_DIR/$rel"
        [[ -e "$dst" ]] && continue

        mkdir -p "$(dirname "$dst")"
        if [[ "$rel" == ".specify/.gitignore" ]]; then
            # Generated by the CLI from a string constant, not shipped as a file.
            cat > "$dst" <<'GITIGNORE'
# Machine-local Spec Kit state — not meant to be shared.
# Managed by the Specify CLI; safe to edit (your changes are preserved on refresh).

# Local pointer to the current feature directory. Rewritten every time you
# switch features, so it is per-checkout state rather than something to share.
feature.json

# Per-machine extension config overrides.
extensions/*/local-config.yml
GITIGNORE
            echo "   ↳ recreated $rel"
            backfilled=1
            continue
        fi

        base=$(basename "$rel")
        src=$(find "$core_pack" -type f -name "$base" | head -1)
        if [[ -n "$src" ]]; then
            cp "$src" "$dst"
            echo "   ↳ restored $rel from bundled CLI assets"
            backfilled=1
        else
            echo "⚠️  no bundled source for $rel — skill flows using it may break."
        fi
    done < <(jq -r '.files | keys[]' "$manifest" 2>/dev/null)

    [[ "$backfilled" -eq 1 ]] \
        && echo "ℹ️  Backfilled managed Spec Kit files the upgrade could not write (see EPERM note above)."
    return 0
}

LOCKED_VERSION=$(jq -r '.speckit_version // "none"' "$LOCK_FILE" 2>/dev/null || echo "none")

# Guard the hand-owned governance files against any tooling side effects.
# rm first: `cp -r src dst` copies INTO dst instead of overwriting it when dst
# already exists (e.g. a re-run in the same container, /tmp not cleared),
# which would nest a stray .specify/memory/memory/ on restore below.
rm -rf /tmp/speckit-memory.bak
cp -r "$WORKSPACE_DIR/.specify/memory" /tmp/speckit-memory.bak 2>/dev/null || true

if [[ -f "$SPECKIT_MANIFEST" ]]; then
    # Existing scaffolding present → diff-aware upgrade (blocks on modified managed files).
    #
    # Targets "claude" — the native Claude Code integration writes the
    # speckit-* skills straight into .claude/skills/speckit-*, which
    # .gitignore re-ignores (see the .claude/ block there); the repo's own
    # tracked skills/agents live alongside them in .claude/skills/ and
    # .claude/agents/ and are untouched, since claude.manifest.json only
    # lists the speckit-* paths it owns. `upgrade` refreshes the current
    # integration in place, but still writes .specify/integrations/*.json
    # via the same atomic tempfile → chmod → rename path that trips the
    # drvfs EPERM (see the note below) — `sudo` sidesteps the UID-mapping
    # check that causes it. If a run is ever interrupted mid-write, restore
    # with:
    #   git checkout -- .claude/skills/ .claude/agents/ .specify/integration.json .specify/integrations/claude.manifest.json
    sudo env PATH="$PATH" HOME="$HOME" specify integration upgrade claude --script sh --force \
        || echo "⚠️  'specify integration upgrade' did not complete cleanly — run 'specify integration status'."
else
    # Fresh clone (scaffolding is git-ignored and absent) → scaffold from bundled assets.
    # sudo for the same reason as the upgrade branch above (drvfs chmod EPERM).
    sudo env PATH="$PATH" HOME="$HOME" specify init --here --force --non-interactive --ignore-agent-tools \
        --integration claude \
        || echo "⚠️  'specify init' did not complete cleanly."
fi

# Restore the governance files if anything changed them.
if [[ -d /tmp/speckit-memory.bak ]] && ! diff -rq /tmp/speckit-memory.bak "$WORKSPACE_DIR/.specify/memory" >/dev/null 2>&1; then
    cp -rf /tmp/speckit-memory.bak/. "$WORKSPACE_DIR/.specify/memory/"
    echo "ℹ️  Restored hand-owned .specify/memory/ (tooling had modified it)."
fi

# Backfill anything the upgrade/init could not write (no-op when complete).
speckit_backfill_missing "$SPECKIT_MANIFEST"

NEW_VERSION=$(jq -r '.version // "none"' "$SPECKIT_MANIFEST" 2>/dev/null || echo "none")

if [[ "$NEW_VERSION" != "none" && "$NEW_VERSION" != "$LOCKED_VERSION" ]]; then
    jq --arg v "$NEW_VERSION" '.speckit_version = $v' "$LOCK_FILE" > "$LOCK_FILE.tmp" \
        && mv "$LOCK_FILE.tmp" "$LOCK_FILE"
    echo ""
    echo "════════════════════════════════════════════════════════════════════════"
    echo " ⚠️  Spec Kit version changed: ${LOCKED_VERSION} → ${NEW_VERSION}"
    echo "     .specify/speckit.lock has been bumped. Review the regenerated"
    echo "     scaffolding and skills, then commit the lock change."
    echo "════════════════════════════════════════════════════════════════════════"
    if [[ -n "${CI:-}" ]]; then
        echo "CI: exiting non-zero so the version bump is reviewed deliberately."
        exit 1
    fi
fi
echo "$DONE_MSG"

# Installing PlantUML
echo -e "\n🌱 Installing PlantUML..."
run_command "sudo apt-get update"
run_command "sudo apt-get install -y plantuml"
run_command "sudo curl -L https://github.com/plantuml/plantuml/releases/latest/download/plantuml.jar -o /usr/share/plantuml/plantuml.jar"
echo "$DONE_MSG"

if [[ -f "$WORKSPACE_DIR/frontend/package.json" ]]; then
    # frontend/node_modules is a named Docker volume (see "mounts" in
    # devcontainer.json), so npm writes to the container's filesystem rather
    # than crawling over 9p/drvfs. A symlink to ~/.cache doesn't work: npm
    # replaces a symlinked node_modules with a real directory.
    # Not wrapped in run_command: npm and Playwright show download progress,
    # which run_command would swallow, making a slow download look like a hang.
    echo -e "\n🌐 Installing frontend dependencies and Playwright browser..."
    (
        cd "$WORKSPACE_DIR/frontend"
        npm config set bin-links false
        # --ignore-scripts: no lifecycle script here needs to run — esbuild's
        # prebuilt binary resolves via optionalDependencies, and Playwright's
        # browsers are installed explicitly below via its CLI, not postinstall.
        npm install --ignore-scripts

        # Playwright is not in CI or the gate scripts yet, so a failure here
        # warns and lets the rest of this script run rather than aborting it.
        # The two halves of `install --with-deps` run separately, each bounded
        # and with stdin closed, so a hang names the half that hung. Observed:
        # apt-get installed every package, then never exited (no End-Date in
        # /var/log/apt/history.log) until a single 15m timeout killed it.
        local_node="$(command -v node)"   # sudo's secure_path lacks nvm's node
        if ! timeout 10m sudo env DEBIAN_FRONTEND=noninteractive \
                "$local_node" ./node_modules/playwright/cli.js install-deps chromium </dev/null; then
            echo -e "\033[0;33m⚠️  Playwright system dependencies failed or timed out after 10m." >&2
            echo -e "    Retry: cd frontend && sudo env DEBIAN_FRONTEND=noninteractive \"\$(command -v node)\" ./node_modules/playwright/cli.js install-deps chromium\033[0m" >&2
        fi
        # Already-installed browsers (~/.cache is a volume) make this a no-op.
        if ! timeout 10m node ./node_modules/playwright/cli.js install chromium </dev/null; then
            echo -e "\033[0;33m⚠️  Playwright Chromium download failed or timed out after 10m." >&2
            echo -e "    Retry: cd frontend && node ./node_modules/playwright/cli.js install chromium\033[0m" >&2
        fi
    )
    echo "$DONE_MSG"
fi

# Architecture-model tooling: frictionless-architect's modelling-specification
# package in its own Poetry env (architecture/pyproject.toml), used by
# scripts/model.sh and the model-archimate / diagram-* skills.
echo -e "\n🏛️  Installing architecture-model tooling..."
run_command "poetry install --directory \"$WORKSPACE_DIR/architecture\" --no-interaction"
echo "$DONE_MSG"

# Installing commitizen
echo -e "\n🛠️ Installing commitizen..."
run_command "pip install commitizen"
echo "$DONE_MSG"

# Installing SonarQube Scanner dependencies
echo -e "\n🔍 Installing SonarQube Scanner..."
run_command "sudo apt-get update && sudo apt-get install -y default-jre"
run_command "sudo apt-get install -y libatk1.0-0 at-spi2-common libatk-bridge2.0-0 libgtk-3-0 libgtk-4-1 libgdk-pixbuf-xlib-2.0-0 libasound2 libasound2-data libcups2 libx11-xcb1 libxcomposite1 libxrandr2 libxss1 libwayland-client0 libwayland-egl1 libxdamage1 libxkbcommon0 libxshmfence1 libdbus-1-3 libdrm2 libegl1 libgbm1 libgl1-mesa-dri libgstreamer1.0-0"
echo "$DONE_MSG"

# Installing Snyk CLI
echo -e "\n🔒 Installing Snyk CLI..."
# --allow-scripts: npm >= 11 skips install scripts by default, and Snyk's
# postinstall fetches the CLI binary. --bin-links=true: a user-level
# `bin-links=false` (set for the drvfs frontend install) would otherwise
# leave no `snyk` on PATH.
run_command "npm install -g --bin-links=true --allow-scripts=snyk snyk@latest"
echo "$DONE_MSG"

# Installing Claude Code Skills
# Skills are pulled from each project's latest GitHub *release* tag (not a
# branch, since raw.githubusercontent.com 404s on paths that only exist on
# main/master) and the whole skill directory is copied so any supporting
# files (references/, README, etc.) come along with SKILL.md.
echo -e "\n🧠 Installing Claude Code Skills..."

install_skill_from_release() {
    local repo="$1"          # e.g. JuliusBrussee/caveman
    local skill_path="$2"    # path of the skill dir inside the repo
    local dest_dir="$3"      # e.g. .claude/skills/caveman
    local label="$4"

    local tag
    tag=$(github_latest_release_tag "$repo") || tag=""

    if [[ -z "$tag" ]]; then
        echo "⚠️  ${label}: could not resolve latest release — using repo version"
        return 0
    fi

    local tmp
    tmp=$(mktemp -d)
    local extracted_root=""
    if curl -fsSL --proto "=https" --proto-redir "=https" "https://github.com/${repo}/archive/refs/tags/${tag}.tar.gz" -o "${tmp}/skill.tar.gz" \
        && tar -xzf "${tmp}/skill.tar.gz" -C "${tmp}"; then
        extracted_root=$(find "${tmp}" -mindepth 1 -maxdepth 1 -type d | head -1)
    fi

    if [[ -n "$extracted_root" && -d "${extracted_root}/${skill_path}" ]]; then
        mkdir -p "$(dirname "$dest_dir")"
        rm -rf "$dest_dir"
        cp -r "${extracted_root}/${skill_path}" "$dest_dir"
        echo "✅ ${label}@${tag} installed"
    else
        echo "⚠️  ${label}@${tag} download failed — using repo version"
    fi
    rm -rf "$tmp"
}

install_skill_from_release "JuliusBrussee/caveman" "skills/caveman" ".claude/skills/caveman" "caveman"
install_skill_from_release "REMvisual/claude-handoff" "skills/handoff" ".claude/skills/session-handoff" "session-handoff"
echo "$DONE_MSG"

# Installing project dependencies (all groups — tests, lint, docs, dev, wiki)
echo -e "\n📦 Installing project dependencies..."
run_command "poetry install --all-groups --no-interaction"
echo "$DONE_MSG"

# Installing Git Hooks
echo -e "\n🪝 Installing Git Hooks..."
run_command "pip install pre-commit"
# Some devcontainer setups (e.g. WSL2 with the workspace folder mounted from
# the Windows filesystem via 9p/drvfs) put .git on a filesystem that does not
# support chmod, so `pre-commit install` fails while chmod'ing the hook
# scripts it writes:
#   PermissionError: [Errno 1] Operation not permitted: '.git/hooks/pre-commit'
# `git config core.hooksPath` can't work around this either — rewriting an
# existing .git/config hits the same chmod failure via git's own lockfile
# handling. Instead, relocate .git/hooks to a directory on the container's
# own filesystem via a symlink: creating a symlink needs no chmod, so this
# works even on a broken mount, and is a no-op if already relocated.
if [[ ! -L .git/hooks ]]; then
    NATIVE_HOOKS_DIR="$HOME/.cache/git-hooks/sdd-cash-manager"
    run_command "mkdir -p \"$(dirname "$NATIVE_HOOKS_DIR")\""
    run_command "rm -rf \"$NATIVE_HOOKS_DIR\""
    run_command "mv .git/hooks \"$NATIVE_HOOKS_DIR\""
    run_command "ln -s \"$NATIVE_HOOKS_DIR\" .git/hooks"
fi
run_command "pre-commit install --hook-type pre-commit --hook-type pre-push --hook-type commit-msg"
echo "$DONE_MSG"

echo -e "\n🧹 Cleaning cache..."
run_command "sudo apt-get autoclean"
run_command "sudo apt-get clean"

echo "✅ Setup completed. Happy coding! 🚀"

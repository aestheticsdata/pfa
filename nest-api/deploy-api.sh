#!/usr/bin/env bash
set -Eeuo pipefail

######################################
# Configuration
######################################
REMOTE_USER_HOST="debian@ks-b"

# Base dir for the API on the server
API_ROOT="/var/www/pfa"

# Paths on the server
NEST_DIR="$API_ROOT/nest-api"
NEST_BACKUP_DIR="$API_ROOT/nest-api.bak"
NEST_RELEASES_DIR="$API_ROOT/nest-api-releases"

# ZEU-93. The one rollback, as a file on ks-b: this script's own auto-rollback, `./deploy-api.sh
# rollback` and Zeus's post-deploy verification all run it, so the three can never disagree about
# what "roll back" means. Rewritten on every deploy by `install_rollback_script`.
ROLLBACK_SCRIPT_REMOTE="$API_ROOT/rollback-api.sh"

######################################
# Reporting to Zeus
######################################
# pfa's slug in Zeus's port registry, and which half of it this script deploys. Zeus refuses a
# report naming an app its registry has never heard of; a `role` it has no service for is recorded
# with a warning rather than dropped, because that means the registry is behind ks-b and hiding
# the deploy would hide exactly that.
ZEUS_APP_NAME="${ZEUS_APP_NAME:-pfa}"
ZEUS_ROLE="api"

# **Zeus's** own files on ks-b, not pfa's: they carry the ingest URL and the shared token. Every
# other path in this script points into /var/www/pfa, and these two are the pair that must not.
#
# Read there rather than carried on the laptop, for two reasons. The secret never travels — it is
# read on ks-b, used on ks-b, and never appears in this repo, in a local `.env`, or on an ssh
# command line where `ps` would show it. And the endpoint is loopback-only, so the POST has to
# happen on ks-b whatever else is true: this script runs on a laptop, which nginx would refuse.
ZEUS_ECOSYSTEM_FILE="${ZEUS_ECOSYSTEM_FILE:-/var/www/zeus/ecosystem.config.js}"
ZEUS_ENV_FILE="${ZEUS_ENV_FILE:-/var/www/zeus/nest-api/.env}"

# The served changelog and the marker holding the last deployed commit. Hoisted out of
# `write_deploy_log` because the report to Zeus measures its commit range from the same marker.
# Both names are unchanged — `deploys-api.txt`, `.last-api` — so the marker already on
# ks-b keeps being read and the first report picks up where the changelog left off.
DEPLOY_LOG_DIR="$API_ROOT/deploy-logs"
DEPLOY_LOG_FILE="$DEPLOY_LOG_DIR/deploys-$ZEUS_ROLE.txt"
DEPLOY_MARKER="$DEPLOY_LOG_DIR/.last-$ZEUS_ROLE"

# Local project dir (= nest-api/, where this script now lives)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Load DATABASE_URL from nest-api/.env (required for prisma generate during Nest build)
NEST_ENV="$SCRIPT_DIR/.env"
if [ -f "$NEST_ENV" ]; then
  set -a
  # shellcheck source=/dev/null
  source "$NEST_ENV"
  set +a
fi
if [ -z "${DATABASE_URL:-}" ]; then
  echo "❌ ERROR: DATABASE_URL is not set. Required for Nest/Prisma build." >&2
  echo "   Add it to nest-api/.env or run: export DATABASE_URL='mysql://...'" >&2
  exit 1
fi

######################################
# Utility functions
######################################

log() {
  echo "[$(date +'%Y-%m-%d %H:%M:%S')] $*"
}

# The commit the previous deploy shipped — the base of this deploy's commit range.
#
# Order: the marker (steady state) → a `PFA_SINCE` override → the newest release folder's hash →
# empty, which both consumers read as "no baseline, fall back to the last ten commits".
#
# Resolved **once, before anything writes**. `write_deploy_log` moves the marker at the end of a
# successful deploy, so a second resolution later in the run would return this deploy's own commit,
# and both the changelog and the report to Zeus would come out claiming nothing shipped.
resolve_base_hash() {
  local base
  base=$(ssh "$REMOTE_USER_HOST" "cat '$DEPLOY_MARKER' 2>/dev/null || true" 2>/dev/null || true)
  [ -z "$base" ] && base="${PFA_SINCE:-}"
  [ -z "$base" ] && base="${PREV_FROM_SERVER:-}"

  # A hash this checkout does not have is no baseline at all — a shallow clone, or a marker left by
  # a deploy from a branch since rewritten.
  if [ -n "$base" ] && ! git cat-file -e "${base}^{commit}" 2>/dev/null; then
    base=""
  fi

  printf '%s' "$base"
}

# The commits this deploy ships, as a JSON array, newest first.
#
# `ZEUS_BASE_HASH` is the commit the last deploy shipped; with none — a first report — the last ten
# commits stand in for a range nobody can reconstruct, the same baseline the changelog uses.
#
# Messages are escaped in awk rather than interpolated into a shell string. `%s` is the subject line
# only, so it cannot contain a newline, and splitting on the first two spaces is exact because
# neither a sha nor an ISO-8601 date contains one.
zeus_commits_json() {
  local -a range

  # A manual rollback restores a release rather than shipping one. Falling through to the last-ten
  # baseline there would claim it delivered ten commits it had nothing to do with.
  if [ "${ZEUS_REPORT_COMMITS:-true}" != "true" ]; then
    printf '[]'
    return 0
  fi

  if [ -n "${ZEUS_BASE_HASH:-}" ]; then
    range=("${ZEUS_BASE_HASH}..HEAD")
  else
    range=(-n 10 HEAD)
  fi

  git log --no-merges --pretty=format:'%H %aI %s' "${range[@]}" 2>/dev/null | awk '
    BEGIN { printf "["; first = 1 }
    NF >= 3 {
      sha = $1
      when = $2
      msg = substr($0, length(sha) + length(when) + 3)
      gsub(/\\/, "\\\\", msg)
      gsub(/"/, "\\\"", msg)
      gsub(/\t/, " ", msg)
      if (!first) printf ","
      printf "{\"sha\":\"%s\",\"authoredAt\":\"%s\",\"message\":\"%s\"}", sha, when, msg
      first = 0
    }
    END { printf "]" }'
}

# Every scalar that goes into the payload goes through this first. A branch name can hold a
# backslash and a summary can hold a quote, and either one interpolated raw is invalid JSON that
# Zeus answers with a 400 nobody reads.
json_escape() {
  local s="$1"
  s=${s//\\/\\\\}
  s=${s//\"/\\\"}
  s=${s//$'\t'/ }
  printf '%s' "$s"
}

# Tell Zeus what this deploy did: `zeus_report <success|failed|rolled_back> [summary]`.
#
# Three rules, from Zeus's `docs/reporting/README.md`, and none of them is optional:
#   1. reporting must never fail the deploy — every step here is `|| true`, and the caller ignores
#      the return value too;
#   2. fire and forget, 2 second timeout, no retries;
#   3. the payload travels as a **file**, never interpolated into a shell command, because commit
#      messages contain quotes, backticks and `$`.
#
# The POST happens on ks-b over ssh rather than from here: the endpoint is loopback-only and nginx
# denies it from outside ks-b.
zeus_report() {
  local status="$1"
  local summary="${2:-}"
  local commits payload remote_payload duration

  commits=$(zeus_commits_json 2>/dev/null || echo "[]")
  duration=$(( ($(date +%s) - ${ZEUS_STARTED_EPOCH:-$(date +%s)}) * 1000 ))
  payload=$(mktemp)
  remote_payload="/tmp/.pfa-deploy-report.$$.json"

  {
    printf '{"app":"%s","role":"%s","status":"%s"' \
      "$(json_escape "$ZEUS_APP_NAME")" "$(json_escape "$ZEUS_ROLE")" "$(json_escape "$status")"
    printf ',"startedAt":"%s","durationMs":%s' "$(json_escape "${ZEUS_STARTED_AT}")" "$duration"
    [ -n "${ZEUS_RELEASE:-}" ] && printf ',"release":"%s"' "$(json_escape "$ZEUS_RELEASE")"
    [ -n "${ZEUS_COMMIT:-}" ] && printf ',"commit":"%s"' "$(json_escape "$ZEUS_COMMIT")"
    [ -n "${ZEUS_BRANCH:-}" ] && printf ',"branch":"%s"' "$(json_escape "$ZEUS_BRANCH")"
    [ -n "$summary" ] && printf ',"summary":"%s"' "$(json_escape "$summary")"
    # ZEU-93. Only a release that is now live has a rollback, and only the deploy knows whether it
    # changed the schema — absent, Zeus assumes it may have, and never rolls it back on its own.
    [[ "${ZEUS_MIGRATIONS_APPLIED:-}" =~ ^[0-9]+$ ]] && printf ',"migrationsApplied":%s' "$ZEUS_MIGRATIONS_APPLIED"
    [ "$status" = "success" ] && [ -n "${ZEUS_ROLLBACK_SCRIPT:-}" ] && printf ',"rollbackScript":"%s"' "$ZEUS_ROLLBACK_SCRIPT"
    printf ',"commits":%s}' "$commits"
  } > "$payload"

  scp -q "$payload" "$REMOTE_USER_HOST:$remote_payload" || { rm -f "$payload"; return 0; }
  rm -f "$payload"

  ssh "$REMOTE_USER_HOST" \
    ZEUS_ECOSYSTEM_FILE="$ZEUS_ECOSYSTEM_FILE" \
    ZEUS_ENV_FILE="$ZEUS_ENV_FILE" \
    PAYLOAD="$remote_payload" \
    'bash -s' << 'ZEUSEOF' || true
set -uo pipefail

cleanup() { rm -f "$PAYLOAD"; }
trap cleanup EXIT

# One setting, looked for in Zeus's pm2 ecosystem file first and its `.env` second.
#
# **That order is not a preference, it is the order Zeus's API resolves them.** pm2 injects
# `env_production` into the process environment before Nest starts, and dotenv does not overwrite a
# variable that is already there — so a value in the ecosystem file wins, and the `.env` is only
# consulted when the ecosystem file is silent. Reading the `.env` alone would present a token the
# API is not validating against the day the two files disagree: a `401` on every deploy report and
# no other symptom.
#
# Neither value is ever defaulted. A fallback URL would put Zeus's port in this repo's source,
# which is the one place a port reassignment cannot rewrite — and since every error below is
# swallowed, a stale default would fail quietly and forever.
#
# `\042` and `\047` are the double and single quote, so a value written either way is unwrapped
# without this needing quotes of its own inside a heredoc.
read_setting() {
  local key="$1" value=""

  if [ -f "$ZEUS_ECOSYSTEM_FILE" ]; then
    value=$(sed -n "s/.*${key}: *['\"]\([^'\"]*\)['\"].*/\1/p" "$ZEUS_ECOSYSTEM_FILE" 2>/dev/null | tail -1)
  fi

  if [ -z "$value" ] && [ -f "$ZEUS_ENV_FILE" ]; then
    value=$(sed -n "s/^${key}=//p" "$ZEUS_ENV_FILE" 2>/dev/null | tail -1 | tr -d '\042\047')
  fi

  printf '%s' "$value"
}

url=$(read_setting ZEUS_DEPLOY_INGEST_URL)
token=$(read_setting ZEUS_INGEST_TOKEN)

if [ -z "$url" ] || [ -z "$token" ]; then
  echo "zeus: not reported — ZEUS_DEPLOY_INGEST_URL or ZEUS_INGEST_TOKEN found in neither" \
    "$ZEUS_ECOSYSTEM_FILE nor $ZEUS_ENV_FILE"
  exit 0
fi

code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 \
  -X POST "$url" \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $token" \
  --data-binary @"$PAYLOAD" || true)

# 202 is the contract. Anything else is worth one line in the deploy output and nothing more —
# a deploy that shipped and could not say so still shipped.
[ "$code" = "202" ] || echo "zeus: report not recorded (HTTP ${code:-none})"
ZEUSEOF
}

# ZEU-93. Writes `rollback-api.sh` on ks-b with this script's paths resolved into it: the restore
# below, then the pm2 reload. Written to a temporary name and moved, so Zeus never runs half a file.
install_rollback_script() {
  ssh "$REMOTE_USER_HOST" \
    NEST_DIR="$NEST_DIR" \
    NEST_BACKUP_DIR="$NEST_BACKUP_DIR" \
    API_ROOT="$API_ROOT" \
    TARGET="$ROLLBACK_SCRIPT_REMOTE" \
    'bash -s' << 'EOF'
set -Eeuo pipefail
TMP="$TARGET.tmp.$$"
{
  echo '#!/usr/bin/env bash'
  echo '# Written by deploy-api.sh on every deploy (ZEU-93) - do not edit it here, edit the script.'
  echo '# Restores the previous API release and reloads it. Run by the deploy on failure, by'
  echo '# ./deploy-api.sh rollback, and by Zeus when a release degrades. Restores code only.'
  echo 'set -Eeuo pipefail'
  printf 'NEST_DIR=%q\n' "$NEST_DIR"
  printf 'NEST_BACKUP_DIR=%q\n' "$NEST_BACKUP_DIR"
  printf 'API_ROOT=%q\n' "$API_ROOT"
  cat << 'BODY'
export PATH="$HOME/.npm-global/bin:$HOME/.local/share/pnpm:/usr/local/bin:/usr/bin:/bin:$PATH"

cd "$API_ROOT"

if [ ! -d "$NEST_BACKUP_DIR" ]; then
  echo "❌ ERROR: Backup directory not found" >&2
  exit 1
fi

rm -rf "$NEST_DIR"
mv "$NEST_BACKUP_DIR" "$NEST_DIR"

echo "✅ API rollback done on server (restored from backup)"
cd "$API_ROOT"
pm2 reload ecosystem.config.js --env production 2>/dev/null || pm2 start ecosystem.config.js --env production
echo "previous API release restored and reloaded"
BODY
} > "$TMP"
chmod 700 "$TMP"
mv "$TMP" "$TARGET"
EOF
}

# Restores the previous release and reloads pm2 — by running the file above, never steps of its own.
remote_rollback() {
  install_rollback_script && ssh "$REMOTE_USER_HOST" "bash '$ROLLBACK_SCRIPT_REMOTE'"
}

# The pnpm version is deliberately not written down here. Each project pins it
# in package.json ("packageManager") and both machines switch to that version on
# their own. What this guards is the *baseline* pnpm — the binary that performs
# the switch. A server baseline older than this machine's may not honour the pin
# at all, in which case the build would quietly run on the wrong pnpm.
#
# npm_config_manage_package_manager_versions=false bypasses the pin: without it
# both sides would report the pinned version and the comparison would prove
# nothing. It has to be the environment variable — the equivalent
# `--config.manage-package-manager-versions=false` flag is silently ignored
# here, because the version switch happens before flags are parsed.
check_pnpm_baseline() {
  local local_v remote_v oldest

  local_v=$(npm_config_manage_package_manager_versions=false pnpm -v 2>/dev/null) || {
    echo "❌ ERROR: pnpm not found on this machine" >&2
    exit 1
  }

  remote_v=$(ssh "$REMOTE_USER_HOST" \
    'export PATH="$HOME/.local/share/pnpm:$PATH"; npm_config_manage_package_manager_versions=false pnpm -v' \
    2>/dev/null) || {
    echo "❌ ERROR: pnpm not found on the server" >&2
    exit 1
  }

  oldest=$(printf '%s\n%s\n' "$local_v" "$remote_v" | sort -V | head -1)
  if [ "$remote_v" != "$local_v" ] && [ "$oldest" = "$remote_v" ]; then
    echo "❌ ERROR: the server's pnpm ($remote_v) is older than this machine's ($local_v)." >&2
    echo "   Update pnpm on the server before deploying." >&2
    exit 1
  fi

  log "➡️  pnpm baseline — local $local_v / server $remote_v"
}

# Quality gate (PFA-258): there is no CI, so this is the one place every API change goes through
# before it reaches ks-b — same shape as front/deploy-front.sh (PFA-238). Runs on the laptop,
# against the tree about to be uploaded, before anything is touched on the server.
#
# Jest needs Node >= 24.9 to load Nest 12's ESM packages (PFA-265): a shell whose default is older
# gets `.nvmrc`'s through nvm.
ensure_gate_node() {
  local v
  v=$(node -v 2>/dev/null | sed 's/^v//') || v=""
  if [ -n "$v" ] && [ "$(printf '%s\n%s\n' "24.9.0" "$v" | sort -V | head -1)" = "24.9.0" ]; then
    return 0
  fi

  if [ -s "$HOME/.nvm/nvm.sh" ]; then
    # nvm's scripts are not written for `set -u`.
    set +u
    # shellcheck disable=SC1091
    . "$HOME/.nvm/nvm.sh"
    nvm use >/dev/null
    set -u
    return 0
  fi

  echo "❌ ERROR: the quality gate needs Node >= 24.9 (found: ${v:-none}). See nest-api/.nvmrc." >&2
  exit 1
}

# Set when the contract check below had to install the front's dependencies, so the exit cleanup
# removes what this deploy added and nothing else.
FRONT_DEPS_INSTALLED="false"

check_quality_gate() {
  # PFA-308. The Woodpecker pipeline runs these same checks (.woodpecker/checks.yaml) and only
  # starts a deploy once they pass, so a CI deploy does not run them twice.
  if [ "${PFA_CHECKS_PASSED_IN_CI:-}" = "1" ]; then
    log "➡️  Quality gate — already passed in CI, skipped"
    return 0
  fi
  ensure_gate_node
  log "➡️  Quality gate — install check, Biome, types, unit tests (node $(node -v))"

  pnpm install --frozen-lockfile --prefer-offline >/dev/null || {
    echo "❌ ERROR: quality gate — local dependencies do not match pnpm-lock.yaml" >&2
    exit 1
  }
  # Biome (PFA-262): lint and format, sources, specs, e2e and scripts alike.
  pnpm exec biome ci . || {
    echo "❌ ERROR: quality gate — Biome failed" >&2
    exit 1
  }
  pnpm exec tsc --noEmit -p tsconfig.json || {
    echo "❌ ERROR: quality gate — TypeScript errors" >&2
    exit 1
  }
  NODE_OPTIONS="--experimental-vm-modules" pnpm exec jest || {
    echo "❌ ERROR: quality gate — unit tests failed" >&2
    exit 1
  }

  # No e2e here (PFA-269): the gate is the fast checks only. `pnpm test:e2e` is run on demand.

  # The API contract (PFA-257): what the local API sends, parsed by the front's schemas. Needs the
  # local API up (and the front's e2e account): run when it answers, say so when it does not.
  if [ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:6100/api/users/csrf 2>/dev/null)" != "000" ]; then
    # The check runs the front's vitest, and a front deploy deletes the front's node_modules (its
    # `clean_local_build`). Reinstalled from the front's lockfile when missing, and removed again
    # on exit by this script's `clean_local_build`.
    if [ ! -d "$SCRIPT_DIR/../front/node_modules" ]; then
      log "➡️  Installing the front's dependencies for the contract check"
      FRONT_DEPS_INSTALLED="true"
      pnpm --dir "$SCRIPT_DIR/../front" install --frozen-lockfile --prefer-offline >/dev/null || {
        echo "❌ ERROR: quality gate — the front's dependencies do not match front/pnpm-lock.yaml" >&2
        exit 1
      }
    fi
    pnpm --dir "$SCRIPT_DIR/../front" contract:check || {
      echo "❌ ERROR: quality gate — the API and the front's schemas disagree (front: pnpm contract:check)" >&2
      exit 1
    }
  else
    log "⚠️  Quality gate — local API not running on :6100, contract check skipped"
  fi

  log "✅ Quality gate passed"
}

# The laptop is short on disk: a deploy leaves no build output behind, whether it succeeds or not.
# The server builds the release; a local `dist` is only ever left over from an earlier build, and
# `coverage` from a `test:cov` run. A `nest start --watch` running from this checkout lives in
# `dist`, so it is kept while one is.
#
# Installed as the EXIT trap of `deploy()`. The `trap cleanup EXIT` higher up runs on the server,
# inside the Zeus-report heredoc, so there is no local EXIT trap for this one to replace.
clean_local_build() {
  local freed=()
  if pgrep -f "$SCRIPT_DIR/node_modules/.*nest.js start" > /dev/null 2>&1; then
    log "ℹ️  nest start is running: local dist kept"
  elif [ -d "$SCRIPT_DIR/dist" ]; then
    freed+=("$(du -sh "$SCRIPT_DIR/dist" 2>/dev/null | cut -f1 || true) dist")
    rm -rf -- "$SCRIPT_DIR/dist"
  fi
  if [ -d "$SCRIPT_DIR/coverage" ]; then
    freed+=("$(du -sh "$SCRIPT_DIR/coverage" 2>/dev/null | cut -f1 || true) coverage")
    rm -rf -- "$SCRIPT_DIR/coverage"
  fi
  [ ${#freed[@]} -gt 0 ] && log "🧹 Local build output removed: ${freed[*]}"
  # node_modules too: the next deploy's quality gate reinstalls it from the lockfile (the
  # `pnpm install --frozen-lockfile` in `check_quality_gate`). Kept while a `nest start` runs
  # from here, which loads from it.
  if pgrep -f "$SCRIPT_DIR/node_modules/.*nest.js start" > /dev/null 2>&1; then
    log "ℹ️  nest start is running: local node_modules kept"
  elif [ -d "$SCRIPT_DIR/node_modules" ]; then
    log "🧹 Removing $(du -sh "$SCRIPT_DIR/node_modules" 2>/dev/null | cut -f1) node_modules"
    rm -rf -- "$SCRIPT_DIR/node_modules"
  fi
  # The front's dependencies, when the contract check had to install them (see `check_quality_gate`):
  # put back the way this deploy found them.
  if [ "$FRONT_DEPS_INSTALLED" = "true" ]; then
    if pgrep -f "$(cd "$SCRIPT_DIR/.." && pwd)/front/node_modules/.*next dev" > /dev/null 2>&1; then
      log "ℹ️  next dev is running: front node_modules kept"
    else
      log "🧹 Removing the front node_modules installed for the contract check"
      rm -rf -- "$SCRIPT_DIR/../front/node_modules"
    fi
  fi
  return 0
}

# The only branch a deploy ships. Not overridable: a flag that skips the guard is how a tree nobody
# pushed goes live.
DEPLOY_BRANCH="master"

# Refuses to deploy anything but the tip of origin/$DEPLOY_BRANCH, and says which state it hit
# (ZEU-59). rsync sends the files as they are on disk, so a dirty tree ships code that is in no
# commit, an unpushed HEAD ships commits the next deploy silently removes, and a stale HEAD silently
# reverts what landed meanwhile. Runs before anything is built or reaches the server.
require_clean_tree() {
  cd "$SCRIPT_DIR"

  local dirty
  dirty=$(git status --porcelain)
  if [ -n "$dirty" ]; then
    echo "❌ ERROR: refusing to deploy — dirty: the working tree has uncommitted changes:" >&2
    printf '%s\n' "$dirty" >&2
    echo "   Commit or clean these first." >&2
    exit 1
  fi

  # Without a fetch, origin/$DEPLOY_BRANCH is only what this checkout last heard. A failure is fatal
  # on purpose: a deploy needs the network anyway, so this is never the moment to guess.
  if ! git fetch --quiet origin "$DEPLOY_BRANCH"; then
    echo "❌ ERROR: refusing to deploy — could not fetch origin/$DEPLOY_BRANCH to compare against." >&2
    exit 1
  fi

  local head remote state
  head=$(git rev-parse HEAD)
  remote=$(git rev-parse FETCH_HEAD)
  [ "$head" = "$remote" ] && return 0

  if git merge-base --is-ancestor "$remote" "$head"; then
    state="unpushed: HEAD has commits that are not on origin/$DEPLOY_BRANCH"
  elif git merge-base --is-ancestor "$head" "$remote"; then
    state="stale: HEAD is behind origin/$DEPLOY_BRANCH"
  else
    state="unpushed and stale: HEAD and origin/$DEPLOY_BRANCH have diverged"
  fi
  echo "❌ ERROR: refusing to deploy — $state:" >&2
  echo "   local  $head" >&2
  echo "   remote $remote" >&2
  echo "   Deploy from an up-to-date $DEPLOY_BRANCH." >&2
  exit 1
}

deploy() {
  # Before the EXIT trap too: a refused deploy leaves this checkout exactly as it was.
  require_clean_tree
  trap 'release_turn; clean_local_build' EXIT
  cd "$SCRIPT_DIR"
  check_quality_gate
  check_pnpm_baseline
  # One deploy of this half at a time on ks-b, never an older commit over a newer (LAN-168).
  take_turn

  ######################################
  # Git metadata for release naming
  ######################################

  local GIT_HASH
  GIT_HASH=$(git rev-parse --short HEAD 2>/dev/null || echo "no-git")

  local GIT_BRANCH_RAW
  GIT_BRANCH_RAW=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "no-branch")

  local GIT_BRANCH
  GIT_BRANCH=${GIT_BRANCH_RAW//\//-}
  GIT_BRANCH=${GIT_BRANCH// /_}

  local TIMESTAMP
  TIMESTAMP=$(date +'%Y%m%d-%H%M%S')

  local RELEASE_NAME="release-${TIMESTAMP}-${GIT_BRANCH}-${GIT_HASH}"
  local NEST_RELEASE_REMOTE="$NEST_RELEASES_DIR/$RELEASE_NAME"
  local SWITCH_DONE="false"

  # What the report to Zeus will carry, gathered here so that a deploy which fails at its very
  # first step still reports something true. Not `local`: `zeus_report` is defined outside this
  # function, and the failure path calls it from the ERR trap.
  ZEUS_STARTED_AT=$(date -u +%FT%TZ)
  ZEUS_STARTED_EPOCH=$(date +%s)
  ZEUS_RELEASE="$RELEASE_NAME"
  ZEUS_BRANCH="$GIT_BRANCH_RAW"
  ZEUS_COMMIT=$(git rev-parse HEAD 2>/dev/null || true)
  ZEUS_BASE_HASH=$(resolve_base_hash)
  ZEUS_ROLLBACK_SCRIPT="$ROLLBACK_SCRIPT_REMOTE"
  # ZEU-93. This script does not migrate; whoever applies the migrations, a release that ADDS one
  # changes the schema under the code before it. Counted over the shipped range; unknown without a
  # base, which Zeus reads as "may have migrated".
  ZEUS_MIGRATIONS_APPLIED=""
  if [ -n "${ZEUS_BASE_HASH:-}" ] && git cat-file -e "${ZEUS_BASE_HASH}^{commit}" 2>/dev/null; then
    ZEUS_MIGRATIONS_APPLIED=$(git diff --name-only --diff-filter=A "${ZEUS_BASE_HASH}..HEAD" -- prisma/migrations \
      | grep -c '/migration.sql$' || true)
  fi

  ######################################
  # Error handler (rollback if needed)
  ######################################
  on_error() {
    local lineno=$1
    log "❌ ERROR: API deployment failed at line $lineno"

    if [[ "$SWITCH_DONE" == "true" ]]; then
      log "↩️  Auto rollback: switching API back to previous version"
      if remote_rollback; then
        log "✅ Auto rollback succeeded (the rollback script reloads pm2 itself)"
        # `rolled_back`, not `failed`, and the distinction is the whole reason Zeus has three
        # statuses: the deploy did fail, and ks-b is serving exactly what it served before.
        zeus_report "rolled_back" "deploy failed at line $lineno — previous release restored" || true
      else
        log "❌ Auto rollback failed, manual intervention required"
        zeus_report "failed" "deploy failed at line $lineno — rollback failed too" || true
      fi
    else
      log "ℹ️  No rollback needed: API production was not modified yet"
      zeus_report "failed" "deploy failed at line $lineno — production was not modified" || true
    fi
  }

  restart_pm2() {
    ssh "$REMOTE_USER_HOST" \
      API_ROOT="$API_ROOT" \
      'bash -s' << 'EOF'
set -Eeuo pipefail
cd "$API_ROOT"
pm2 reload ecosystem.config.js --env production 2>/dev/null || pm2 start ecosystem.config.js --env production
EOF
  }

  # Prepend this deploy's commits (+ Spira tickets) to the served changelog.
  # Always invoked as `write_deploy_log || log ...`, so errexit is ignored throughout:
  # a changelog hiccup can never fail or roll back an otherwise successful deploy.
  write_deploy_log() {
    local LOG_DIR="$DEPLOY_LOG_DIR"
    local LOG_FILE="$DEPLOY_LOG_FILE"
    local MARKER="$DEPLOY_MARKER"
    local FULL_HASH WHEN PREV_HASH TICKETS COMMITS ENTRY_TMP
    local -a RANGE
    FULL_HASH=$(git rev-parse HEAD)
    WHEN=$(date +'%Y-%m-%d %H:%M:%S')

    # Already resolved for the whole run — see `resolve_base_hash`. Reading the marker again here
    # would be reading it after this function's own previous run moved it.
    PREV_HASH="${ZEUS_BASE_HASH:-}"
    if [ -n "$PREV_HASH" ]; then
      RANGE=("${PREV_HASH}..HEAD")
    else
      RANGE=(-n 10 HEAD)
    fi

    # One git-log call, captured into a var (pipefail-safe: no `| grep -q` on a pipe git may SIGPIPE).
    COMMITS=$(git log --no-merges --pretty=format:'  %h  %ad  %s' --date=short "${RANGE[@]}")
    # Ticket ids: the Spira project keys that ship out of this repo, plus the legacy COS- ones
    # inherited from Linear. An explicit list rather than a generic KEY-N pattern, which would
    # also drag in UTF-8 or SHA-256 — a new project deploying from here gets added here too.
    # Sorted on prefix *and* number: `-u` dedupes on the sort keys alone, so keying on the number
    # only would have kept one of IKN-51 / PFA-51 and dropped the other.
    TICKETS=$(printf '%s\n' "$COMMITS" \
      | grep -oiE '(COS|PFA|IKN)-[0-9]+' | tr 'a-z' 'A-Z' | sort -u -t- -k1,1 -k2,2n | paste -sd ',' - | sed 's/,/, /g' || true)

    ENTRY_TMP=$(mktemp)
    {
      echo "=== $WHEN · branch $GIT_BRANCH_RAW · deploy $GIT_HASH ==="
      [ -n "$TICKETS" ] && echo "Tickets: $TICKETS"
      [ -z "$PREV_HASH" ] && echo "  (first recorded deploy — baseline: last 10 commits, not full history)"
      if [ -n "$COMMITS" ]; then
        printf '%s\n' "$COMMITS"
      else
        echo "  (no new commit — redeploy of $GIT_HASH)"
      fi
      echo
    } > "$ENTRY_TMP"

    # Commit messages travel as file content (scp), never interpolated into a shell command.
    ssh "$REMOTE_USER_HOST" "mkdir -p '$LOG_DIR'"
    scp -q "$ENTRY_TMP" "$REMOTE_USER_HOST:$LOG_DIR/.entry.tmp"
    ssh "$REMOTE_USER_HOST" \
      LOG_DIR="$LOG_DIR" \
      LOG_FILE="$LOG_FILE" \
      MARKER="$MARKER" \
      FULL_HASH="$FULL_HASH" \
      'bash -s' << 'EOF'
set -Eeuo pipefail
touch "$LOG_FILE"
cat "$LOG_DIR/.entry.tmp" "$LOG_FILE" > "$LOG_FILE.new"
mv "$LOG_FILE.new" "$LOG_FILE"
rm -f "$LOG_DIR/.entry.tmp"
printf '%s\n' "$FULL_HASH" > "$MARKER"
EOF
    rm -f "$ENTRY_TMP"
  }

  trap 'on_error $LINENO' ERR

  ######################################
  # Remote: prepare release directory
  ######################################
  log "➡️  Preparing release directory on server"

  ssh "$REMOTE_USER_HOST" \
    NEST_RELEASES_DIR="$NEST_RELEASES_DIR" \
    NEST_RELEASE_REMOTE="$NEST_RELEASE_REMOTE" \
    API_ROOT="$API_ROOT" \
    'bash -s' << 'EOF'
set -Eeuo pipefail

mkdir -p "$API_ROOT"
mkdir -p "$NEST_RELEASES_DIR"

rm -rf "$NEST_RELEASE_REMOTE"
mkdir -p "$NEST_RELEASE_REMOTE"
EOF

  ######################################
  # Rsync Nest API
  ######################################
  log "➡️  Syncing Nest API source to release directory (rsync)"

  # `.env` and `.env*.local` stay on this machine (PFA-185). The laptop's `.env` exists only so
  # `prisma generate` has a DATABASE_URL, and it holds the local root credentials and dev secrets.
  # Without these two lines it rode along into every release. Nothing on ks-b needs it: pm2 injects
  # the real env from ecosystem.config.js, Nest's ConfigModule tolerates a missing file, and the
  # remote build gets DATABASE_URL through the ssh environment below.
  rsync -az \
    --delete \
    --exclude=".git" \
    --exclude=".env" \
    --exclude=".env*.local" \
    --exclude="node_modules" \
    --exclude="dist" \
    --exclude=".DS_Store" \
    --exclude="prisma.config.js" \
    --exclude="prisma.config.js.map" \
    --exclude="prisma.config.d.ts" \
    --exclude="deploy-api.sh" \
    --exclude="ecosystem.config.js" \
    "$SCRIPT_DIR/" \
    "$REMOTE_USER_HOST":"$NEST_RELEASE_REMOTE/"

  ######################################
  # Release marker (IKN-2)
  ######################################
  # `release.json` next to package.json is what feeds `app_build_info` in /api/metrics and the
  # `version` field of /api/health. Written after the rsync so --delete cannot remove it.
  log "➡️  Writing release marker (release.json)"

  local PKG_VERSION
  PKG_VERSION=$(node -p "require('$SCRIPT_DIR/package.json').version")

  ssh "$REMOTE_USER_HOST" \
    NEST_RELEASE_REMOTE="$NEST_RELEASE_REMOTE" \
    PKG_VERSION="$PKG_VERSION" \
    GIT_HASH="$GIT_HASH" \
    GIT_BRANCH_RAW="$GIT_BRANCH_RAW" \
    'bash -s' << 'EOF'
set -Eeuo pipefail
printf '{ "version": "%s", "commit": "%s", "branch": "%s", "deployedAt": "%s" }\n' \
  "$PKG_VERSION" "$GIT_HASH" "$GIT_BRANCH_RAW" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  > "$NEST_RELEASE_REMOTE/release.json"
EOF

  ######################################
  # Rsync ecosystem.config.js
  ######################################
  # The file holds the API's production secrets, so it is gitignored and lives on the laptop. A CI
  # checkout (PFA-308) has no copy: it keeps the one already on ks-b, which the last laptop deploy
  # put there. Changing an env value is then a laptop deploy, or an edit on ks-b.
  if [ -f "$SCRIPT_DIR/ecosystem.config.js" ]; then
    log "➡️  Syncing ecosystem.config.js"
    scp "$SCRIPT_DIR/ecosystem.config.js" "$REMOTE_USER_HOST:$API_ROOT/ecosystem.config.js"
  elif ssh "$REMOTE_USER_HOST" "test -f '$API_ROOT/ecosystem.config.js'"; then
    log "➡️  No local ecosystem.config.js: keeping the one on the server"
  else
    echo "❌ ERROR: ecosystem.config.js is neither here nor on the server" >&2
    exit 1
  fi

  ######################################
  # Switch current ↔ backup (atomic)
  ######################################
  # ZEU-93. Before the switch, so the file exists the moment there is something to roll back to.
  log "➡️  Installing the rollback script on server"
  install_rollback_script

  log "➡️  Performing atomic API release switch with backup"

  ssh "$REMOTE_USER_HOST" \
    NEST_DIR="$NEST_DIR" \
    NEST_BACKUP_DIR="$NEST_BACKUP_DIR" \
    NEST_RELEASE_REMOTE="$NEST_RELEASE_REMOTE" \
    API_ROOT="$API_ROOT" \
    'bash -s' << 'EOF'
set -Eeuo pipefail

cd "$API_ROOT"

if [ ! -d "$NEST_RELEASE_REMOTE" ]; then
  echo "❌ ERROR: Release directory does not exist" >&2
  exit 1
fi

if [ ! -f "$NEST_RELEASE_REMOTE/package.json" ]; then
  echo "❌ ERROR: Nest release is empty (no package.json in $NEST_RELEASE_REMOTE)" >&2
  exit 1
fi

rm -rf "$NEST_BACKUP_DIR"

if [ -d "$NEST_DIR" ]; then
  mv "$NEST_DIR" "$NEST_BACKUP_DIR"
fi

mv "$NEST_RELEASE_REMOTE" "$NEST_DIR"

echo "✅ New API release activated"
EOF

  SWITCH_DONE="true"

  ######################################
  # Fresh install + build + restart via pm2
  ######################################
  log "➡️  Installing dependencies and building on server"

  ssh "$REMOTE_USER_HOST" \
    NEST_DIR="$NEST_DIR" \
    API_ROOT="$API_ROOT" \
    DATABASE_URL="$DATABASE_URL" \
    'bash -s' << 'EOF'
set -Eeuo pipefail

export PATH="$HOME/.local/share/pnpm:$PATH"

if ! command -v pnpm >/dev/null 2>&1; then
  echo "❌ pnpm is not installed on this server (required for API deploy)" >&2
  exit 1
fi

# Nest: install + build (DATABASE_URL needed for prisma generate)
cd "$NEST_DIR"
rm -rf node_modules dist
# The lockfile is the contract: the server installs exactly what the laptop tested (PFA-258).
pnpm install --frozen-lockfile
export DATABASE_URL
# No type-check here (PFA-265): the quality gate ran strict tsc on this exact tree before upload.
pnpm build:deploy

# Start or reload Nest with pm2
cd "$API_ROOT"
pm2 reload ecosystem.config.js --env production 2>/dev/null || pm2 start ecosystem.config.js --env production
EOF

  trap - ERR

  write_deploy_log || log "⚠️  Deploy changelog update skipped (non-fatal)"
  zeus_report "success" || log "⚠️  Zeus was not told about this deploy (non-fatal)"

  log "✅ API deployment completed successfully"
  log "ℹ️  Nest API (port 6100) is running"
  log "ℹ️  Previous version is available in: $NEST_BACKUP_DIR"
  log "ℹ️  You can manually rollback with: ./deploy-api.sh rollback"
}

rollback() {
  log "↩️  Manual rollback to previous API version"

  # A manual rollback is reported for the same reason an automatic one is: it changes what is live,
  # and Zeus's whole claim is to know which build each service is serving. It ships no commits — see
  # `zeus_commits_json` — and names no release, because the release it restores is whatever was in
  # the backup directory and this script never learns its name.
  ZEUS_STARTED_AT=$(date -u +%FT%TZ)
  ZEUS_STARTED_EPOCH=$(date +%s)
  ZEUS_REPORT_COMMITS="false"

  if remote_rollback; then
    zeus_report "rolled_back" "manual rollback — the previous release is live again" || true
    log "✅ Manual API rollback completed. Previous version is now live."
  else
    log "❌ Rollback failed. Check server state manually."
    zeus_report "failed" "manual rollback failed — ks-b needs looking at" || true
    exit 1
  fi
}

# take_turn / release_turn: one deploy at a time on ks-b (LAN-168).
# shellcheck source=../deploy-turn.sh
source "$SCRIPT_DIR/../deploy-turn.sh"

######################################
# Script entry point
######################################

ACTION="${1:-deploy}"

case "$ACTION" in
  deploy)
    deploy
    ;;
  rollback)
    rollback
    ;;
  *)
    echo "Usage: $0 [deploy|rollback]"
    exit 1
    ;;
esac

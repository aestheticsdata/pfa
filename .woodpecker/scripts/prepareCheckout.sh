#!/usr/bin/env bash
# Makes the CI checkout look like the laptop's before a deploy script runs:
#   - rsync, which both scripts upload with and the node image lacks;
#   - the full history, so the deploy changelog can list every commit since the last deploy;
#   - a real branch instead of a detached HEAD, so release.json says `master`, not `HEAD`.
set -Eeuo pipefail

apt-get update -qq >/dev/null
apt-get install -y -qq --no-install-recommends rsync >/dev/null

if [ "$(git rev-parse --is-shallow-repository)" = "true" ]; then
  git fetch --quiet --unshallow origin
fi

git checkout --quiet -B "${CI_COMMIT_BRANCH:?not a branch push}"
echo "checkout: $(git rev-parse --short HEAD) on $(git rev-parse --abbrev-ref HEAD)"

#!/usr/bin/env bash
# Builds the API's image (nest-api/Dockerfile) with ks-b's Docker, tagged with the commit and
# `latest`. The build context is the committed nest-api/ tree, streamed over SSH as a tar: nothing
# is copied to ks-b's disk, and pipeline containers never get access to the Docker socket.
#
# The image must never be what fills ks-b's disk:
#   - no build at all when ks-b has less than MIN_FREE_GB free (the step says so and passes);
#   - only the last KEEP_IMAGES commit tags are kept, and the build cache is capped at CACHE_MAX.
# ks-b's daily docker-cleanup.timer applies the same rules, for images built outside the CI too.
set -Eeuo pipefail

KEEP_IMAGES="${KEEP_IMAGES:-2}"
MIN_FREE_GB="${MIN_FREE_GB:-15}"
CACHE_MAX="${CACHE_MAX:-3GB}"
TAG="$(git rev-parse --short HEAD)"

free_gb=$(ssh ks-b "df -BG --output=avail / | tail -1 | tr -dc 0-9")
if [ "$free_gb" -lt "$MIN_FREE_GB" ]; then
  echo "⚠️  ks-b has ${free_gb} GB free (< ${MIN_FREE_GB} GB): image build skipped, the deploy is unaffected"
  exit 0
fi

git archive --format=tar HEAD:nest-api | ssh ks-b \
  "docker build --quiet --label pfa.commit=$TAG -t pfa-api:$TAG -t pfa-api:latest -"

ssh ks-b KEEP_IMAGES="$KEEP_IMAGES" CACHE_MAX="$CACHE_MAX" 'bash -s' <<'EOF'
set -Eeuo pipefail
# Newest first; keep `latest` and the newest KEEP_IMAGES commit tags.
docker images pfa-api --format '{{.Tag}}' \
  | grep -vx latest \
  | tail -n +"$((KEEP_IMAGES + 1))" \
  | xargs -r -I{} docker rmi --force pfa-api:{} >/dev/null
# The layers the old tags leave untagged, and the build cache above its cap.
docker image prune --force >/dev/null
docker builder prune --force --max-used-space "$CACHE_MAX" >/dev/null
docker images pfa-api --format 'pfa-api:{{.Tag}}  {{.Size}}'
echo "ks-b: $(df -BG --output=avail / | tail -1 | tr -dc 0-9) GB free"
EOF

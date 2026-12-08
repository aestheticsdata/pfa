#!/usr/bin/env bash
# Builds the API's image (nest-api/Dockerfile) with ks-b's Docker, tagged with the commit and
# `latest`. The build context is the committed nest-api/ tree, streamed over SSH as a tar: nothing
# is copied to ks-b's disk, and pipeline containers never get access to the Docker socket.
#
# Keeps the last KEEP_IMAGES commit tags and drops build cache older than a week, so images
# cannot fill the disk.
set -Eeuo pipefail

KEEP_IMAGES="${KEEP_IMAGES:-3}"
TAG="$(git rev-parse --short HEAD)"

git archive --format=tar HEAD:nest-api | ssh ks-b \
  "docker build --quiet --label pfa.commit=$TAG -t pfa-api:$TAG -t pfa-api:latest -"

ssh ks-b KEEP_IMAGES="$KEEP_IMAGES" 'bash -s' <<'EOF'
set -Eeuo pipefail
# Newest first; keep `latest` and the newest KEEP_IMAGES commit tags.
docker images pfa-api --format '{{.Tag}}' \
  | grep -vx latest \
  | tail -n +"$((KEEP_IMAGES + 1))" \
  | xargs -r -I{} docker rmi --force pfa-api:{} >/dev/null
docker builder prune --force --filter until=168h >/dev/null
docker images pfa-api --format 'pfa-api:{{.Tag}}  {{.Size}}'
EOF

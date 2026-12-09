#!/usr/bin/env bash
# One deploy at a time per half of pfa on ks-b, and never an older commit over a newer one (LAN-168).
#
# Sourced by nest-api/deploy-api.sh and front/deploy-front.sh, which provide REMOTE_USER_HOST,
# DEPLOY_LOG_DIR, DEPLOY_MARKER (the last commit shipped) and ZEUS_ROLE. Woodpecker runs several
# pipelines at once, two pushes to pfa included, and a deploy writes its release, switches it and
# moves the marker on ks-b: two of them interleaving there would ship one build under the other's
# name, and the older finishing last would put the site back in time.
#
# A directory is the lock, because `mkdir` creates it or fails, atomically. One older than
# DEPLOY_LOCK_STALE_MIN is a deploy that died without releasing it, and is taken over.

DEPLOY_LOCK_WAIT_MIN="${DEPLOY_LOCK_WAIT_MIN:-30}"
DEPLOY_LOCK_STALE_MIN="${DEPLOY_LOCK_STALE_MIN:-45}"
deploy_lock_held="false"

# Waits for this role's lock, then checks the deploy is still worth doing. A marker this checkout
# has never heard of is a commit pushed after this one (a CI clone holds every commit before its
# own); a known one is newer when HEAD is its ancestor. Either way this deploy stops, successfully,
# and production is left alone.
take_turn() {
  local lock="$DEPLOY_LOG_DIR/.deploy-lock-$ZEUS_ROLE" waited=0 live
  until ssh "$REMOTE_USER_HOST" "mkdir -p '$DEPLOY_LOG_DIR' && mkdir '$lock' 2>/dev/null"; do
    if ssh "$REMOTE_USER_HOST" "find '$lock' -maxdepth 0 -mmin +$DEPLOY_LOCK_STALE_MIN | grep -q ."; then
      echo "deploy: taking over a $ZEUS_ROLE lock older than $DEPLOY_LOCK_STALE_MIN min"
      ssh "$REMOTE_USER_HOST" "rmdir '$lock'" || true
      continue
    fi
    if [ "$waited" -ge $((DEPLOY_LOCK_WAIT_MIN * 60)) ]; then
      echo "deploy: another $ZEUS_ROLE deploy has held ks-b for $DEPLOY_LOCK_WAIT_MIN min — giving up" >&2
      return 1
    fi
    [ "$waited" -eq 0 ] && echo "deploy: another $ZEUS_ROLE deploy is running on ks-b, waiting for it"
    sleep 10
    waited=$((waited + 10))
  done
  deploy_lock_held="true"

  live=$(ssh "$REMOTE_USER_HOST" "cat '$DEPLOY_MARKER' 2>/dev/null || true")
  if [ -n "$live" ] && [ "$live" != "$(git rev-parse HEAD)" ]; then
    if ! git cat-file -e "${live}^{commit}" 2>/dev/null || git merge-base --is-ancestor HEAD "$live"; then
      echo "deploy: a newer commit (${live:0:7}) is already live — this $ZEUS_ROLE deploy is skipped"
      exit 0
    fi
  fi
}

release_turn() {
  [ "$deploy_lock_held" = "true" ] && ssh "$REMOTE_USER_HOST" "rmdir '$DEPLOY_LOG_DIR/.deploy-lock-$ZEUS_ROLE'" 2>/dev/null
  return 0
}

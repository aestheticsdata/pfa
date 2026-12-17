#!/usr/bin/env bash
# Installs PFA's vhost on ks-b as /etc/nginx/conf.d/pfa.conf (PFA-315). Run from the laptop.
#
#   deploy/installVhost.sh
#
# Keeps the vhost it replaces as /etc/nginx/pfa.conf.previous (outside conf.d, so nginx never loads
# it), runs `nginx -t` on the whole configuration before the reload, and puts the previous vhost back
# if the test fails, if /api/health does not answer 200, or if /api/metrics is readable afterwards.
# Safe to run again.
set -Eeuo pipefail

REMOTE="${PFA_HOST:-ks-b}"
SITE="https://pfa.1991computer.com"
SOURCE="$(cd "$(dirname "${BASH_SOURCE[0]}")/nginx" && pwd)/pfa.conf"

scp -q "$SOURCE" "$REMOTE:/tmp/pfa.nginx.conf"

ssh "$REMOTE" SITE="$SITE" 'bash -s' << 'REMOTE_SCRIPT'
set -Eeuo pipefail
trap 'rm -f /tmp/pfa.nginx.conf' EXIT

CONF=/etc/nginx/conf.d/pfa.conf
PREVIOUS=/etc/nginx/pfa.conf.previous

restore() {
  if sudo test -f "$PREVIOUS"; then sudo install -m 644 -o root -g root "$PREVIOUS" "$CONF"; else sudo rm -f "$CONF"; fi
  sudo nginx -t >/dev/null 2>&1 && sudo systemctl reload nginx
}

if sudo cmp -s /tmp/pfa.nginx.conf "$CONF"; then
  echo "vhost already in place: nothing to do"
else
  if sudo test -f "$CONF"; then sudo cp -p "$CONF" "$PREVIOUS"; else sudo rm -f "$PREVIOUS"; fi
  sudo install -m 644 -o root -g root /tmp/pfa.nginx.conf "$CONF"
  if ! sudo nginx -t 2>&1 | tail -2; then
    restore
    echo "❌ nginx -t failed: the previous vhost is back in place" >&2
    exit 1
  fi
  sudo systemctl reload nginx
  echo "vhost installed, nginx reloaded (previous copy: $PREVIOUS)"
fi

sleep 1
health=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$SITE/api/health")
metrics=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$SITE/api/metrics")
if [ "$health" != "200" ] || [ "$metrics" != "403" ]; then
  restore
  echo "❌ /api/health → $health, /api/metrics → $metrics (want 200 and 403): the previous vhost is back in place" >&2
  exit 1
fi
echo "✅ /api/health → 200, /api/metrics → 403"
REMOTE_SCRIPT

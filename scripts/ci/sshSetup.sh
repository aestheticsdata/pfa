#!/usr/bin/env bash
# Lets a CI step reach ks-b the way the laptop does: `ssh debian@ks-b`, which is the address both
# deploy scripts use. Run at the start of every step that needs it (each step is a new container).
#
# KS_B_DEPLOY_KEY is the Operon secret `ks_b_deploy_key` (OPE-112). On ks-b, its public half is in
# ~debian/.ssh/authorized_keys as `operon-pfa-api-image`, with `from=` limited to the runners' own
# addresses (ks-b, clio and thalia) and no forwarding, so the key is useless anywhere else.
set -Eeuo pipefail

: "${KS_B_DEPLOY_KEY:?the ks_b_deploy_key secret is not available to this step}"

# ks-b's public address: from a container on ks-b that is ks-b itself; from clio or thalia, across the network.
KS_B_HOST="51.75.118.52"
# Pinned rather than learnt on first contact: a step must never trust whatever answers.
KS_B_HOST_KEY="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIA1XGwgVY4A2H2I3TBnxVFqdFHLsG5OudiuS/XktSoUB"

mkdir -p ~/.ssh
chmod 700 ~/.ssh
printf '%s\n' "$KS_B_DEPLOY_KEY" > ~/.ssh/ks_b_deploy
chmod 600 ~/.ssh/ks_b_deploy
printf 'ks-b,%s %s\n' "$KS_B_HOST" "$KS_B_HOST_KEY" > ~/.ssh/known_hosts

cat > ~/.ssh/config <<EOF
Host ks-b
  HostName $KS_B_HOST
  User debian
  IdentityFile ~/.ssh/ks_b_deploy
  IdentitiesOnly yes
  StrictHostKeyChecking yes
  BatchMode yes
EOF

ssh ks-b true
echo "ssh to ks-b: ok"

#!/usr/bin/env bash
# Lets PFA tell Keepsake about its demo accounts (PFA-358). Run by the owner, from the laptop, in a terminal:
#
#   deploy/provisionKeepsake.sh
#
# It asks for the key that Keepsake showed (Apps, then Connect an app), without showing it. The key leaves through
# standard input: it is never an argument, so no list of processes, shell history or log has it. Keepsake is asked
# whether it knows the key, then KEEPSAKE_URL and KEEPSAKE_KEY are written in pm2's ecosystem.config.js on ks-b.
# The new file is loaded and compared before it takes the place of the other: nothing else may differ.
# Safe to run again: another key replaces the one before.
set -Eeuo pipefail

REMOTE="${PFA_HOST:-ks-b}"

key=""
[ ! -t 0 ] || printf 'The key that Keepsake gave for PFA (not shown): ' >&2
IFS= read -rs key || true
[ ! -t 0 ] || echo >&2
# As Keepsake makes them. It also keeps out what bash, curl or JavaScript would read as something else.
if ! [[ "$key" =~ ^keepsake_[A-Za-z0-9_-]+$ ]]; then
  echo "❌ a key of Keepsake starts with keepsake_: nothing changed" >&2
  exit 1
fi

# `printf` is bash's own: no process is started with the key.
{ printf 'KEEPSAKE_KEY=%s\n' "$key"; cat << 'REMOTE_SCRIPT'; } | ssh "$REMOTE" 'bash -s'
set -Eeuo pipefail
export PATH="$HOME/.npm-global/bin:$HOME/.local/share/pnpm:/usr/local/bin:/usr/bin:/bin:$PATH"

KEEPSAKE_URL=https://keepsake.1991computer.com
SETTINGS=/var/www/pfa/ecosystem.config.js

fail() { echo "❌ $1: nothing changed" >&2; exit 1; }

[ -f "$SETTINGS" ] || fail "$SETTINGS is not there"

# A sign of life, as the API gives each day. curl reads the key on its standard input.
code=$(printf 'header = "authorization: Bearer %s"\n' "$KEEPSAKE_KEY" |
  curl -s -o /dev/null -w '%{http_code}' --max-time 10 -X POST -K - "$KEEPSAKE_URL/api/apps/v1/sign-of-life") || true
[ "$code" = 204 ] || fail "Keepsake answers $code, not 204 (401 is a wrong key, 000 no answer)"
echo "  ok: Keepsake accepts the key"

WRITE=$(cat << 'NODE'
const fs = require("node:fs");
const { isDeepStrictEqual } = require("node:util");
const [file, url] = process.argv.slice(1);
const key = fs.readFileSync(0, "utf8").trim();
const next = file.replace(/\.js$/, `.keepsake-${process.pid}.js`);
const fail = (why) => {
  fs.rmSync(next, { force: true });
  console.error(`❌ ${why}: nothing changed`);
  process.exit(1);
};
/** The settings as pm2 reads them, Keepsake's apart. */
const read = (path) => {
  const config = structuredClone(require(path));
  const keepsake = config.apps.map(({ env_production: env = {} }) => {
    const { KEEPSAKE_URL, KEEPSAKE_KEY } = env;
    delete env.KEEPSAKE_URL;
    delete env.KEEPSAKE_KEY;
    return { KEEPSAKE_URL, KEEPSAKE_KEY };
  });
  return { config, keepsake };
};
// An error of JavaScript would show the line at fault, and a secret with it.
process.on("uncaughtException", (error) => fail(`${file} could not be changed (${error.name})`));

const text = fs.readFileSync(file, "utf8").replace(/^[ \t]*KEEPSAKE_(URL|KEY):.*\n/gm, "");
const START = /^const prodConfig = \{[ \t]*\n/gm;
if (text.match(START)?.length !== 1) fail(`${file} has no single "const prodConfig = {"`);
const lines = `  KEEPSAKE_URL: ${JSON.stringify(url)},\n  KEEPSAKE_KEY: ${JSON.stringify(key)},\n`;
// Created with the other's rights: nobody else can read it, even for a moment.
const { mode } = fs.statSync(file);
fs.writeFileSync(next, text.replace(START, (start) => start + lines), { mode: 0o600, flag: "wx" });
const [before, after] = [read(file), read(next)];
if (!isDeepStrictEqual(before.config, after.config)) fail("something else would change");
if (!after.keepsake.some((it) => it.KEEPSAKE_URL === url && it.KEEPSAKE_KEY === key)) fail("pm2 would not read the key");
fs.chmodSync(next, mode & 0o777);
fs.renameSync(next, file);
NODE
)
printf '%s' "$KEEPSAKE_KEY" | node -e "$WRITE" "$SETTINGS" "$KEEPSAKE_URL"

echo "✅ PFA may tell Keepsake. The API reads the key once it is reloaded:"
echo "   ssh ks-b 'cd /var/www/pfa && pm2 reload ecosystem.config.js --env production'"
REMOTE_SCRIPT

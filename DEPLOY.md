# PFA Deployment – Required Configuration

## Dev vs Prod Differences

| | Dev | Prod |
|---|---|---|
| Front | localhost:3000 | Static (nginx) |
| API | `NEXT_PUBLIC_REMOTE_HOST_FROM_LOCALHOST` (e.g. pfa.1991computer.com) | `/api` (same origin, nginx proxy) |
| Cookie | Cross-origin, CORS | Same-origin |

## Nginx – Critical Configuration for Session Cookie

The `pfa.sid` (httpOnly) cookie must be set correctly. For this, nginx **must** forward these headers to the Nest backend:

```nginx
location /api {
  proxy_pass http://127.0.0.1:6100;
  proxy_http_version 1.1;
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
}
```

- **`X-Forwarded-Proto`**: required for the `Secure` cookie to be accepted over HTTPS
- **`Host`**: ensures the cookie is set for the correct domain

## Nginx vhost (PFA-315)

The vhost is in the repo: [`deploy/nginx/pfa.conf`](deploy/nginx/pfa.conf) is the source of
`/etc/nginx/conf.d/pfa.conf` on ks-b; never edit the server's copy. Install it from the laptop:

```bash
deploy/installVhost.sh
```

It keeps the replaced vhost as `/etc/nginx/pfa.conf.previous`, runs `nginx -t` before the reload,
and puts the previous vhost back if the test fails, if `/api/health` does not answer 200 or if
`/api/metrics` is readable afterwards. A merge does not install it: Operon deploys the API and the
front, not nginx.

## Nginx – /api/metrics stays private (IKN-2)

`GET /api/metrics` (Prometheus text) is meant for the Iknos collector, which scrapes
`127.0.0.1:6100` directly on the server — it must not be readable from the internet. The vhost
(`deploy/nginx/pfa.conf`, PFA-315) carries this block before the `location /api/` one:

```nginx
location ~* ^/api/metrics {
  deny all;
}
```

Not `location = /api/metrics`: Express serves the same route for `/api/metrics/` and any case
variant (`/api/METRICS`), and an nginx exact match would let every one of those fall through to
the `location /api` proxy. The case-insensitive regex covers them all, and regex locations are
checked before plain prefix locations, so `location /api` never sees these paths.

The API refuses it too (PFA-316): `LoopbackOnlyGuard` answers 404 unless the request reached
`127.0.0.1:6100` over a loopback socket **and** carries none of `X-Forwarded-For`, `X-Real-IP`,
`Forwarded` — which nginx sets on every `/api/` request it forwards. So a vhost that loses the
rule above no longer publishes the numbers, and the collector's direct scrape is untouched.

`GET /api/health` stays public: it is the uptime probe, and carries no user data.

## /api/docs-json is public (PFA-314)

`GET /api/docs-json` is the API's OpenAPI document, read by Itinera. It goes through the plain
`location /api/` proxy: no nginx rule and no session needed. There is no Swagger UI: `/api/docs`
redirects (302) to PFA's reference page in Itinera, `https://itinera.1991computer.com/reference/pfa`
(PFA-317).

## Release marker (release.json)

`deploy-api.sh` writes `release.json` (version, commit, branch, deployedAt) next to
`package.json` in each release. The API reads it at startup to expose `app_build_info` in
`/api/metrics` and the `version` field of `/api/health`. If the file is missing the series is
simply absent and health reports `version: null` — nothing breaks, the UI shows `—`.

## Nest Environment Variables (nest-api/.env)

| Variable | Description |
|----------|-------------|
| `FRONTEND_URL` | Front URL (e.g. `https://pfa.1991computer.com`) – used for CORS |
| `COOKIE_SECURE` | If the site is **HTTP** (no SSL), set `COOKIE_SECURE=false` so the cookie can be set |
| `SESSION_SECRET` | Secret for signing the session |

### Mailboxes of the demo accounts (PFA-351)

Optional: without these settings the API behaves as before, and the admin says nothing of a mailbox.
All seven go together; a partial set stops the start-up and names what is missing.

| Variable | Description |
|----------|-------------|
| `POSTWELL_URL` | Postwell's public address (`https://…`), without a path |
| `POSTWELL_API_KEY` | PFA's key, from Postwell's administration |
| `POSTWELL_SMTP_HOST`, `POSTWELL_SMTP_PORT` | Postwell's mail port, as PFA's server reaches it. No TLS there: private network only, never the internet |
| `POSTWELL_SMTP_LOGIN`, `POSTWELL_SMTP_PASSWORD` | PFA's SMTP credentials, from the same place |
| `MAIL_FROM` | The address the welcome email comes from |

`FRONTEND_URL` must be the site's real address: the email's demo link starts with it.

PFA and Postwell are on two servers. The API goes over HTTPS. The mail port goes through an SSH tunnel, kept up
by pm2 on PFA's server (`pfa-postwell-tunnel`, like `iknos-tunnel`): it listens on `127.0.0.1:9325`, so
`POSTWELL_SMTP_HOST=127.0.0.1` and `POSTWELL_SMTP_PORT=9325`. Its own key (`~/.ssh/pfa-postwell-tunnel`) opens that
one port on the other side, and no shell. With the tunnel down, only the welcome email is lost. To undo it:
`pm2 delete pfa-postwell-tunnel && pm2 save`, then remove its line from Postwell's server `~/.ssh/authorized_keys`.

Migration `17_demo_mailbox` (nullable columns) is applied by hand **before** the merge, whether the
settings are there or not: the new API reads those columns. The previous version ignores them.

### Telling Keepsake (PFA-358)

Keepsake is the owner's registry of the accounts made in every app. Optional: without these two settings nobody is
told, and nothing else changes. One without the other stops the start-up. They live in pm2's `ecosystem.config.js`.

| Variable | Description |
|----------|-------------|
| `KEEPSAKE_URL` | Keepsake's public address (`https://…`), without a path |
| `KEEPSAKE_KEY` | PFA's key, shown once by Keepsake |

**By the owner**, from the laptop, for the first key and for each new one:

1. In Keepsake: Apps, Connect an app, PFA. Copy the key.
2. `deploy/provisionKeepsake.sh` asks for it without showing it, tries it, and writes both settings on ks-b.
3. Make the API read it: `ssh ks-b 'cd /var/www/pfa && pm2 reload ecosystem.config.js --env production'`

The API then sends by itself the demo accounts that are there, and gives a sign of life at each start and once a day.
What changes while the settings are not there is sent when they are. `nest-api/deploy-api.sh` copies the laptop's own
`nest-api/ecosystem.config.js` over the server's when there is one: after such a deploy, run steps 2 and 3 again.

Migration `18_keepsake_news` (two columns with a default) is applied by hand **before** the merge, whether the settings
are there or not: the new API reads and writes those columns. The previous version ignores them.

To send every account again, for a Keepsake that lost them: `UPDATE DemoAccounts SET keepsakePending = true WHERE
deletedAt IS NULL;`. It leaves within seconds.

### Reports to Zeus (COS-422, PFA-356)

The API tells Zeus, the fleet's console, about its scheduled jobs and its calls to other servers.

| Kind | Name in Zeus | What it is | What is a failure |
|------|--------------|------------|-------------------|
| Cron | `demo-cleanup` | The end of the demo accounts, every ten minutes (`0 */10 * * * *`) | An account that could not be deleted, or an error |
| Cron | `keepsake-sign-of-life` | At each start and once a day (`0 0 * * *`, UTC), tried again an hour after a failure | Keepsake did not take it |
| Service | `postwell` | Postwell's API: the demo accounts' mailboxes | No answer, a refusal, or an answer PFA cannot use. Deleting a mailbox that is already gone is not one |
| Service | `postwell-smtp` | The welcome email, through the tunnel | A message that was not taken |
| Service | `receipts-backup` | The copy of the receipts on the backup server, over SFTP | A copy or a deletion that did not work. Deleting what is not there is not one |
| Service | `keepsake` | Keepsake's API: the news of the demo accounts, and the sign of life | No answer, or a refusal. Deleting an account it never heard of is not one |

A failed call is told at once, ten a minute at most; the number of calls goes out every five minutes and
at each stop. Only codes and statuses leave, never an address, a label or an amount. With several workers
(PFA-312), the cluster's primary process counts for all of them.

| Variable | Description |
|----------|-------------|
| `ZEUS_INGEST_URL` | `http://127.0.0.1:6600/api/cron-runs` on ks-b. No default: unset, nothing is reported |
| `ZEUS_INGEST_TOKEN` | Zeus's own `ZEUS_INGEST_TOKEN`. Unset, nothing is reported |
| `ZEUS_APP_NAME` | PFA's name in Zeus's registry; `pfa` when unset |

They live in pm2's `ecosystem.config.js`, not in `nest-api/.env`, which the primary process does not read.
All three are already there: a deploy is enough.

## If It Works in Dev but Not in Prod

1. **Check the cookie in DevTools**: Network tab → POST `/api/users` (login) request → Response Headers → is `Set-Cookie` present?
2. **If no Set-Cookie**: issue on Nest or proxy side (missing headers)
3. **If Set-Cookie present but cookie not stored**: likely `Secure` on an HTTP site → add `COOKIE_SECURE=false` in `.env`
4. **If cookie stored but requests return 401**: `withCredentials` must be `true` (already configured in `useRequestHelper.js`)

## Deploy changelog

Each successful deploy appends an entry (newest first) to a per-app text log listing the commits that
ship in that version, with their Linear ticket numbers:

| App | URL | File on server |
|-----|-----|----------------|
| Front | `https://pfa.1991computer.com/deploys-front.txt` | `/var/www/pfa/deploy-logs/deploys-front.txt` |
| API | `https://pfa.1991computer.com/deploys-api.txt` | `/var/www/pfa/deploy-logs/deploys-api.txt` |

Both URLs are protected by HTTP Basic Auth. The logs live at a stable path outside the release
directories, so they survive the atomic release switch. Only the commits added **since that app's
previous deploy** are recorded (tracked via `/var/www/pfa/deploy-logs/.last-<app>` marker files).

### One-time server setup

```bash
# 1. Create the Basic Auth credentials (needs apache2-utils)
htpasswd -bc /var/www/pfa/deploy-logs/.htpasswd <user> <password>
```

```nginx
# 2. Add to the nginx server block (same file that proxies /api).
#    Exact-match locations, so they take priority over the Next proxy and expose ONLY these two files.
location = /deploys-front.txt {
  alias /var/www/pfa/deploy-logs/deploys-front.txt;
  default_type text/plain; charset utf-8;
  add_header X-Robots-Tag "noindex, nofollow" always;
  add_header Cache-Control "no-store" always;
  auth_basic "PFA deploys";
  auth_basic_user_file /var/www/pfa/deploy-logs/.htpasswd;
}
location = /deploys-api.txt {
  alias /var/www/pfa/deploy-logs/deploys-api.txt;
  default_type text/plain; charset utf-8;
  add_header X-Robots-Tag "noindex, nofollow" always;
  add_header Cache-Control "no-store" always;
  auth_basic "PFA deploys";
  auth_basic_user_file /var/www/pfa/deploy-logs/.htpasswd;
}
```

```bash
# 3. Reload nginx
sudo nginx -t && sudo systemctl reload nginx
```

### First run

- **Front**: automatic — the current live commit is read from the newest `public_html/releases/` folder,
  so the first entry already shows the correct delta.
- **API**: the API deploy leaves no hash on the server, so the first run seeds the marker and prints a
  labeled *last 10 commits* baseline. To make even that first entry a precise delta, pass the currently
  deployed commit once: `PFA_SINCE=<hash> ./nest-api/deploy-api.sh`.

Every deploy after the first is fully automatic for both apps.

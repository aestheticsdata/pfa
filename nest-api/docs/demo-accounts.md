# Recruiter demo accounts (PFA-337)

The admin (the account `ADMIN_EMAIL` names, PFA-336) generates one demo account per recruiter from
`/admin` in the front. Public sign-up stays closed.

## What a creation makes

`POST /api/admin/demo-accounts` (admin only, CSRF), every field optional:
`label`, `recipientName`, `linkedinUrl` (http/https URL), `contactEmail`, `notes`, `lifetimeHours`
(whole hours, 1 to 4320 = 6 months, default 168).

In one transaction (`PrismaDemoAccountRepository.provision`):

- a `Users` row with `isDemo = true`, name `Demo`, language `fr`, login
  `demo-<number>-<tag>@pfa-demo.test` (reserved `.test` domain) and a random password, bcrypt-hashed;
- a `DemoAccounts` row: recipient info (private to the admin, never exposed to the demo account),
  lifetime, the link token's SHA-256 (`tokenHash`, what a visit looks up) and its AES-256-GCM
  cipher (`tokenCipher`, key derived from `SESSION_SECRET` by HKDF, so the admin can copy the same
  link again; rotating the secret only stops the copy again, never the link);
- the sample data: the same city life as `scripts/seed.ts`
  (`src/contexts/identity/infrastructure/sample-data/`), from January 1 of the current year up to
  today, on categories of its own, with a 5,000 € budget and the recurring charges every month. No
  receipts, no groups. `DemoAccounts.seededThrough` records the last day written.

The answer carries the plain password and the link path (`/demo/<token>`); neither is logged. The
front puts its own origin in front of the path.

Both can be copied again while the account can be used (PFA-343): the token is sealed in
`tokenCipher`, the password in `passwordCipher` (AES-256-GCM, a key derived from `SESSION_SECRET`).
`GET /admin/demo-accounts/:id/link` and `GET /admin/demo-accounts/:id/credentials` reveal them, and
the list carries each live account's `login`, `hasPassword`, and (PFA-344) its `linkPath` and
`password`, shown in full on the admin's desktop row. An account made before PFA-343 has
no `passwordCipher`: `POST /admin/demo-accounts/:id/password` issues a new password (the link is
untouched, the old password stops working). All three check the account is a live demo account,
never the admin or a normal account; a deletion clears both ciphers. Keeping the password sealed
exposes nothing more than the link already does: either one opens the account.

At most 10 live demo accounts (not yet used, or within their lifetime): an eleventh is refused with
409 `{ code: "DEMO_LIMIT_REACHED", max: 10 }`.

## Getting in

- **Link**: the public front page `/demo/<token>` posts the token to `POST /api/demo/sessions`
  (in the body, so it stays out of access logs). Wrong tokens are counted per address
  (`pfa-demo-link-failures:<ip>` in Redis, sign-in throttle budget) and answered 429 past it.
- **Password**: the normal sign-in, `POST /api/users`.

Either way, every sign-in tops the sample data up to today
(`PrismaDemoAccountRepository.topUpSampleData`): from the day after `seededThrough`, the same
generator as `scripts/seed.ts --top-up`, so a few days of spendings and, in a new month, its budget
and recurring charges. It reads back what the account holds, so a month never gets a second budget
or set of charges, and it claims the days by moving `seededThrough` with a conditional update
before writing, so two sign-ins at once add them once. A second sign-in the same day adds nothing; a
session left open across midnight is topped up at the next sign-in. The top-up refuses any account
whose `Users.isDemo` is false (a hard check in the same transaction): the admin's and normal
accounts are never seeded.

Sample rows are written by the repository adapter straight to the tables, never through the
spending use cases: they are no user action, so the quotas (PFA-338) and the activity log
(PFA-339, below), kept by those use cases, never see them.

The first sign-in, by link or password, sets `firstUsedAt`, which starts the lifetime; later ones change
nothing. An unused link never expires. The link keeps working on repeat visits until the account is
past its lifetime or deleted; after that both the link (401) and the password (403) are refused.

## Quotas (PFA-338)

What a demo account may do over its whole lifetime, in `src/platform/config/demo-quotas.ts`:

| Quota | Limit | Counted on |
|---|---|---|
| Creations | 4 per kind of item | `POST /spendings`, `/spendings/groups` (and `merge`), `/recurrings` (and `copy`), `/exceptionals`; a new category typed in a modal |
| Edits | 1 per item, sample or created | `PUT` of a spending, group, recurring, exceptional, category, receipt lines; `PATCH`/merge of a store or product type |
| Settings | 4 per setting | the weekly ceiling and the month's initial amount (`POST /dashboard`, `PUT /dashboard/:id`, each field on its own) |
| Images | 3, 10 MB each | `POST /spendings/upload`, `POST /spendings/receipts` |

Deleting is free and never gives a slot back. The admin's account and normal accounts have no quota.

**One place.** A route declares what it counts with `@DemoQuota(...)`; the global
`DemoQuotaInterceptor` claims it before the route runs. It is global so it runs before a route's
own interceptors: a refused upload is answered before multer stores the file. Categories are only
born inside a spending's or a recurring's save, so `CategoriesService.findOrCreate` claims their
quota through the `CategoryCreationQuota` port.

**Atomic.** `DemoQuotaUsage` holds one row per usage. A claim runs in one transaction that first
locks the account's `Users` row (`SELECT isDemo … FOR UPDATE`, which also tells a normal account
apart), counts, then writes all the request's rows or none: parallel requests at the limit wait for
each other and never exceed it. An edit's row carries the item ID under a unique key. If the route
then fails (validation, not found, a category quota), the interceptor deletes the rows it claimed,
so a failed request costs nothing. A claim is a unit of work (PFA-341): the category claim joins
the use case's transaction, which already holds that `Users` lock, so it never waits on its own
request, and a rolled-back use case takes it back. `test/demo-quota-ledger.e2e-spec.ts` checks all
of this on MariaDB in CI (`ci-db`).

**Refused** is a 429 `{ code: "DEMO_QUOTA_REACHED", action, item, used, max }` (not 403: the front
reads a 403 on a write as a stale CSRF token and retries); an image over 10 MB is a 400
`{ code: "DEMO_IMAGE_TOO_LARGE", maxBytes }`. The session records `isDemo` at sign-in, so the
interceptor skips the database for every other account.

`GET /api/demo/me` carries the quota card (`quotas`), and every line of `GET /api/admin/demo-accounts`
the same figures (null once the account is deleted). Sample data never writes to `DemoQuotaUsage`.

## Other routes

- `GET /api/admin/demo-accounts`: demo accounts only, newest first, with `status`
  (`pending` / `active` / `expired` / `deleted`) and `deletesAt`.
- `PATCH /api/admin/demo-accounts/:id`: any recipient field (null clears it) and the lifetime, which
  moves the deletion date.
- `GET /api/admin/demo-accounts/:id/link`: the same link again, while the account can be used.
- `GET /api/demo/me`: the demo account's own `lifetimeHours`, `firstUsedAt`, `deletesAt` (the banner),
  and its `quotas` (the dashboard's card).

A demo account has the `user` role, so `AdminGuard` answers 403 on every `/admin/*` route; it has no
route to change its email or password, and the front hides "change password".

## Deletion (PFA-340)

- **By hand**: `DELETE /api/admin/demo-accounts/:id` (admin only, CSRF), at any time, used or not.
- **At the end of its lifetime**: `DemoCleanupCron` runs every 10 minutes (`0 */10 * * * *`, on the
  cron-leader worker, reported to Zeus as `demo-cleanup`) and deletes every account past
  `firstUsedAt + lifetimeHours`. Unused links are kept; extending the lifetime postpones it. One
  failure is logged and retried at the next run, the others go on.

Both go through `DemoAccountsService.remove`, reached by the demo row's id only. In one unit of work
(`PrismaDemoAccountRepository.erase`, PFA-341: row locked, retried once on a lock conflict), scoped by the user's id: receipt proposals, spendings (their
receipt lines go with them), groups, recurrings, dashboards, exceptionals, stores, product types,
categories, the quota ledger, the activity log and notices (by the demo row's id, PFA-339), then the user under `isDemo = true AND role = 'user'`. The user is checked against that
same filter before any write, and the service checks it first too: the admin and any normal account
are refused (404) and nothing is deleted, whatever id is passed or whatever a row points at. The
`DemoAccounts` row stays for the list as `deleted`: `userID` null, `deletedAt` set, the link
forgotten (empty cipher, a hash no token was made for). Then the sessions are revoked and the
receipts folder removed, on disk and on the backup (`LocalAccountFiles`; a backup that cannot be
reached is logged, the rows being gone already).

A table added later that holds rows per user must be added to `deleteOwnedRows` in
`prisma-demo-account.repository.ts`.

## Mailbox (PFA-351)

With the `POSTWELL_*` settings and `MAIL_FROM` (all or none, see `DEPLOY.md`), each account comes with a
mailbox in Postwell, the owner's mail app. Without them nothing changes and no answer mentions one.

- **Made after the account**, outside its transaction (`DemoMailboxesService.obtain`, 3 s at most). When
  Postwell is silent, full (30 live demo mailboxes per app) or refuses, the account simply has none yet:
  the creation's answer and the list carry `mailbox: null`, and `POST /api/admin/demo-accounts/:id/mailbox`
  (admin, CSRF) asks again; 409 `{ code: "DEMO_MAILBOX_UNAVAILABLE" }` when it still fails. Asking twice
  gives the same mailbox, so a lost answer costs nothing.
- **Kept on the row** (`mailbox*` columns, migration `17_demo_mailbox`): the link and the password are
  sealed like the account's own. The admin gets `{ address, url, password }`; the login is the address.
- **What Postwell is told**: the demo row's id, the label (`PFA demo #<number>` without one), the
  language and the end. Never the recipient's name, email or notes.
- **Its end is the account's.** Sent again in the background after the first sign-in and after an edit.
  Postwell takes 180 days at most, and an unused link never expires: the furthest end is then sent, and
  moved on once a day. `mailboxEndsAt` is the end Postwell was last told.
- **Deleted after the account**, by hand or by the job. The deletion wipes everything of the mailbox
  but its id, which stays until Postwell confirms (404 included).
- **Repair**: `DemoCleanupCron` ends with `DemoMailboxesService.repair`, which sends the ends that are
  no longer right and tries the failed deletions again. Its failures are logged, never the job's.
- **Welcome email**: once, when the first mailbox is kept, over SMTP and in the background: what PFA is,
  the demo link, how long the account lasts. A failure is logged and not tried again.

No address, link, login or password of a mailbox is ever logged.

## Keepsake (PFA-358)

With `KEEPSAKE_URL` and `KEEPSAKE_KEY` (see `DEPLOY.md`), Keepsake, the owner's registry of accounts, hears of every demo
account. They are the only accounts that the owner makes here: sign-ups and bots are never told, nor the admin's account.

- **A mark, no queue.** A change that Keepsake shows sets `keepsakePending` and `keepsakeChangedAt` on the row, in its
  own transaction (`markChanged` in `prisma-demo-account.repository.ts`): creation, edit, new password, first mailbox,
  first sign-in (the end is known from then on), deletion by hand or by the job. A new write of the repository that
  changes what is told must call it too.
- **Sent by `KeepsakeCron`**, every 15 seconds on the cron-leader worker: the account is read again when it leaves, whole,
  with `keepsakeChangedAt` as `happenedAt`, the same at each try. The mark goes only if nothing changed meanwhile.
- **What is told**: the demo row's id, the name of the admin's list (label, else recipient, else the number), the login,
  the dates, the password, the demo link and the mailbox. A secret that PFA cannot read is left out. Never the notes, the
  contact address or the LinkedIn page. A deletion tells the id only.
- **Refusals**: 400 and 413 are given up until the next change, and logged; 401 rests an hour, or until a sign of life is
  taken; 429 rests as long as asked; anything else is tried later and later, 30 minutes at most, for ever. The waits are in
  memory: a restart tries everything at once.

## Activity log and notices (PFA-339)

Every write use case reports what it did to the shared-kernel port `ActivityLog`
(`src/shared-kernel/activity-log.ts`): action (`ACTIVITY_ACTION`), subject (`ACTIVITY_SUBJECT`), label,
and the record's values `before` and `after` (plain values; a `categoryId` is stored as the category's
name). `DemoActivityService` implements it: for an account that is not a demo account it does nothing,
for a demo account it writes a `DemoActivities` row. The adapter writes through the open transaction
(PFA-341), so an entry commits or rolls back with the change it describes. A logging failure is logged
and swallowed, never turned into a 500 for an action already saved.

- Sample rows (creation and top-up) never reach the port: the repository adapter writes them.
- Sign-ins: `firstSignIn` / `signedIn` with the method (`link`, `password`); `signInRefused` for a known
  demo account's link after its lifetime and for a wrong password on a demo login. An unknown token names
  no account and is not logged.
- Nothing about the visitor is kept: no address, no browser. The tables have no such column.
- Quota refusals (`quotaRefused`, with the quota, item, used and max): logged by `DemoQuotaInterceptor`
  through `DemoQuotasService.refused`, for its own refusals and for one the route hit (a new category).
  It runs once the request has unwound, so the entry is not rolled back with the refused transaction.

Notices (`DemoNotifications`): the first sign-in is a notice of its own; every other action except a
plain sign-in joins the account's open burst (last action less than 15 minutes ago) or opens a new one.
A burst counts its actions in `summary` (`{ "created.spending": 2 }`) and becomes unread again when an
action joins it. A notice with a quota hit, a refused sign-in or an image is a warning.

Routes, admin only (`SessionAuthGuard` + `AdminGuard`):

- `GET /api/admin/demo-accounts/:id/activity`: the account, its log oldest first, the images it sent.
- `GET /api/admin/demo-accounts/:id/images/:file`: `{ data }`, a data URL; only a file that account's log
  names (`DemoImageAccess` port in receipt-reading), 404 once it was replaced, removed or deleted.
- `GET /api/admin/notifications` (newest 50), `GET /api/admin/notifications/unread` (`{ count, warning }`,
  polled by the front's badge every minute), `POST /api/admin/notifications/read` (CSRF; `{ ids }` or all).

Migration `15_demo_activity`: the two tables, no foreign key.

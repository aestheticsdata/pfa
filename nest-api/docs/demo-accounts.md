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

The answer carries the plain password and the link path (`/demo/<token>`) **once**; neither is
logged. The front puts its own origin in front of the path.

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
(PFA-339), kept by those use cases, never see them.

The first sign-in, by link or password, sets `firstUsedAt`, which starts the lifetime; later ones change
nothing. An unused link never expires. The link keeps working on repeat visits until the account is
past its lifetime or deleted; after that both the link (401) and the password (403) are refused.

## Other routes

- `GET /api/admin/demo-accounts`: demo accounts only, newest first, with `status`
  (`pending` / `active` / `expired` / `deleted`) and `deletesAt`.
- `PATCH /api/admin/demo-accounts/:id`: any recipient field (null clears it) and the lifetime, which
  moves the deletion date.
- `GET /api/admin/demo-accounts/:id/link`: the same link again, while the account can be used.
- `GET /api/demo/me`: the demo account's own `lifetimeHours`, `firstUsedAt`, `deletesAt` (the banner).

A demo account has the `user` role, so `AdminGuard` answers 403 on every `/admin/*` route; it has no
route to change its email or password, and the front hides "change password".

Deleting accounts at the end of their lifetime, and by hand, is PFA-340: it clears `userID`, sets
`deletedAt` and keeps the row for the list.

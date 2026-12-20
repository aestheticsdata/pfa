# nest-api — SQL transactions: tutorial and reference

Reference for **PFA-341**. Two parts:

- **Part I — Tutorial** (§1–8): builds transactions up from nothing, on PFA's own data — what goes wrong
  without one, ACID, isolation, locking reads, deadlocks, how Prisma hides it all, and PFA's code before
  and after this ticket. Read it once, in order.
- **Part II — Reference** (§9–15): the mechanism, the audit of every transactional write, error codes,
  the retry policy, how to write a new one, the tests, the CI database. Come back to it.

An illustrated version, every diagram drawn, is [transactions.pdf](transactions.pdf) (source:
`docs/pdf/transactions.html`, rendered by headless Chrome), and in French
[transactions.fr.pdf](transactions.fr.pdf) (`docs/pdf/transactions.fr.html`).

---

## TL;DR

- A **transaction** groups SQL statements so that they all happen or none does: `BEGIN` … `COMMIT`, and
  `ROLLBACK` (or any error) undoes everything since `BEGIN`.
- InnoDB's default isolation level, **REPEATABLE READ**, gives each transaction one frozen snapshot to
  read. That protects reads, **not** "read, then write based on what I read": two requests can both read
  `count = 2`, both decide "under the limit", and both insert.
- The fix for read-then-write is a **locking read**, `SELECT … FOR UPDATE`: it reads the latest committed
  row and locks it until `COMMIT`. The second request waits, then reads the first one's result.
- Locks can **deadlock**. InnoDB detects it and rolls one transaction back (error 1213); the answer is to
  **retry** it.
- In PFA a use case wraps its work in `uow.run(async () => …)`. Repositories query through the open
  transaction without knowing it and lock what they load to change. A rollback that one retry did not fix
  becomes **409 `TRANSACTION_ABORTED`**, and the app says *« Opération non effectuée, rien n'a été
  modifié. Réessayer. »*

---

# Part I — Tutorial

## 1. What goes wrong without a transaction

Recording a spending in PFA, with a category typed in the modal, is two writes:

```sql
INSERT INTO Categories (ID, userID, name, color) VALUES ('c9', 'u1', 'Bakery', '#a00');
INSERT INTO Spendings  (ID, userID, date, label, amount, categoryID, …) VALUES ('s7', 'u1', …, 'c9', …);
```

By default MySQL runs in **autocommit**: each statement is committed the moment it succeeds. If the
second insert fails — a value too long, a lost connection, the process restarted by a deploy — the first
one is already permanent. The user sees an error, the spending is not there, and a category « Bakery »
exists that nobody created on purpose.

The second kind of problem needs no failure at all, only two requests at once. Editing a spending group
reads the group, computes its new lines, writes them. Open the same group in two tabs, save both:

1. tab A reads the group (3 lines), tab B reads the group (3 lines);
2. A removes a line and saves (2 lines);
3. B changes an amount and saves the 3 lines it read — **A's removal is gone**, silently.

Both requests were correct on their own. The bug is in how they interleaved. Fixing the first problem is
**atomicity**; fixing the second is **isolation** plus **locking**. This document is about both.

## 2. BEGIN, COMMIT, ROLLBACK

```sql
START TRANSACTION;           -- also spelled BEGIN
INSERT INTO Categories (…) VALUES ('c9', …);
INSERT INTO Spendings  (…) VALUES ('s7', …, 'c9', …);
COMMIT;                      -- both rows become visible to others, together

START TRANSACTION;
INSERT INTO Categories (…) VALUES ('c10', …);
INSERT INTO Spendings  (…) VALUES (…, 'no-such-category', …);   -- foreign key error
ROLLBACK;                    -- c10 disappears too: as if nothing happened
```

Until `COMMIT`, the new rows exist **only for this connection**: other connections do not see them. So a
transaction belongs to **one connection**. Send the second insert on another pooled connection and it is
in another transaction — or in none. Remember this for §7: it is the trap ORMs set.

What `ROLLBACK` really does: InnoDB writes every change to the row *and* keeps the previous version in the
**undo log**. Rolling back replays the undo log backwards. Committing writes a record to the **redo log**
and flushes it to disk; the changed pages themselves are written later.

## 3. ACID

| Letter | Guarantee | In PFA |
| --- | --- | --- |
| **A**tomicity | All the statements happen, or none does. | The category typed in the modal and the spending: both or neither. |
| **C**onsistency | Each commit takes the database from one valid state to another: foreign keys, unique keys, `NOT NULL` hold at every commit. | Deleting a category first sets `categoryID = NULL` on its spendings and recurrings, then deletes it — the foreign keys never break, seen from outside. |
| **I**solation | Concurrent transactions do not see each other's unfinished work. *How much* they see is the isolation level (§4). | Two tabs editing one group each work on their own view until they commit. |
| **D**urability | Once `COMMIT` returns, the data survives a crash (redo log on disk first). | A 201 on `POST /spendings` means the row exists even if the server dies the next second. |

**Atomicity** is what people mean by "put it in a transaction". **Isolation** is the one that bites,
because the default level does not give what intuition expects.

## 4. Isolation: anomalies and levels

### 4.1 The anomalies

| Anomaly | What happens | PFA example |
| --- | --- | --- |
| Dirty read | You read a row another transaction wrote but has not committed — and may roll back. | A budget total including a spending that is then rolled back. |
| Non-repeatable read | You read the same row twice and get two values: someone committed in between. | A report reading a month's budget at the start and the end of a computation. |
| Phantom | You run the same query twice and new rows appear. | `COUNT(*)` of a user's spendings, twice in one transaction, gives 4 then 5. |
| **Lost update** | Two transactions read the same value, both write a value computed from it; one write erases the other. | Two tabs editing one group (§1); two `+10` on one budget ending at `+10`. |
| **Write skew** | Two transactions read the same *set*, each writes something different that is fine alone; together they break a rule. | Demo quota (PFA-338): both read "2 of 3 used", both insert — 4 of 3. |

The first three are what the SQL standard's isolation levels are defined by. The last two are the ones
that hurt real applications, and **no default level prevents them**.

### 4.2 The four levels

| Level | Dirty read | Non-repeatable read | Phantom | Notes |
| --- | --- | --- | --- | --- |
| READ UNCOMMITTED | possible | possible | possible | Almost never used. |
| READ COMMITTED | — | possible | possible | Each *statement* sees what is committed when it starts. Postgres' and Oracle's default. |
| **REPEATABLE READ** | — | — | — for plain reads (snapshot) | **InnoDB's default, and PFA's.** |
| SERIALIZABLE | — | — | — | InnoDB turns every plain `SELECT` into `SELECT … FOR SHARE`: many more locks, waits and deadlocks. |

### 4.3 How REPEATABLE READ works: MVCC

InnoDB keeps old versions of each row (the undo log again). At a transaction's **first plain `SELECT`** it
takes a **read view**: the list of what was committed at that instant. Every later plain `SELECT` in the
transaction reads rows *as of that read view*, rebuilding old versions from the undo log when needed. That
is MVCC, multi-version concurrency control: **readers never block writers, writers never block readers.**

### 4.4 What it does not protect: the lost update

```
time  request A (+10)                    request B (+10)
 1    BEGIN; SELECT amount → 0
 2                                       BEGIN; SELECT amount → 0      ← same value
 3    UPDATE … SET amount = 10; COMMIT
 4                                       UPDATE … SET amount = 10; COMMIT   ← A's +10 is lost
```

Both ran in a transaction, at REPEATABLE READ, and one update is still lost: the snapshot made B's read
*stable*, not *current*. This exact scenario is an integration test ("lose one update without a lock"):
it ends at 10, not 20.

## 5. Locking reads

A **locking read** does what a plain `SELECT` does not: it reads the **latest committed** version (not
the snapshot), and **locks** what it read until the transaction ends.

| Statement | Lock | Others can still… | Others wait to… | Use it when |
| --- | --- | --- | --- | --- |
| `SELECT … FOR UPDATE` | exclusive (X) | read it with a plain `SELECT` (snapshot) | update, delete, or lock it in any mode | You read a row **to change it**, or to decide a write: counters, quotas, "is it still free?", an aggregate loaded to be saved. |
| `SELECT … FOR SHARE` (old spelling `LOCK IN SHARE MODE`) | shared (S) | read it, and share-lock it too | update, delete, or X-lock it | The row must **stay as it is** while you write elsewhere, and others may need the same: "the parent must still exist while I insert the child". |

With `FOR UPDATE`, §4.4 becomes:

```
time  request A                          request B
 1    BEGIN; SELECT … FOR UPDATE → 0
 2                                       BEGIN; SELECT … FOR UPDATE   ← waits for A
 3    UPDATE … = 10; COMMIT              (A's lock released)
 4                                       → reads 10; UPDATE … = 20; COMMIT
```

The integration test "take turns with SELECT … FOR UPDATE" ends at 20.

Worth knowing:

- **A lock lasts until `COMMIT` or `ROLLBACK`.** In autocommit a `FOR UPDATE` is useless — released at
  once — which is why PFA's `uow.lock()` does nothing outside a transaction.
- **InnoDB locks index records, not rows.** `WHERE ID = ?` on the primary key locks one record. A `WHERE`
  without a usable index scans and locks the whole table. Always lock by key.
- **Gap and next-key locks.** At REPEATABLE READ a locking read over a range also locks the *gaps*
  between index records, so nobody inserts into the range: that is how InnoDB stops phantoms for locking
  reads. You cannot lock a row that does not exist yet — but you can lock the gap where it would go, if
  there is an index on those columns.
- **No row to lock? Lock the parent.** `Categories` has no unique key on `(userID, name)`, so two tabs
  typing the same new category cannot be serialised on a category record. `findOrCreate` locks the
  **owner's `Users` row** instead: that user's category creations take turns. Test: "creates a category
  typed in two tabs at once only once".
- **Waiting has a limit.** `innodb_lock_wait_timeout` (50 s by default), then error **1205**. By default
  only that statement is undone, not the transaction; PFA rolls the whole thing back and retries once.
- **The other ways out** of read-then-write: an atomic `UPDATE … SET n = n + 1` (no read at all), a
  unique constraint (let the database refuse the duplicate), or **optimistic locking** — a `version`
  column and `UPDATE … WHERE ID = ? AND version = ?`, zero rows meaning "someone was faster". Optimistic
  suits long edits (a form open for minutes) where holding a lock is impossible. PFA's writes are short
  requests, so it locks pessimistically inside them.

## 6. Deadlocks and retries

A deadlock is a cycle of waits:

```
time  request A                                    request B
 1    SELECT … WHERE ID = 'x' FOR UPDATE  (holds x)
 2                                                 SELECT … WHERE ID = 'y' FOR UPDATE  (holds y)
 3    SELECT … WHERE ID = 'y' FOR UPDATE → waits B
 4                                                 SELECT … WHERE ID = 'x' FOR UPDATE → waits A   ⟲
```

InnoDB's deadlock detector sees the cycle at once, picks a victim (the transaction that is cheapest to
undo), **rolls it back whole**, and fails its statement with **1213** `ER_LOCK_DEADLOCK`. The other goes on.

- Under concurrency a deadlock is **normal**, not a bug. The rule: **the victim retries.** The other
  transaction has committed by then, so the retry usually passes at once.
- **Retry once, not forever.** A second deadlock in a row means real contention; tell the user rather
  than keep them waiting. Retry the *whole* transaction, never one statement: everything it read may have
  changed.
- **Make them rare:** take locks in the **same order** everywhere (PFA's catalog merges lock the source,
  then the target), keep transactions **short** (no HTTP call, no OCR, no file I/O inside), lock **by
  primary key**.
- `SHOW ENGINE INNODB STATUS` prints the latest deadlock: both transactions, what each held and wanted.

Test: "retries the deadlock victim once" builds exactly this cycle and checks both commit, with one retry.

## 7. Prisma: three ways to a transaction

Prisma never shows `BEGIN`.

### 7.1 Nested writes — implicit

```ts
await prisma.spendingGroups.create({ data: { …, spendings: { create: [lineA, lineB] } } });
```

One call writing several tables runs in a transaction by itself. Nothing in the code says so.

### 7.2 Batch — `$transaction([…])`

```ts
await prisma.$transaction([
  prisma.spendings.updateMany({ where: { categoryID }, data: { categoryID: null } }),
  prisma.categories.delete({ where: { ID: categoryID } }),
]);
```

`BEGIN`, the statements in order, `COMMIT` — or `ROLLBACK` if one fails. Good for **independent writes
known in advance**. It **cannot** read a value and decide the next write on it: every query is built
before the first one runs.

### 7.3 Interactive — `$transaction(async (tx) => …)`

```ts
await prisma.$transaction(async (tx) => {
  const [row] = await tx.$queryRaw`SELECT initialAmount FROM Dashboards WHERE ID = ${id} FOR UPDATE`;
  await tx.dashboards.update({ where: { ID: id }, data: { initialAmount: row.initialAmount + 10 } });
}, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, maxWait: 5_000, timeout: 15_000 });
```

Underneath: take **one connection** from the pool (waiting up to `maxWait`) → `SET TRANSACTION ISOLATION
LEVEL …` → `BEGIN` → hand the callback `tx`, a client **bound to that connection** → `COMMIT` when the
callback resolves, `ROLLBACK` when it throws or runs past `timeout` (P2028).

Two traps:

- **`prisma` instead of `tx` inside the callback** takes another pooled connection: outside the
  transaction, blind to its uncommitted rows, not rolled back with it. PFA removes the trap (§8.3).
- **No `findMany({ lock })`.** A locking read is raw SQL — `tx.$queryRaw` with the `Prisma.sql` tag, whose
  `${}` values are bound parameters, never concatenated: no injection.

## 8. PFA before and after PFA-341

### 8.1 Before

Seven repositories used the batch form, so each `save()` was atomic on its own:

```ts
// prisma-spending-group.repository.ts — before
async save(group: SpendingGroup) {
  await this.prisma.$transaction([
    group.isNew ? this.prisma.spendingGroups.create(…) : this.prisma.spendingGroups.update(…),
    this.prisma.spendings.deleteMany(…),        // removed lines
    ...kept.map((line) => this.prisma.spendings.update(…)),
    this.prisma.spendings.createMany(…),        // new lines
  ]);
}
```

But the **use case** around it was not one transaction:

```ts
// edit-spending-group.use-case.ts — before
const group = await this.groups.byId(command.groupId, command.ownerId);        // read: autocommit
const categoryIds = await resolveLineCategories(command.lines, …);            // may INSERT categories: autocommit
group.edit({ … });
await this.groups.save(group);                                                 // the batch transaction
```

Three separate transactions: the read, the category inserts, the save. A failure in `save` left the new
categories; two tabs saving overwrote each other (§1). And `findOrCreate` — `findByName ?? create` — let
two tabs create « Bakery » twice.

### 8.2 After — the use case

```ts
// edit-spending-group.use-case.ts — after
async execute(command: EditSpendingGroupCommand) {
  const group = await this.uow.run(() => this.edited(command));   // BEGIN … COMMIT around all of it
  await this.events.publish(group.pullEvents());                  // only after the commit
  return { success: true };
}
```

`edited()` is the old body, unchanged. `UnitOfWork` is a port in the shared kernel: the application layer
still knows nothing about Prisma.

### 8.3 After — the adapter

```ts
// prisma-unit-of-work.ts
export class PrismaUnitOfWork extends UnitOfWork {
  private readonly open = new AsyncLocalStorage<Db>();

  get db(): Db { return this.open.getStore() ?? this.prisma; }   // the transaction's client inside, the plain one outside

  async run<T>(work: () => Promise<T>) {
    if (this.open.getStore()) return work();                     // nested: join
    try {
      return await retryOnLockConflict(() => this.transaction(work), logRetry);
    } catch (error) {
      if (!isDatabaseError(error)) throw error;                  // domain error, bug: as itself
      this.logger.error({ err: error, "error.code": "TRANSACTION_ABORTED" }, "transaction rolled back");
      throw new TransactionAborted();                            // → 409 { code: "TRANSACTION_ABORTED" }
    }
  }

  async lock(query: Prisma.Sql) { const tx = this.open.getStore(); if (tx) await tx.$queryRaw(query); }

  private transaction<T>(work: () => Promise<T>) {
    return this.prisma.$transaction((tx) => this.open.run(tx, work), { isolationLevel: RepeatableRead, … });
  }
}
```

`AsyncLocalStorage` is Node's way to carry a value through every `await` of one call chain without
passing it as a parameter. The repositories ask `uow.db` and get `tx` — the §7.3 trap cannot happen.

### 8.4 After — the repository

```ts
// prisma-spending-group.repository.ts — after
async byId(id: string, ownerId: string) {
  await this.uow.lock(Prisma.sql`SELECT ID FROM SpendingGroups WHERE ID = ${id} AND userID = ${ownerId} FOR UPDATE`);
  await this.uow.lock(Prisma.sql`SELECT ID FROM Spendings WHERE groupID = ${id} AND userID = ${ownerId} FOR UPDATE`);
  const row = await this.db.spendingGroups.findFirst(…);       // read after the lock: the latest data
  …
}

async save(group: SpendingGroup) {
  await this.uow.run(async () => {                             // joins the use case's transaction
    await this.db.spendingGroups.update(…);
    await this.db.spendings.deleteMany(…);
    …
  });
}
```

### 8.5 After — the category race

```ts
// categories.service.ts — after
findOrCreate(category: TypedCategory, ownerId: string) {
  return this.uow.run(async () => {
    await this.categories.serializeCreations(ownerId);          // SELECT ID FROM Users WHERE ID = ? FOR UPDATE
    return (await this.categories.findByName(category.name, ownerId)) ?? this.categories.create(category, ownerId);
  });
}
```

Called alone, it is its own transaction; called from `RecordSpending`, it joins that one. The second tab
waits on the `Users` row, then its `findByName` — its first plain read, so its snapshot starts *after* the
first tab committed — finds the category.

### 8.6 After — the user

The front's app-wide mutation error hook recognises `code: "TRANSACTION_ABORTED"` on any mutation and shows
one toast, « Opération non effectuée, rien n'a été modifié. Réessayer. »; the dedicated error toasts stand
aside for it.

---

# Part II — Reference

## 9. The mechanism

| Piece | Where | Role |
| --- | --- | --- |
| `UnitOfWork` | `src/shared-kernel/unit-of-work.ts` | Port: `run(work)`. Use cases depend on it. |
| `PrismaUnitOfWork` | `src/platform/prisma/prisma-unit-of-work.ts` | Adapter: interactive transaction at REPEATABLE READ (`maxWait` 5 s, `timeout` 15 s), `tx` in `AsyncLocalStorage`, `db`, `lock()`, retry, mapping. Global, from `PrismaModule`. |
| `transaction-errors.ts` | `src/platform/prisma/` | Pure: `isLockConflict`, `isDatabaseError`, `retryOnLockConflict`. |
| `TransactionAborted`, `ERROR_CODE` | `src/shared-kernel/transaction-aborted.ts` | The 409 the client gets. |
| `InlineUnitOfWork` | `src/shared-kernel/testing/` | For unit tests: runs the work, counts the runs. |
| `isTransactionAborted`, `API_ERROR_CODE` | `front/src/lib/apiErrorCode.ts` | Front recognition of the code. |
| `common.transactionAborted` | `front/src/text/{fr,en}/common.ts` | The toast's copy. |

Rules: a nested `run` joins; domain events are published after `run` returns; repositories query through
`uow.db`; a repository that loads something to change it locks it first.

## 10. Audit of PFA's multi-step writes

| Operation (entry point) | Steps | Why a transaction | Locks |
| --- | --- | --- | --- |
| Record a spending — `RecordSpending` | find-or-create the typed category → insert the spending | A failed insert must not leave the new category. | owner's `Users` row (category creation) |
| Revise a spending — `ReviseSpending` | load → maybe create a category → update | Read decides the write. | the `Spendings` row |
| Delete a spending — `DeleteSpending` → `PrismaSpendingRepository.remove` | delete the line → delete its group if it was the last line | Two deletes of a group's last two lines would both see "one left" and leave an empty group. | the `Spendings` row, then the `SpendingGroups` row |
| Create a group — `CreateSpendingGroup` | categories → group → lines | All or nothing. | owner's `Users` row if a category is created |
| Edit a group — `EditSpendingGroup` | load group + lines → categories → update group, delete removed, update kept, insert new | Read decides the write; two tabs would overwrite each other. | the group and its lines |
| Merge spendings — `MergeSpendingsIntoGroup` | load the spendings → create the group → move them → delete emptied groups | Two merges taking one spending would both succeed. | the chosen `Spendings` rows |
| Ungroup / delete a group — `UngroupSpendingGroup`, `DeleteSpendingGroup` | load → update or delete the lines → delete the group | All or nothing; read decides. | the group and its lines |
| Delete a category — `CategoriesService.remove` | ownership → detach spendings → detach recurrings → delete | Foreign keys hold at the commit; the check is still true at the delete. | — (the `DELETE` locks its row) |
| Find or create a category — `CategoriesService.findOrCreate` | find by name → insert if absent | Two tabs typing one new name would create it twice. | owner's `Users` row |
| Recurring charges — `RecurringsService.add`, `edit`, `copy` | category → insert/update; or read last month → insert this month | All or nothing. | owner's `Users` row if a category is created |
| Revise a month's budget — `MonthlyBudgetService.revise` | load → update | Read decides the write. | the `Dashboards` row |
| Rename / merge / delete a store or product type — `StoresService`, `ProductTypesService` | ownership (and "in use?") → update / move / delete | Between "no purchase uses it" and the delete, one could be attached. A foreign key check on a child waits on the parent's X lock, so locking the store closes the window. | the `Stores` / `ProductTypes` rows, source then target |
| Resolve product types — `ProductTypesService.resolve` | upsert each name | All or none. | — (upsert on a unique key) |
| Save a receipt's lines — `ReceiptLinesService.save` | check the spending → upsert types → upsert the store → delete the proposal → replace the lines → set the store | Writes across five tables; two saves of one receipt would interleave. | the `Spendings` row |
| Purge synthetic accounts — `purgeSyntheticAccounts` | seven `deleteMany` | All or nothing. | batch `$transaction([…])`, unchanged: no read decides a write |

### 10.1 Left out, on purpose

| Operation | Why not |
| --- | --- |
| Single-statement writes (exceptionals, recurring delete, sign-up, language…) | One statement is atomic already. Sign-up's "email taken?" race is closed by the unique key on `Users.email`. |
| Receipt files (`ReceiptAttachmentsService`, invoice images) | A filesystem cannot roll back. The order does the job: write the new file, point the rows at it, release the old one only if nothing references it. A failure leaves at worst an unreferenced file, never a row pointing at nothing. |
| Bulk receipt read queue | `createMany({ skipDuplicates: true })` on the unique `ReceiptProposals.spendingID`: the database dedupes. The OCR runs outside any transaction — seconds of CPU never hold a lock. |
| Analytics, search, lists | Reads only. |

## 11. Error codes

| Database error | How it reaches PrismaClient (MariaDB adapter, Prisma 7) | PFA |
| --- | --- | --- |
| 1213 deadlock, normal query | `PrismaClientKnownRequestError` **P2034** | retried once |
| 1213 / 1205 in `$queryRaw` | **P2010**, number in `meta.driverAdapterError.cause.originalCode` | retried once |
| 1205 lock wait timeout, normal query | no P-code: a "Database error" known request error, or the raw `DriverAdapterError`, 1205 in its `cause` | retried once |
| transaction timeout / closed | **P2028** | 409 `TRANSACTION_ABORTED` |
| foreign key, unique key… (P2003, P2002, …) | known request error | 409 `TRANSACTION_ABORTED` |
| domain error thrown by the work | itself | its own status (404, 409…) — rolled back all the same |
| a bug (`TypeError`…) | itself | 500 — rolled back all the same |

The 409 body: `{ "message": "Operation not completed, nothing was changed. Please try again.", "code": "TRANSACTION_ABORTED" }`.
Logs: `warn` "transaction rolled back by a lock conflict, retrying once"; `error` "transaction rolled back"
with `error.code: TRANSACTION_ABORTED` and the Prisma error under `err`.

## 12. Retry policy

- **What:** the whole transaction (the use case's work), never one statement.
- **When:** only on a lock conflict — 1213, 1205, P2034 — anywhere in the error's `cause` chain.
- **How many:** once. A second conflict becomes `TRANSACTION_ABORTED`.
- **Who:** the outermost `run`; a nested one joins and lets the error rise.
- **Safe because:** a rolled-back attempt left nothing; IDs generated in the work (`randomUUID`) are fresh
  on the retry; domain events are recorded on aggregates rebuilt by the retry and published after commit.

## 13. Writing a new multi-step write (e.g. PFA-338's demo quotas)

```ts
execute(command: AddSpendingCommand) {
  return this.uow.run(async () => {
    await this.quotas.reserve(command.ownerId);   // adapter: lock the Users row FOR UPDATE, then COUNT
    …                                             // the writes
  });
}
```

1. Wrap the use case body in `this.uow.run(…)`; publish domain events **after** it returns.
2. In the repository, query through `this.uow.db`, never a `PrismaService` of its own.
3. A read decides the write? Lock first, by primary key, in a fixed order:
   ``await this.uow.lock(Prisma.sql`SELECT ID FROM <Table> WHERE ID = ${id} FOR UPDATE`)``.
   No row to lock? Lock the parent — usually the owner's `Users` row.
4. Keep it short: no HTTP, OCR or file I/O inside `run`.
5. Refuse with a domain error: rolled back, and the client hears the real reason.
6. Test it: a unit test with `InlineUnitOfWork`; a case in `test/transactions.e2e-spec.ts` if
   concurrency matters.

## 14. Tests

| Test | Where | Proves |
| --- | --- | --- |
| Classification and retry | `src/platform/prisma/transaction-errors.spec.ts` | 1213 / 1205 / P2034 in every shape are retried, once; nothing else is. |
| The adapter | `src/platform/prisma/prisma-unit-of-work.spec.ts` | REPEATABLE READ asked; nested `run` joins; lock is a no-op outside; a rollback becomes `TRANSACTION_ABORTED` and is logged; a domain error passes through. |
| HTTP mapping | `src/platform/infrastructure/http/domain-error-http.spec.ts` | 409 with the code. |
| Front | `front/src/lib/__tests__/apiErrorCode.test.ts` | The code is recognised; other 409s are not. |
| Real database | `test/transactions.e2e-spec.ts` | Success commits every row; a thrown error and a database refusal half-way leave the tables unchanged; without a lock one update is lost, with `FOR UPDATE` none is; a deadlock is retried and both commit; a category typed twice at once is created once. |

The real-database tests run only when `TEST_DATABASE_URL` is set, and are skipped otherwise — `pnpm test:e2e`
stays green on a machine without one. Locally, against any MySQL you own:

```bash
export CI_MYSQL_URL=mysql://user:pass@localhost:3306 CI_RUN_ID=local
export TEST_DATABASE_URL="$(node scripts/ci-test-database.mjs create)"
NODE_OPTIONS=--experimental-vm-modules pnpm exec jest --config ./test/jest-e2e.json 'test/transactions\.e2e'
node scripts/ci-test-database.mjs drop
```

## 15. The CI database — decision

**Decided (2026-12-20):** the real-database tests run in CI against a **throwaway database on ks-b's
existing MySQL server**. No container, no MariaDB install — ks-b's disk is tight.

- Each run creates `pfa_ci_<run id>`, applies the migrations, runs the tests, and **drops the database in
  a teardown that also runs when the tests fail** (a shell `trap … EXIT`).
- A **dedicated MySQL user** has privileges on `pfa\_ci\_%` databases only — never on production's. The
  helper (`scripts/ci-test-database.mjs`) also refuses any name without the `pfa_ci_` prefix.
- The step runs only when `nest-api/**` changes.

**Migrations, not `db push`, and not `migrate deploy`.** Prisma orders migration folders by *name*, so
`10_receipt_proposals` and `11_money_decimal_10_2` sort before `2_synthetic_users`; on an empty database
`migrate deploy` fails at `11_…` because `6_receipt_lines` has not created its table yet. Production never
noticed: it applied each migration as it was written, in order. The helper applies the folders in
**numeric** order — the order they were written in — and the CI step then runs
`prisma migrate diff --exit-code` against `schema.prisma`, so a migration that drifts from the schema fails
the build. (Renaming the folders would fix `migrate deploy` but changes what `_prisma_migrations` records
in production: left as a decision for later.)

One-time setup on ks-b's MySQL (as an admin; choose the password, store the URL as a CI secret):

```sql
CREATE USER 'pfa_ci'@'<CI container network, e.g. 172.17.%>' IDENTIFIED BY '<strong password>';
GRANT ALL PRIVILEGES ON `pfa\_ci\_%`.* TO 'pfa_ci'@'<same host>';
```

`ALL` on the pattern covers `CREATE`/`DROP` of those databases and everything inside them; nothing outside
`pfa\_ci\_%` is reachable. The backslashes matter: in a grant, `_` is a one-character wildcard.

The CI step (`.operon.yml`, `ci` workflow, beside `api`):

```yaml
      - name: api-transactions
        image: node:24.11.1-bookworm-slim
        directory: nest-api
        depends_on: []
        when:
          - path: nest-api/**
        environment:
          CI_MYSQL_URL: ${{ secrets.PFA_CI_MYSQL_URL }}   # mysql://pfa_ci:…@<ks-b host>:3306
          CI_RUN_ID: ${{ run.id }}
        commands:
          - npm install -g pnpm@12.2.1 >/dev/null
          - pnpm install --frozen-lockfile
          - pnpm exec prisma generate
          - |
            set -e
            trap 'node scripts/ci-test-database.mjs drop' EXIT
            export TEST_DATABASE_URL="$(node scripts/ci-test-database.mjs create)"
            DATABASE_URL="$TEST_DATABASE_URL" pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
            NODE_OPTIONS=--experimental-vm-modules pnpm exec jest --config ./test/jest-e2e.json 'test/transactions\.e2e'
```

The secret and run-id syntax follow Operon's conventions and may need adjusting to them.

## 16. Interview talking points

- *"What is a transaction?"* — A unit of work that is atomic, consistent, isolated, durable. Then the real
  example: a spending and the category typed with it are two inserts; atomicity means a failed spending
  never leaves an orphan category.
- *"Does a transaction prevent race conditions?"* — Not by itself. At REPEATABLE READ two transactions can
  read the same value and both write on it (lost update), or both pass a "count < limit" check (write
  skew). You need a locking read, an atomic `UPDATE … SET x = x + 1`, a unique constraint, or optimistic
  versioning.
- *"`FOR UPDATE` vs `FOR SHARE`?"* — Exclusive vs shared. `FOR UPDATE` when you will change the row or
  decide a write on it; `FOR SHARE` when it only has to stay as it is, and others may hold it too.
- *"What is a deadlock and what do you do?"* — A cycle of lock waits. InnoDB detects it and rolls one back
  (1213). Retry the victim once; make them rare with a consistent lock order, short transactions and
  key-based locks; read `SHOW ENGINE INNODB STATUS` when one recurs.
- *"Which isolation level?"* — InnoDB's REPEATABLE READ, set explicitly: MVCC snapshots for reads,
  explicit locks where a read decides a write. SERIALIZABLE would lock every read; READ COMMITTED would
  drop gap locks but make one transaction's reads disagree with each other.
- *"How with an ORM?"* — Prisma's interactive `$transaction(async tx => …)`: one connection, `BEGIN` and
  `COMMIT` around the callback, rollback on throw. The trap is the global client inside the callback; PFA
  carries `tx` in `AsyncLocalStorage` behind a `UnitOfWork` port, so repositories cannot get it wrong and
  the domain never sees Prisma.
- *"What does the user see when it fails?"* — Nothing half-done. One silent retry, then a 409
  `TRANSACTION_ABORTED`, and the app says the operation was not completed, nothing was changed, try again.

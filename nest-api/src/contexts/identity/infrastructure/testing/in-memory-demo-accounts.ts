import { Account } from "@contexts/identity/domain/account";
import { DemoAccount } from "@contexts/identity/domain/demo-account";
import { MAILBOX_KEPT } from "@contexts/identity/domain/demo-mailbox";
import type {
  DemoLinkSecret,
  DemoPasswordSecret,
  DemoProvisioning,
} from "@contexts/identity/domain/interfaces/demoAccountTypes";
import type { KeptMailbox, MailboxKept } from "@contexts/identity/domain/interfaces/demoMailboxTypes";
import type { WaitingNews } from "@contexts/identity/domain/interfaces/keepsakeTypes";
import { nextMoment } from "@contexts/identity/domain/keepsake";
import { DemoAccountRepository } from "@contexts/identity/domain/ports/demo-account.repository";
import { DemoSecrets } from "@contexts/identity/domain/ports/demo-secrets";
import { ROLE } from "@contexts/identity/domain/role";
import { NotADemoAccount } from "@contexts/identity/infrastructure/prisma-demo-account.repository";
import type { InMemoryAccountRepository } from "@contexts/identity/infrastructure/testing/in-memory-accounts";

const NO_MAILBOX_DETAILS = { address: null, login: null, linkCipher: null, passwordCipher: null, endsAt: null };

/** A driven adapter for unit tests (PFA-337): demo rows in memory; provisioning adds the account. */
export class InMemoryDemoAccountRepository extends DemoAccountRepository {
  readonly rows: DemoAccount[] = [];
  /** Which account each provisioning seeded, and on what day. */
  readonly seeded: { userId: string; today: Date }[] = [];
  /** Every top-up asked for: which demo row, on what day. */
  readonly topUps: { id: string; today: Date }[] = [];
  /** The user ids whose account and rows a deletion removed. */
  readonly erased: string[] = [];
  /** The password hashes a new password set, by user id. */
  readonly passwordHashes = new Map<string, string>();
  /** When each account that Keepsake still has to hear of last changed (PFA-358); null: never told, no moment yet. */
  readonly waiting = new Map<string, Date | null>();
  private readonly changedAt = new Map<string, Date>();

  constructor(private readonly accounts: InMemoryAccountRepository) {
    super();
  }

  async all(): Promise<DemoAccount[]> {
    return this.rows.map((row) => DemoAccount.restore(row.snapshot()));
  }

  async byId(id: string): Promise<DemoAccount | null> {
    return (await this.all()).find((row) => row.id === id) ?? null;
  }

  async byTokenHash(tokenHash: string): Promise<DemoAccount | null> {
    return (await this.all()).find((row) => row.snapshot().tokenHash === tokenHash) ?? null;
  }

  async byUserId(userId: string): Promise<DemoAccount | null> {
    return (await this.all()).find((row) => row.userId === userId) ?? null;
  }

  async provision(account: Account, { demo, today }: DemoProvisioning): Promise<void> {
    await this.accounts.add(account);
    this.rows.push(DemoAccount.restore(demo));
    this.markChanged(demo.id);
    this.seeded.push({ userId: account.snapshot().id, today });
  }

  async save(demo: DemoAccount): Promise<void> {
    const index = this.rows.findIndex((row) => row.id === demo.id);
    this.rows[index] = DemoAccount.restore(demo.snapshot());
    this.markChanged(demo.id);
  }

  async topUpSampleData(id: string, today: Date): Promise<number> {
    this.topUps.push({ id, today });
    return 0;
  }

  /** Same guard as the Prisma adapter: a user that is not demo, or is the admin, is refused untouched. */
  async erase(id: string, at: Date): Promise<string | null> {
    const index = this.rows.findIndex((row) => row.id === id);
    if (index < 0) return null;
    const state = this.rows[index].snapshot();
    const userId = state.userId;
    const user = userId ? (await this.accounts.byId(userId))?.snapshot() : undefined;
    if (user && userId) {
      if (!user.isDemo || user.role !== ROLE.user) throw new NotADemoAccount(userId);
      this.accounts.accounts.splice(
        this.accounts.accounts.findIndex((account) => account.snapshot().id === userId),
        1,
      );
      this.erased.push(userId);
    }
    this.rows[index] = DemoAccount.restore({
      ...state,
      userId: null,
      deletedAt: state.deletedAt ?? at,
      tokenCipher: "",
      passwordCipher: null,
      tokenHash: `erased:${id}`,
      mailbox: state.mailbox && { ...NO_MAILBOX_DETAILS, id: state.mailbox.id },
    });
    if (!state.deletedAt) this.markChanged(id);
    return userId;
  }

  /** Same guard as the Prisma adapter; the account's new hash goes to the in-memory accounts. */
  async setPassword(id: string, { passwordHash, passwordCipher }: DemoPasswordSecret): Promise<void> {
    const index = this.rows.findIndex((row) => row.id === id);
    const state = this.rows[index]?.snapshot();
    const user = state?.userId ? await this.accounts.byId(state.userId) : null;
    if (!state || !user?.snapshot().isDemo || user.snapshot().role !== ROLE.user) {
      throw new NotADemoAccount(id);
    }
    const userId = user.snapshot().id;
    this.passwordHashes.set(userId, passwordHash);
    const at = this.accounts.accounts.findIndex((account) => account.snapshot().id === userId);
    this.accounts.accounts[at] = Account.restore({ ...user.snapshot(), passwordHash });
    this.rows[index] = DemoAccount.restore({ ...state, passwordCipher });
    this.markChanged(id);
  }

  async keepMailbox(id: string, mailbox: KeptMailbox): Promise<MailboxKept> {
    const index = this.rows.findIndex((row) => row.id === id);
    const state = this.rows[index].snapshot();
    const isDeleted = state.deletedAt !== null;
    this.rows[index] = DemoAccount.restore({
      ...state,
      mailbox: isDeleted ? { ...NO_MAILBOX_DETAILS, id: mailbox.id } : mailbox,
    });
    if (isDeleted) return MAILBOX_KEPT.accountDeleted;
    if (state.mailbox?.id !== mailbox.id) this.markChanged(id);
    return state.mailbox ? MAILBOX_KEPT.again : MAILBOX_KEPT.first;
  }

  async forgetMailbox(id: string, mailboxId: string): Promise<void> {
    const index = this.rows.findIndex((row) => row.id === id);
    const state = this.rows[index].snapshot();
    if (state.mailbox?.id === mailboxId) this.rows[index] = DemoAccount.restore({ ...state, mailbox: null });
  }

  async markFirstUse(id: string, at: Date): Promise<void> {
    const index = this.rows.findIndex((row) => row.id === id);
    const state = this.rows[index].snapshot();
    if (state.firstUsedAt) return;
    this.rows[index] = DemoAccount.restore({ ...state, firstUsedAt: at });
    this.markChanged(id);
  }

  async waitingNews(now: Date): Promise<WaitingNews[]> {
    return (await this.all()).flatMap((demo) => {
      const known = this.waiting.get(demo.id);
      if (known === undefined) return [];
      const changedAt = known ?? now;
      this.waiting.set(demo.id, changedAt);
      return [{ demo, changedAt }];
    });
  }

  async newsSettled(id: string, changedAt: Date): Promise<void> {
    if (this.waiting.get(id)?.getTime() === changedAt.getTime()) this.waiting.delete(id);
  }

  private markChanged(id: string): void {
    const moment = nextMoment(this.changedAt.get(id) ?? null, new Date());
    this.changedAt.set(id, moment);
    this.waiting.set(id, moment);
  }
}

/** Predictable secrets: `token-N`, hashed as `hash:token-N`, sealed as `sealed:token-N`. */
export class SequentialDemoSecrets extends DemoSecrets {
  private next = 0;

  newLink(): DemoLinkSecret {
    this.next++;
    const token = `token-${this.next}`;
    return { token, tokenHash: this.hashToken(token), tokenCipher: `sealed:${token}` };
  }

  hashToken(token: string): string {
    return `hash:${token}`;
  }

  revealToken(tokenCipher: string): string | null {
    return tokenCipher.startsWith("sealed:") ? tokenCipher.slice("sealed:".length) : null;
  }

  newPassword(): string {
    this.next++;
    return `password-${this.next}`;
  }

  sealPassword(password: string): string {
    return `sealed:${password}`;
  }

  revealPassword(passwordCipher: string): string | null {
    return passwordCipher.startsWith("sealed:") ? passwordCipher.slice("sealed:".length) : null;
  }

  newLoginTag(): string {
    this.next++;
    return `t${this.next}`;
  }
}

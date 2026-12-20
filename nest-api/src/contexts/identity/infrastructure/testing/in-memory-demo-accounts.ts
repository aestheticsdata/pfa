import type { Account } from "@contexts/identity/domain/account";
import { DemoAccount } from "@contexts/identity/domain/demo-account";
import type { DemoLinkSecret, DemoProvisioning } from "@contexts/identity/domain/interfaces/demoAccountTypes";
import { DemoAccountRepository } from "@contexts/identity/domain/ports/demo-account.repository";
import { DemoSecrets } from "@contexts/identity/domain/ports/demo-secrets";
import type { InMemoryAccountRepository } from "@contexts/identity/infrastructure/testing/in-memory-accounts";

/** A driven adapter for unit tests (PFA-337): demo rows in memory; provisioning adds the account. */
export class InMemoryDemoAccountRepository extends DemoAccountRepository {
  readonly rows: DemoAccount[] = [];
  /** Which account each provisioning seeded, and on what day. */
  readonly seeded: { userId: string; today: Date }[] = [];
  /** Every top-up asked for: which demo row, on what day. */
  readonly topUps: { id: string; today: Date }[] = [];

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
    this.seeded.push({ userId: account.snapshot().id, today });
  }

  async save(demo: DemoAccount): Promise<void> {
    const index = this.rows.findIndex((row) => row.id === demo.id);
    this.rows[index] = DemoAccount.restore(demo.snapshot());
  }

  async topUpSampleData(id: string, today: Date): Promise<number> {
    this.topUps.push({ id, today });
    return 0;
  }

  async markFirstUse(id: string, at: Date): Promise<void> {
    const index = this.rows.findIndex((row) => row.id === id);
    const state = this.rows[index].snapshot();
    if (!state.firstUsedAt) this.rows[index] = DemoAccount.restore({ ...state, firstUsedAt: at });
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

  newLoginTag(): string {
    this.next++;
    return `t${this.next}`;
  }
}

import type { DemoAccount } from "@contexts/identity/domain/demo-account";
import { demoLinkPath } from "@contexts/identity/domain/demo-account";
import type {
  KeepsakeAnswer,
  NewsDelay,
  SecretsForKeepsake,
  WaitingNews,
} from "@contexts/identity/domain/interfaces/keepsakeTypes";
import { KEEPSAKE_OUTCOME, nameForKeepsake } from "@contexts/identity/domain/keepsake";
import { AccountRepository } from "@contexts/identity/domain/ports/account.repository";
import { DemoAccountRepository } from "@contexts/identity/domain/ports/demo-account.repository";
import { DemoSecrets } from "@contexts/identity/domain/ports/demo-secrets";
import { Keepsake } from "@contexts/identity/domain/ports/keepsake";
import { ROLE } from "@contexts/identity/domain/role";
import { Injectable, Logger } from "@nestjs/common";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
/** After a silence: longer each time, and never given up. */
const DELAY_MS = { first: 15_000, longest: 30 * MINUTE_MS } as const;

const NO_MAILBOX = { mailboxAddress: null, mailboxLink: null, mailboxPassword: null };

/**
 * Tells Keepsake about the demo accounts (PFA-358). Each change leaves a mark on the account's row, in its
 * own transaction; here the marked accounts are read as they are now and sent. The marks are in the
 * database, so nothing is lost at a restart; only the waits are in memory, and a restart tries at once.
 */
@Injectable()
export class KeepsakeNewsService {
  private readonly logger = new Logger(KeepsakeNewsService.name);
  private readonly delays = new Map<string, NewsDelay>();
  private keyRefusedUntil = 0;
  private tooManyUntil = 0;

  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly accounts: AccountRepository,
    private readonly demos: DemoAccountRepository,
    private readonly secrets: DemoSecrets,
    private readonly keepsake: Keepsake,
  ) {}

  isConnected(): boolean {
    return this.keepsake.isConnected();
  }

  /** True when Keepsake took it. The key is then good again, and what waited for one leaves at once. */
  async signOfLife(): Promise<boolean> {
    const { outcome } = await this.keepsake.signOfLife();
    if (outcome === KEEPSAKE_OUTCOME.taken) this.keyRefusedUntil = 0;
    if (outcome === KEEPSAKE_OUTCOME.wrongKey) this.keyRefusedUntil = Date.now() + HOUR_MS;
    return outcome === KEEPSAKE_OUTCOME.taken;
  }

  /** Everything that waits and whose time has come. */
  async sendWaiting(): Promise<void> {
    if (this.isResting()) return;
    for (const news of await this.demos.waitingNews(new Date())) {
      if (this.isDelayed(news)) continue;
      await this.settle(news, await this.send(news));
      // What stopped this one would stop the next ones too.
      if (this.isResting()) return;
    }
  }

  private isResting(): boolean {
    return Date.now() < Math.max(this.keyRefusedUntil, this.tooManyUntil);
  }

  private isDelayed({ demo, changedAt }: WaitingNews): boolean {
    const delay = this.delays.get(demo.id);
    return delay?.changedAt === changedAt.getTime() && Date.now() < delay.until;
  }

  /** Null: nothing to tell. */
  private async send({ demo, changedAt }: WaitingNews): Promise<KeepsakeAnswer | null> {
    const { createdAt, deletedAt } = demo.snapshot();
    const about = { externalId: demo.id, happenedAt: changedAt };
    if (deletedAt || !demo.userId) return this.keepsake.tellDeleted(about);
    const account = (await this.accounts.byId(demo.userId))?.snapshot();
    // Deleted since it was read, which left its own mark; and never the admin's account, nor a normal one.
    if (!account?.isDemo || account.role !== ROLE.user) return null;
    return this.keepsake.tell({
      ...about,
      name: nameForKeepsake(demo.snapshot()),
      signIn: account.email,
      createdAt,
      endsAt: demo.deletesAt(),
      secrets: this.secretsOf(demo),
    });
  }

  private secretsOf(demo: DemoAccount): SecretsForKeepsake {
    const { tokenCipher, passwordCipher, mailbox } = demo.snapshot();
    const token = this.secrets.revealToken(tokenCipher);
    return {
      password: this.reveal(passwordCipher),
      linkPath: token ? demoLinkPath(token) : undefined,
      ...(mailbox
        ? {
            mailboxAddress: mailbox.address ?? undefined,
            mailboxLink: this.reveal(mailbox.linkCipher),
            mailboxPassword: this.reveal(mailbox.passwordCipher),
          }
        : NO_MAILBOX),
    };
  }

  private reveal(cipher: string | null): string | undefined {
    return (cipher && this.secrets.revealPassword(cipher)) || undefined;
  }

  /** What Keepsake's guide says to do with each answer. */
  private async settle(news: WaitingNews, answer: KeepsakeAnswer | null): Promise<void> {
    switch (answer?.outcome) {
      case KEEPSAKE_OUTCOME.later:
        this.delay(news);
        return;
      case KEEPSAKE_OUTCOME.wrongKey:
        this.keyRefusedUntil = Date.now() + HOUR_MS;
        return;
      case KEEPSAKE_OUTCOME.tooMany:
        this.tooManyUntil = Date.now() + (answer.retryAfterMs ?? MINUTE_MS);
        return;
      case KEEPSAKE_OUTCOME.wrongNews:
        this.logger.error(`Keepsake refuses the news of demo account ${news.demo.id}: given up until it changes`);
    }
    this.delays.delete(news.demo.id);
    await this.demos.newsSettled(news.demo.id, news.changedAt);
  }

  private delay({ demo, changedAt }: WaitingNews): void {
    const last = this.delays.get(demo.id);
    const tries = last?.changedAt === changedAt.getTime() ? last.tries + 1 : 1;
    const wait = Math.min(DELAY_MS.first * 2 ** (tries - 1), DELAY_MS.longest);
    this.delays.set(demo.id, { changedAt: changedAt.getTime(), tries, until: Date.now() + wait });
  }
}

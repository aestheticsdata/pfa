import type { DemoAccount } from "@contexts/identity/domain/demo-account";
import { demoLinkPath } from "@contexts/identity/domain/demo-account";
import { MAILBOX_KEPT, mailboxLanguage } from "@contexts/identity/domain/demo-mailbox";
import type {
  DemoMailboxView,
  MailboxLanguage,
  OpenedMailbox,
} from "@contexts/identity/domain/interfaces/demoMailboxTypes";
import { AccountRepository } from "@contexts/identity/domain/ports/account.repository";
import { DemoAccountRepository } from "@contexts/identity/domain/ports/demo-account.repository";
import { DemoSecrets } from "@contexts/identity/domain/ports/demo-secrets";
import { MailboxHost } from "@contexts/identity/domain/ports/mailbox-host";
import { WelcomeMailer } from "@contexts/identity/domain/ports/welcome-mailer";
import { ROLE } from "@contexts/identity/domain/role";
import { Injectable, Logger } from "@nestjs/common";

/** A mailbox just asked for and kept, and whether the account had none before. */
interface AskedMailbox {
  demo: DemoAccount;
  opened: OpenedMailbox;
  language: MailboxLanguage;
  isFirst: boolean;
}

/**
 * The mailbox that comes with each demo account (PFA-351). It follows the account: made after it,
 * its end moved with the account's, deleted after it. Nothing here ever fails what the account
 * itself is doing: a failure is logged without private data, and the cleanup job repairs it.
 */
@Injectable()
export class DemoMailboxesService {
  private readonly logger = new Logger(DemoMailboxesService.name);

  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly accounts: AccountRepository,
    private readonly demos: DemoAccountRepository,
    private readonly secrets: DemoSecrets,
    private readonly host: MailboxHost,
    private readonly mailer: WelcomeMailer,
  ) {}

  isConnected(): boolean {
    return this.host.isConnected();
  }

  /** The account's mailbox, made if it has none; null when there is none yet. The first one gets the welcome email. */
  async obtain(id: string): Promise<DemoMailboxView | null> {
    const asked = await this.quietly("obtain", id, () => this.ask(id));
    if (!asked) return null;
    // In the background: the admin is waiting for the link, not for the email.
    if (asked.isFirst) void this.quietly("welcome", id, () => this.welcome(asked));
    const { address, url, password } = asked.opened;
    return { address, url, password };
  }

  /** Tells the host the account's end when it moved. Nobody waits for it. */
  async followEnd(id: string): Promise<void> {
    if (!this.isConnected()) return;
    await this.quietly("follow the end", id, async () => {
      const demo = await this.demos.byId(id);
      if (demo?.isMailboxEndStale(new Date())) await this.ask(id);
    });
  }

  /** Deletes a deleted account's mailbox. When that fails its id stays on the row, for the next repair. */
  async remove(id: string): Promise<void> {
    if (!this.isConnected()) return;
    await this.quietly("remove", id, async () => {
      const mailboxId = (await this.demos.byId(id))?.mailboxToRemove();
      if (mailboxId && (await this.host.remove(mailboxId))) await this.demos.forgetMailbox(id, mailboxId);
    });
  }

  /** What was missed while the host was away: ends that moved, and mailboxes of deleted accounts. */
  async repair(now: Date): Promise<void> {
    if (!this.isConnected()) return;
    const demos = (await this.quietly("repair", null, () => this.demos.all())) ?? [];
    for (const demo of demos) {
      if (demo.mailboxToRemove()) await this.remove(demo.id);
      else if (demo.isMailboxEndStale(now)) await this.followEnd(demo.id);
    }
  }

  /** The kept mailbox in clear; null without one, or when its secrets cannot be read (the key changed). */
  view(demo: DemoAccount): DemoMailboxView | null {
    const { address, linkCipher, passwordCipher } = demo.snapshot().mailbox ?? {};
    if (!address || !linkCipher || !passwordCipher) return null;
    const url = this.secrets.revealPassword(linkCipher);
    const password = this.secrets.revealPassword(passwordCipher);
    return url && password ? { address, url, password } : null;
  }

  private async ask(id: string): Promise<AskedMailbox | null> {
    const now = new Date();
    const demo = await this.demos.byId(id);
    if (!this.isConnected() || !demo?.userId || !demo.isUsable(now)) return null;
    const account = (await this.accounts.byId(demo.userId))?.snapshot();
    if (!account?.isDemo || account.role !== ROLE.user) return null;

    const language = mailboxLanguage(account.language);
    const endsAt = demo.mailboxEnd(now);
    const { label, number } = demo.snapshot();
    const opened = await this.host.open({
      externalId: demo.id,
      label: label ?? `PFA demo #${number}`,
      language,
      endsAt,
    });
    if (!opened) return null;

    const kept = await this.demos.keepMailbox(demo.id, {
      id: opened.id,
      address: opened.address,
      login: opened.login,
      linkCipher: this.secrets.sealPassword(opened.url),
      passwordCipher: this.secrets.sealPassword(opened.password),
      endsAt,
    });
    if (kept === MAILBOX_KEPT.accountDeleted) {
      await this.remove(demo.id);
      return null;
    }
    return { demo, opened, language, isFirst: kept === MAILBOX_KEPT.first };
  }

  private async welcome({ demo, opened, language }: AskedMailbox): Promise<void> {
    const { tokenCipher, lifetimeHours } = demo.snapshot();
    const token = this.secrets.revealToken(tokenCipher);
    if (!token) return;
    await this.mailer.send({
      demoAccountId: demo.id,
      to: opened.address,
      path: demoLinkPath(token),
      lifetimeHours,
      language,
    });
  }

  /** Only the error's name is logged: a database error may quote the values it was given. */
  private async quietly<T>(step: string, id: string | null, work: () => Promise<T>): Promise<T | null> {
    try {
      return await work();
    } catch (error) {
      const name = error instanceof Error ? error.name : "unknown error";
      this.logger.error(`Demo mailbox: could not ${step}${id ? ` for ${id}` : ""}: ${name}`);
      return null;
    }
  }
}

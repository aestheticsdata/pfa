import type {
  MailboxRequest,
  OpenedMailbox,
  WelcomeRequest,
} from "@contexts/identity/domain/interfaces/demoMailboxTypes";
import { MailboxHost } from "@contexts/identity/domain/ports/mailbox-host";
import { WelcomeMailer } from "@contexts/identity/domain/ports/welcome-mailer";

/** A mail app in memory (PFA-351): the same account always gets the same mailbox. */
export class FakeMailboxHost extends MailboxHost {
  readonly requests: MailboxRequest[] = [];
  readonly removed: string[] = [];
  /** Runs before each answer: what else happens while the host is thinking. */
  meanwhile: () => Promise<unknown> = async () => {};

  constructor(
    public connected = true,
    public silent = false,
  ) {
    super();
  }

  isConnected(): boolean {
    return this.connected;
  }

  async open(request: MailboxRequest): Promise<OpenedMailbox | null> {
    this.requests.push(request);
    await this.meanwhile();
    return this.silent ? null : mailboxOf(request.externalId);
  }

  async remove(mailboxId: string): Promise<boolean> {
    if (this.silent) return false;
    this.removed.push(mailboxId);
    return true;
  }
}

export const mailboxOf = (externalId: string): OpenedMailbox => ({
  id: `mailbox-${externalId}`,
  address: `${externalId}@mail.test`,
  login: `${externalId}@mail.test`,
  url: `https://mail.test/demo#${externalId}`,
  password: `mail-password-${externalId}`,
});

export class RecordingWelcomeMailer extends WelcomeMailer {
  readonly sent: WelcomeRequest[] = [];

  async send(request: WelcomeRequest): Promise<void> {
    this.sent.push(request);
  }
}

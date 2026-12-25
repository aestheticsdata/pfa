import type { MailboxRequest, OpenedMailbox } from "@contexts/identity/domain/interfaces/demoMailboxTypes";

/** The mail app that holds the demo accounts' mailboxes (PFA-351). It never throws: it may be down at any time. */
export abstract class MailboxHost {
  /** False when the app has no mail settings: then nothing here is ever called, nor shown. */
  abstract isConnected(): boolean;
  /** The mailbox, made the first time, with its end moved the next ones; null when refused or unreachable. */
  abstract open(request: MailboxRequest): Promise<OpenedMailbox | null>;
  /** True once the mailbox is gone, already gone included. */
  abstract remove(mailboxId: string): Promise<boolean>;
}

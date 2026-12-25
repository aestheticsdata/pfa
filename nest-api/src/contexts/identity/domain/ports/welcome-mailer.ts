import type { WelcomeRequest } from "@contexts/identity/domain/interfaces/demoMailboxTypes";

/** Sends the welcome email to a demo account's mailbox (PFA-351). It never throws: a failure is logged. */
export abstract class WelcomeMailer {
  abstract send(request: WelcomeRequest): Promise<void>;
}

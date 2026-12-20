import { AccountsService } from "@contexts/identity/application/accounts.service";
import { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import { InvalidCredentials } from "@contexts/identity/domain/identity-errors";
import type {
  Credentials,
  Registration,
  SignInAttempt,
  SignInResponse,
} from "@contexts/identity/domain/interfaces/identityTypes";
import { SessionRegistry } from "@contexts/identity/domain/ports/session-registry";
import { SignInThrottle } from "@contexts/identity/domain/ports/sign-in-throttle";
import { Injectable } from "@nestjs/common";

/**
 * Signing in and up with the throttle and the session registry around it (PFA-260, PFA-296).
 * The controller maps HTTP — the 429, the cookie, the CSRF token, the audit line — and asks
 * this flow for everything else. An exempt client (the bot runner) is never counted.
 */
@Injectable()
export class SignInFlowService {
  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly accounts: AccountsService,
    private readonly throttle: SignInThrottle,
    private readonly sessions: SessionRegistry,
    private readonly demos: DemoAccountsService,
  ) {}

  /** Seconds to wait before another try, or null — always null for an exempt client. */
  lockedFor(attempt: SignInAttempt): Promise<number | null> {
    return attempt.exempt ? Promise.resolve(null) : this.throttle.retryAfter(attempt);
  }

  /** A failure counts against the address and the email; a success clears both. */
  async signIn(credentials: Credentials): Promise<SignInResponse> {
    let result: SignInResponse;
    try {
      result = await this.accounts.signIn(credentials.email, credentials.password);
    } catch (error) {
      if (!credentials.exempt) await this.throttle.recordAttempt(credentials);
      if (error instanceof InvalidCredentials) await this.demoPasswordRefused(credentials.email);
      throw error;
    }
    if (!credentials.exempt) await this.throttle.clear(credentials);
    // A demo account past its lifetime is refused; its first sign-in starts the lifetime (PFA-337).
    if (result.user.isDemo) await this.demos.checkPasswordSignIn(result.user.id);
    return result;
  }

  /** A wrong password for a demo account's login is on its activity log (PFA-339). */
  private async demoPasswordRefused(email: string): Promise<void> {
    const demoUserId = await this.accounts.demoAccountIdOf(email);
    if (demoUserId) await this.demos.passwordRefused(demoUserId);
  }

  /** Every sign-up counts, a created account included: nobody needs ten in a quarter of an hour. */
  async signUp(attempt: SignInAttempt, registration: Registration): Promise<SignInResponse> {
    if (!attempt.exempt) await this.throttle.recordAttempt(attempt);
    return this.accounts.register(registration);
  }

  track(accountId: string, sessionId: string): Promise<void> {
    return this.sessions.track(accountId, sessionId);
  }

  untrack(accountId: string, sessionId: string): Promise<void> {
    return this.sessions.untrack(accountId, sessionId);
  }
}

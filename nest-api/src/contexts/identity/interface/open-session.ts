import type { SignInResponse } from "@contexts/identity/domain/interfaces/identityTypes";
import { isSyntheticEmail } from "@contexts/identity/domain/synthetic-email";
import type { Request } from "express";

/**
 * Puts the signed-in account on the session: by password, by sign-up, or by a demo link (PFA-337).
 * `isSynthetic` rides the session so SyntheticIpGuard can check every later request of a bot — and
 * a bot's email with it, so an alert raised from a stolen bot cookie names the bot (PFA-127).
 */
export function openSession(req: Request, result: SignInResponse): void {
  const session = req.session as { userId?: string; isSynthetic?: boolean; syntheticEmail?: string; isDemo?: boolean };
  session.userId = result.user.id;
  // Lets the demo quota interceptor skip the database for every other account (PFA-338).
  session.isDemo = result.user.isDemo;
  session.isSynthetic = isSyntheticEmail(result.user.email);
  if (session.isSynthetic) {
    session.syntheticEmail = result.user.email;
  }
}

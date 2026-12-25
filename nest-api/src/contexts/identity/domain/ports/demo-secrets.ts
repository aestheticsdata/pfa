import type { DemoLinkSecret } from "@contexts/identity/domain/interfaces/demoAccountTypes";

/**
 * The random parts of a demo account (PFA-337): the link's token — hashed to be looked up,
 * encrypted so the admin can copy the same link again — and the generated password.
 */
export abstract class DemoSecrets {
  abstract newLink(): DemoLinkSecret;
  abstract hashToken(token: string): string;
  /** The token back from its cipher; null when it cannot be read (the key changed). */
  abstract revealToken(tokenCipher: string): string | null;
  abstract newPassword(): string;
  /** The password sealed like the token (PFA-343), so the admin can copy it again. Also seals its mailbox's link and password (PFA-351). */
  abstract sealPassword(password: string): string;
  /** The password back from its cipher; null when it cannot be read (the key changed). */
  abstract revealPassword(passwordCipher: string): string | null;
  /** A short random tag that makes each demo login unique. */
  abstract newLoginTag(): string;
}

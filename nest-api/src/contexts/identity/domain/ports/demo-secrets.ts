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
  /** A short random tag that makes each demo login unique. */
  abstract newLoginTag(): string;
}

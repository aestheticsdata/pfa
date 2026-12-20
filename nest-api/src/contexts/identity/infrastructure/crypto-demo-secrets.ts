import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, randomInt } from "node:crypto";
import { env } from "@config/env";
import type { DemoLinkSecret } from "@contexts/identity/domain/interfaces/demoAccountTypes";
import { DemoSecrets } from "@contexts/identity/domain/ports/demo-secrets";
import { Injectable } from "@nestjs/common";

const TOKEN_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const CIPHER = "aes-256-gcm";
/** Domain separation: the session secret signs cookies; this key, derived from it, only seals demo secrets. */
const KEY_INFO = "pfa-demo-link-token";
/** No 0/O, 1/l/I: a password read aloud or retyped from a message stays unambiguous. */
const PASSWORD_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** 4 groups of 5 from 55 symbols: about 115 bits. */
const PASSWORD_GROUPS = 4;
const PASSWORD_GROUP_LENGTH = 5;
const LOGIN_TAG_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const LOGIN_TAG_LENGTH = 4;

const randomString = (alphabet: string, length: number): string =>
  Array.from({ length }, () => alphabet[randomInt(alphabet.length)]).join("");

/**
 * The demo link's secrets (PFA-337), with Node's crypto. The token is 256 random bits; what is
 * kept of it is its SHA-256 (to look a visit up) and an AES-256-GCM cipher under a key derived from
 * SESSION_SECRET (to show the admin the same link again). Rotating the secret only stops the copy
 * again: the link itself still works through its hash.
 */
@Injectable()
export class CryptoDemoSecrets extends DemoSecrets {
  private key(): Buffer {
    return Buffer.from(hkdfSync("sha256", env.sessionSecret, "", KEY_INFO, 32));
  }

  newLink(): DemoLinkSecret {
    const token = randomBytes(TOKEN_BYTES).toString("base64url");
    return { token, tokenHash: this.hashToken(token), tokenCipher: this.seal(token) };
  }

  hashToken(token: string): string {
    return createHash("sha256").update(token, "utf8").digest("hex");
  }

  revealToken(tokenCipher: string): string | null {
    return this.open(tokenCipher);
  }

  sealPassword(password: string): string {
    return this.seal(password);
  }

  revealPassword(passwordCipher: string): string | null {
    return this.open(passwordCipher);
  }

  private seal(secret: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(CIPHER, this.key(), iv);
    const sealed = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString("base64url");
  }

  private open(sealed: string): string | null {
    try {
      const raw = Buffer.from(sealed, "base64url");
      const decipher = createDecipheriv(CIPHER, this.key(), raw.subarray(0, IV_BYTES));
      decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      return Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
    } catch {
      return null;
    }
  }

  newPassword(): string {
    return Array.from({ length: PASSWORD_GROUPS }, () => randomString(PASSWORD_ALPHABET, PASSWORD_GROUP_LENGTH)).join(
      "-",
    );
  }

  newLoginTag(): string {
    return randomString(LOGIN_TAG_ALPHABET, LOGIN_TAG_LENGTH);
  }
}

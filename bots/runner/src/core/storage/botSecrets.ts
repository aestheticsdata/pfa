import { randomBytes } from "node:crypto";
import { readJson, writeJson } from "@core/storage/jsonStore";

import type { JsonFile } from "@core/interfaces/storageTypes";

const PASSWORD_BYTES = 32;

/**
 * The bots' passwords: generated here (256 random bits each), kept in one 0600 file in the
 * runner's state directory on ks-b — never in the repo, never in a log line, never sent anywhere
 * but to the bot's own app at sign-in. Keyed by email.
 */
export class BotSecrets {
  /** The write queued behind the one in flight: every password created meanwhile rides on it. */
  private queued: Promise<void> | null = null;
  private inFlight: Promise<void> = Promise.resolve();

  private constructor(
    private readonly file: JsonFile,
    private readonly passwords: Record<string, string>,
  ) {}

  static async load(path: string): Promise<BotSecrets> {
    const file = { path, mode: 0o600 };
    return new BotSecrets(file, await readJson<Record<string, string>>(file, {}));
  }

  has(email: string): boolean {
    return email in this.passwords;
  }

  /** The bot's password, created (and saved) the first time it is asked for. */
  async passwordFor(email: string): Promise<string> {
    const existing = this.passwords[email];
    if (existing) {
      return existing;
    }
    const created = randomBytes(PASSWORD_BYTES).toString("base64url");
    this.passwords[email] = created;
    await this.persist();
    return created;
  }

  /**
   * Saves the passwords before any of them is used, one write at a time: a ceiling test signs up
   * thousands of bots within minutes (PFA-310), and one write of the whole file per bot would have
   * the runner rewriting megabytes per second. A write queued behind the one in flight serializes
   * the file when it starts, so it holds every password created while it waited.
   */
  private persist(): Promise<void> {
    if (this.queued) return this.queued;
    const next = this.inFlight.then(() => {
      this.queued = null;
      return writeJson(this.file, this.passwords);
    });
    this.queued = next;
    this.inFlight = next.catch(() => undefined);
    return next;
  }
}

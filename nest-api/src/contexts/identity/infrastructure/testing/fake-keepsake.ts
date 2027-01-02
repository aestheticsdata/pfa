import type {
  DeletionForKeepsake,
  KeepsakeAnswer,
  NewsForKeepsake,
} from "@contexts/identity/domain/interfaces/keepsakeTypes";
import { KEEPSAKE_OUTCOME } from "@contexts/identity/domain/keepsake";
import { Keepsake } from "@contexts/identity/domain/ports/keepsake";

/** Keepsake in memory (PFA-358): what it was asked, refused or not. */
export class FakeKeepsake extends Keepsake {
  readonly told: NewsForKeepsake[] = [];
  readonly deletions: DeletionForKeepsake[] = [];
  signsOfLife = 0;
  answer: KeepsakeAnswer = { outcome: KEEPSAKE_OUTCOME.taken, retryAfterMs: null };
  /** Runs before each answer: what else happens while it is thinking. */
  meanwhile: () => Promise<unknown> = async () => {};

  isConnected(): boolean {
    return true;
  }

  async tell(news: NewsForKeepsake): Promise<KeepsakeAnswer> {
    this.told.push(news);
    await this.meanwhile();
    return this.answer;
  }

  async tellDeleted(deletion: DeletionForKeepsake): Promise<KeepsakeAnswer> {
    this.deletions.push(deletion);
    return this.answer;
  }

  async signOfLife(): Promise<KeepsakeAnswer> {
    this.signsOfLife++;
    return this.answer;
  }
}

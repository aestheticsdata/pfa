import type {
  DeletionForKeepsake,
  KeepsakeAnswer,
  NewsForKeepsake,
} from "@contexts/identity/domain/interfaces/keepsakeTypes";

/** The owner's registry of the accounts made in every app (PFA-358). It never throws: it may be down at any time. */
export abstract class Keepsake {
  /** False when it is not in the settings: then nothing here is ever called. */
  abstract isConnected(): boolean;
  /** The whole account, as it is now. Told twice or late, it changes nothing. */
  abstract tell(news: NewsForKeepsake): Promise<KeepsakeAnswer>;
  /** The account is gone. Taken too when Keepsake never heard of it. */
  abstract tellDeleted(deletion: DeletionForKeepsake): Promise<KeepsakeAnswer>;
  /** "We are still here", even with nothing to say. */
  abstract signOfLife(): Promise<KeepsakeAnswer>;
}

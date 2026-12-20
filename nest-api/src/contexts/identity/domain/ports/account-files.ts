/**
 * An account's receipt image files (PFA-340): its folder on disk and its copy on the backup. Only
 * ever called for an account whose rows were just deleted.
 */
export abstract class AccountFiles {
  abstract removeAll(userId: string): Promise<void>;
}

/** Who the admin is (PFA-336): the account with this email (ADMIN_EMAIL), lower-cased; null when there is none. */
export abstract class AdminDesignation {
  abstract adminEmailLower(): string | null;
}

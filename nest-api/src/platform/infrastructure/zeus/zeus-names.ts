/** Where each kind of report goes, beside the address of the cron runs (`ZEUS_INGEST_URL`). */
export const ZEUS_ENDPOINT = {
  callFailures: "external-call-failures",
  callRollups: "external-call-rollups",
} as const;

/** The services outside PFA, as Zeus lists them. */
export const EXTERNAL_API = {
  /** Its API: the demo accounts' mailboxes. */
  postwell: "postwell",
  /** Its mail port, reached through a tunnel of its own: one can be down without the other. */
  postwellSmtp: "postwell-smtp",
  /** The other server that keeps a copy of the receipts, over SFTP. */
  receiptsBackup: "receipts-backup",
  /** The owner's registry of accounts, told about the demo accounts (PFA-358). */
  keepsake: "keepsake",
} as const;

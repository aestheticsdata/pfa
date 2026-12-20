/**
 * Whose image the admin may look at (PFA-339): the demo account a file was sent from, when that
 * account's activity log names it, or null. Answered by the identity context, which keeps the log.
 */
export abstract class DemoImageAccess {
  abstract ownerOf(demoAccountId: string, file: string): Promise<string | null>;
}

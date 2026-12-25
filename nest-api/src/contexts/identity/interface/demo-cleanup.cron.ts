import { isCronLeader } from "@cluster/clusterWorker";
import { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import { DemoActivityService } from "@contexts/identity/application/demo-activity.service";
import { DemoMailboxesService } from "@contexts/identity/application/demo-mailboxes.service";
import type { ZeusCronOutcome } from "@infrastructure/zeus-report";
import { withZeusReport } from "@infrastructure/zeus-report";
import { Injectable } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

/**
 * Every ten minutes, seconds first: a demo account can live as little as one hour, so it is gone
 * at most ten minutes after its end. Declared once: Zeus is told the same string the job runs on.
 */
export const DEMO_CLEANUP_SCHEDULE = "0 */10 * * * *";

/** The slug this job reports under on Zeus's `/cron`. */
const DEMO_CLEANUP_CRON_KEY = "demo-cleanup";

/**
 * Deletes the demo accounts past their own lifetime (PFA-340); unused links are kept. Tells the
 * admin a day ahead of each automatic deletion first (PFA-348), and repairs their mailboxes last (PFA-351).
 */
@Injectable()
export class DemoCleanupCron {
  // biome-ignore lint/complexity/useMaxParams: Nest injects each service as its own constructor parameter.
  constructor(
    private readonly demos: DemoAccountsService,
    private readonly activity: DemoActivityService,
    private readonly mailboxes: DemoMailboxesService,
    @InjectPinoLogger(DemoCleanupCron.name) private readonly logger: PinoLogger,
  ) {}

  @Cron(DEMO_CLEANUP_SCHEDULE)
  async run(): Promise<void> {
    // On several processes (PFA-312) one worker owns the scheduled jobs.
    if (!isCronLeader()) return;
    await withZeusReport(DEMO_CLEANUP_CRON_KEY, DEMO_CLEANUP_SCHEDULE, () => this.cleanUp(new Date()));
  }

  async cleanUp(now: Date): Promise<ZeusCronOutcome> {
    await this.warnDeletions(now);
    const { deleted, failed } = await this.demos.removeExpired(now);
    // Its own failures are logged and never this job's: the mail app is another server (PFA-351).
    await this.mailboxes.repair(now);
    if (deleted > 0) {
      this.logger.info(
        { "event.category": "iam", "event.action": "demo-account-expired", count: deleted },
        "expired demo accounts deleted",
      );
    }
    for (const failure of failed) {
      this.logger.error(
        { "event.category": "iam", "event.action": "demo-account-expired", "demo.id": failure.id },
        `expired demo account not deleted: ${failure.reason}`,
      );
    }
    if (failed.length > 0) return { status: "failed", summary: `${deleted} deleted, ${failed.length} failed` };
    return deleted > 0 ? { summary: `${deleted} deleted` } : { status: "skipped", summary: "nothing expired" };
  }

  /** A notice that failed is logged and never keeps the deletions from running. */
  private async warnDeletions(now: Date): Promise<void> {
    try {
      const warned = await this.activity.warnDeletions(now);
      if (warned > 0) {
        this.logger.info(
          { "event.category": "iam", "event.action": "demo-deletion-notice", count: warned },
          "demo deletion notices written",
        );
      }
    } catch (error) {
      this.logger.error(
        { err: error, "event.category": "iam", "event.action": "demo-deletion-notice" },
        "demo deletion notices not written",
      );
    }
  }
}

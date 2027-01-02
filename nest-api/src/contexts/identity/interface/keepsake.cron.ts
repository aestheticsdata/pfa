import { isCronLeader } from "@cluster/clusterWorker";
import { KeepsakeNewsService } from "@contexts/identity/application/keepsake-news.service";
import { errorCode } from "@infrastructure/zeus/error-code";
import { withZeusReport } from "@infrastructure/zeus-report";
import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";

/** How often the news that waits is looked for: the owner sees a new account in Keepsake within seconds. */
const KEEPSAKE_LOOK_SCHEDULE = "*/15 * * * * *";

/** The daily job, as Zeus's `/cron` lists it. The day is UTC's. */
const SIGN_OF_LIFE = { cron: "keepsake-sign-of-life", schedule: "0 0 * * *", timezone: "UTC" } as const;
const HOUR_MS = 60 * 60 * 1000;

/** Keepsake (PFA-358): a sign of life at each start and once a day, then the news that waits. Nothing without its settings. */
@Injectable()
export class KeepsakeCron {
  private readonly logger = new Logger(KeepsakeCron.name);
  private isBusy = false;
  private lastDay = "";
  /** After a sign of life that was not taken. */
  private signRestsUntil = 0;

  constructor(private readonly news: KeepsakeNewsService) {}

  @Cron(KEEPSAKE_LOOK_SCHEDULE)
  async run(): Promise<void> {
    // On several processes (PFA-312) one worker owns the scheduled jobs. A slow Keepsake can outlast the interval.
    if (this.isBusy || !this.news.isConnected() || !isCronLeader()) return;
    this.isBusy = true;
    try {
      await this.signOfLife(new Date());
      await this.news.sendWaiting();
    } catch (error) {
      // A code, never the message: a database error may quote the values it was given.
      this.logger.error(`Keepsake's news could not be sent, tried again soon: ${errorCode(error)}`);
    } finally {
      this.isBusy = false;
    }
  }

  private async signOfLife(now: Date): Promise<void> {
    const day = now.toISOString().slice(0, "2027-01-10".length);
    if (day === this.lastDay || now.getTime() < this.signRestsUntil) return;
    const { cron, schedule, timezone } = SIGN_OF_LIFE;
    await withZeusReport(
      cron,
      schedule,
      async () => {
        const isTaken = await this.news.signOfLife();
        if (isTaken) this.lastDay = day;
        else this.signRestsUntil = now.getTime() + HOUR_MS;
        return isTaken ? { summary: "taken" } : { status: "failed", summary: "not taken, tried again in an hour" };
      },
      timezone,
    );
  }
}

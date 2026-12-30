import { env } from "@config/env";
import { errorCode } from "@infrastructure/zeus/error-code";
import type { ZeusEndpoint } from "@infrastructure/zeus/interfaces/zeusTypes";

const TIMEOUT_MS = 2_000;

/**
 * Sends the reports about outside calls to Zeus (PFA-356); `zeus-report.ts` sends the crons'. One
 * try, two seconds, and a lost report disturbs nothing. Without an address or a token, nothing is sent.
 */
export class ZeusClient {
  private isFailing = false;

  /** `warn` writes to the log of whichever process this is: a Nest one, or the cluster's primary. */
  constructor(private readonly warn: (message: string) => void) {}

  /** Never throws. */
  async send(endpoint: ZeusEndpoint, report: object): Promise<void> {
    const { url, token, app } = env.zeus;
    if (!url || !token) return;
    try {
      // The setting is the full address of the cron runs; the others are its neighbours.
      const response = await fetch(new URL(endpoint, url), {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ app, ...report }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      await response.body?.cancel();
      if (response.ok) this.isFailing = false;
      else this.fail(`${endpoint} answered ${response.status}`);
    } catch (error) {
      this.fail(`${endpoint} did not answer (${errorCode(error)})`);
    }
  }

  /** Once per breakdown, not once per report. */
  private fail(reason: string): void {
    if (!this.isFailing) this.warn(`Zeus takes no report: ${reason}`);
    this.isFailing = true;
  }
}

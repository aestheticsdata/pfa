import type { CallCount, ExternalApi, MeasuredCall } from "@infrastructure/zeus/interfaces/zeusTypes";
import type { ZeusClient } from "@infrastructure/zeus/zeus-client";
import { ZEUS_ENDPOINT } from "@infrastructure/zeus/zeus-names";

const SEND_EVERY_MS = 5 * 60_000;
const MINUTE_MS = 60_000;

/** Failures told one by one in a minute; Zeus takes 60 reports a minute from an app, all kinds together. */
export const FAILURE_REPORTS_PER_MINUTE = 10;

/**
 * Tells Zeus a failed call at once, and the count of all calls every five minutes. One for the whole
 * API: Zeus reads a service's health from its newest count, so two processes counting apart would hide
 * each other's failures.
 */
export class CallCounter {
  private counts = new Map<ExternalApi, CallCount>();
  private windowStart = new Date();
  private timer: NodeJS.Timeout | undefined;
  private failureMinute = { start: 0, reports: 0 };

  constructor(private readonly zeus: ZeusClient) {}

  start(): void {
    this.timer = setInterval(() => void this.sendCounts(), SEND_EVERY_MS).unref();
  }

  /** Every deploy restarts the API: the last minutes are sent before it leaves. */
  async stop(): Promise<void> {
    clearInterval(this.timer);
    await this.sendCounts();
  }

  add({ api, occurredAt, durationMs, failure }: MeasuredCall): void {
    const count = this.counts.get(api) ?? { total: 0, failed: 0, sumMs: 0, maxMs: 0 };
    this.counts.set(api, {
      total: count.total + 1,
      failed: count.failed + (failure === null ? 0 : 1),
      sumMs: count.sumMs + durationMs,
      maxMs: Math.max(count.maxMs, durationMs),
    });
    if (failure === null || !this.mayReportFailure()) return;
    void this.zeus.send(ZEUS_ENDPOINT.callFailures, { api, occurredAt, durationMs, summary: failure });
  }

  private mayReportFailure(): boolean {
    const now = Date.now();
    if (now - this.failureMinute.start >= MINUTE_MS) this.failureMinute = { start: now, reports: 0 };
    this.failureMinute.reports += 1;
    return this.failureMinute.reports <= FAILURE_REPORTS_PER_MINUTE;
  }

  /** A service nobody called has no count, so nothing is sent about it. */
  private async sendCounts(): Promise<void> {
    const counts = this.counts;
    const windowStart = this.windowStart.toISOString();
    this.counts = new Map();
    this.windowStart = new Date();
    const windowEnd = this.windowStart.toISOString();

    await Promise.all(
      [...counts].map(([api, { total, failed, sumMs, maxMs }]) =>
        this.zeus.send(ZEUS_ENDPOINT.callRollups, {
          api,
          windowStart,
          windowEnd,
          totalCalls: total,
          failedCalls: failed,
          avgDurationMs: Math.round(sumMs / total),
          maxDurationMs: maxMs,
        }),
      ),
    );
  }
}

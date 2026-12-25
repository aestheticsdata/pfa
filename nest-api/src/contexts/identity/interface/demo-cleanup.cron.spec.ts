import type { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import type { DemoActivityService } from "@contexts/identity/application/demo-activity.service";
import type { DemoMailboxesService } from "@contexts/identity/application/demo-mailboxes.service";
import { DemoCleanupCron } from "@contexts/identity/interface/demo-cleanup.cron";
import type { PinoLogger } from "nestjs-pino";

const NOW = new Date("2026-12-20T10:00:00Z");

const cronWith = (
  report: Awaited<ReturnType<DemoAccountsService["removeExpired"]>>,
  warnDeletions = jest.fn().mockResolvedValue(0),
) => {
  const logger = { info: jest.fn(), error: jest.fn() };
  const demos = { removeExpired: jest.fn().mockResolvedValue(report) };
  const activity = { warnDeletions };
  const mailboxes = { repair: jest.fn().mockResolvedValue(undefined) };
  const cron = new DemoCleanupCron(
    demos as unknown as DemoAccountsService,
    activity as unknown as DemoActivityService,
    mailboxes as unknown as DemoMailboxesService,
    logger as unknown as PinoLogger,
  );
  return { cron, demos, activity, mailboxes, logger };
};

/** PFA-340 — the cleanup job: what it reports to Zeus, and that a failure is never silent. */
describe("DemoCleanupCron", () => {
  it("skips quietly when nothing expired", async () => {
    const { cron, demos, logger } = cronWith({ deleted: 0, failed: [] });
    expect(await cron.cleanUp(NOW)).toEqual({ status: "skipped", summary: "nothing expired" });
    expect(demos.removeExpired).toHaveBeenCalledWith(NOW);
    expect(logger.info).not.toHaveBeenCalled();
  });

  it("repairs the mailboxes after the deletions (PFA-351)", async () => {
    const { cron, demos, mailboxes } = cronWith({ deleted: 0, failed: [] });
    await cron.cleanUp(NOW);
    expect(mailboxes.repair).toHaveBeenCalledWith(NOW);
    expect(mailboxes.repair.mock.invocationCallOrder[0]).toBeGreaterThan(
      demos.removeExpired.mock.invocationCallOrder[0],
    );
  });

  it("logs and reports the deletions", async () => {
    const { cron, logger } = cronWith({ deleted: 2, failed: [] });
    expect(await cron.cleanUp(NOW)).toEqual({ summary: "2 deleted" });
    expect(logger.info).toHaveBeenCalledTimes(1);
  });

  it("writes the deletion notices first (PFA-348), and logs how many", async () => {
    const { cron, activity, logger } = cronWith({ deleted: 0, failed: [] }, jest.fn().mockResolvedValue(2));
    await cron.cleanUp(NOW);
    expect(activity.warnDeletions).toHaveBeenCalledWith(NOW);
    expect(logger.info).toHaveBeenCalledTimes(1);
  });

  it("still deletes when the deletion notices fail, and logs the failure", async () => {
    const { cron, demos, logger } = cronWith({ deleted: 1, failed: [] }, jest.fn().mockRejectedValue(new Error("db")));
    expect(await cron.cleanUp(NOW)).toEqual({ summary: "1 deleted" });
    expect(demos.removeExpired).toHaveBeenCalledWith(NOW);
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it("reports a failure as failed, with each one logged", async () => {
    const { cron, logger } = cronWith({ deleted: 1, failed: [{ id: "demo-2", reason: "boom" }] });
    expect(await cron.cleanUp(NOW)).toEqual({ status: "failed", summary: "1 deleted, 1 failed" });
    expect(logger.error).toHaveBeenCalledTimes(1);
  });
});

import { pfaApp } from "@apps/pfa/pfaApp";
import { loadReceipts } from "@apps/pfa/receipts/receiptImages";
import { loadRunnerConfig } from "@core/config/runnerConfig";
import { createControlServer } from "@core/control/controlServer";
import { ceilingReportFile, createRunner } from "@core/engine/bootstrap";
import { CeilingTest } from "@core/engine/ceilingTest";
import { DiskGuard, enforceDiskGuard, freeBytesOf } from "@core/limits/diskGuard";
import { logger } from "@core/log/logger";
import { HostSampler, procSource } from "@core/metrics/hostSampler";
import { readJson, writeJson } from "@core/storage/jsonStore";

import type { CeilingReport } from "@core/interfaces/ceilingTypes";

/**
 * The bot runner process: one app (PFA) for now. Boots with every bot stopped unless its switch
 * ("Daily bots", "Load bots") was on before the restart, and serves its control API on 127.0.0.1 only.
 */
async function main(): Promise<void> {
  const config = loadRunnerConfig(process.env);
  // Fails the boot if the fixed receipt set is not exactly what it must be.
  await loadReceipts();
  const runner = await createRunner(config, pfaApp(process.env));
  // Checked before the bots resume: a restart on a nearly full disk brings no load bot back.
  const disk = new DiskGuard({ minFreeBytes: config.disk.minFreeBytes, readFreeBytes: freeBytesOf(config.disk.path) });
  await enforceDiskGuard(disk, runner);
  runner.resume();
  const diskTimer = setInterval(() => {
    enforceDiskGuard(disk, runner).catch((error: unknown) => logger.warn("disk guard", { error: String(error) }));
  }, config.disk.checkEveryMs);

  const reportFile = ceilingReportFile(config, runner.status().app);
  const ceiling = new CeilingTest({
    runner,
    probe: new HostSampler({ source: procSource, appProcesses: config.appProcesses }),
    limits: config.ceiling,
    disk,
    initialReport: await readJson<CeilingReport | null>(reportFile, null),
    saveReport: (report) => writeJson(reportFile, report),
  });
  const server = createControlServer({ runner, token: config.controlToken, disk, ceiling });
  server.listen(config.controlPort, config.controlHost, () => {
    logger.info("control API listening", {
      host: config.controlHost,
      port: config.controlPort,
      running: runner.isRunning(),
    });
  });

  const shutdown = () => {
    clearInterval(diskTimer);
    server.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error: unknown) => {
  logger.error("runner failed to start", { error: String(error) });
  process.exit(1);
});

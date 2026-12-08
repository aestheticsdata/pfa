import { DiskGuard, enforceDiskGuard } from "@core/limits/diskGuard";
import { fakeRunner } from "@core/testing/fakeRunner";
import { describe, expect, it } from "vitest";

const GB = 1024 ** 3;

/** A disk whose free space the test sets, and that can fail a reading on demand. */
function fakeDisk(freeGb: number) {
  const disk = { freeGb, fails: false };
  const guard = new DiskGuard({
    minFreeBytes: 10 * GB,
    readFreeBytes: async () => {
      if (disk.fails) throw new Error("statfs failed");
      return disk.freeGb * GB;
    },
  });
  return { disk, guard };
}

describe("the disk guard", () => {
  it("is not low before its first reading, nor with room to spare", async () => {
    const { guard } = fakeDisk(40);
    expect(guard.isLow()).toBe(false);
    expect(await guard.check()).toBe(false);
    expect(guard.snapshot()).toEqual({ freeBytes: 40 * GB, minFreeBytes: 10 * GB, low: false });
  });

  it("is low under the threshold, and recovers once the disk has room again", async () => {
    const { disk, guard } = fakeDisk(9);
    expect(await guard.check()).toBe(true);
    disk.freeGb = 12;
    expect(await guard.check()).toBe(false);
  });

  it("keeps its last reading when the disk cannot be read", async () => {
    const { disk, guard } = fakeDisk(40);
    await guard.check();
    disk.fails = true;
    expect(await guard.check()).toBe(false);
    expect(guard.snapshot().freeBytes).toBe(40 * GB);
  });

  it("stops the load bots when the disk runs low, and only then", async () => {
    const runner = await fakeRunner({ loadBots: 3 });
    await runner.setLoadEnabled(true);
    const { disk, guard } = fakeDisk(40);
    expect(await enforceDiskGuard(guard, runner)).toBe(false);
    expect(runner.status().loadEnabled).toBe(true);

    disk.freeGb = 5;
    expect(await enforceDiskGuard(guard, runner)).toBe(true);
    expect(runner.status().loadEnabled).toBe(false);
    // Already off: nothing more to stop.
    expect(await enforceDiskGuard(guard, runner)).toBe(false);
    await runner.setLoadEnabled(false);
  });
});

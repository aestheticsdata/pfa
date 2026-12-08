import { HostSampler, parseCpuTicks, parseLoad1, parseMemInfo, parseProcessTicks } from "@core/metrics/hostSampler";
import { describe, expect, it } from "vitest";

import type { HostSource, SelfUsage } from "@core/interfaces/ceilingTypes";

const GB = 1024 ** 3;

function meminfo(totalGb: number, availableGb: number): string {
  return `MemTotal:       ${totalGb * 1024 * 1024} kB\nMemFree:          1000 kB\nMemAvailable:   ${availableGb * 1024 * 1024} kB\n`;
}

/** A machine whose counters the test moves forward. */
function fakeMachine() {
  const machine = {
    busy: 0,
    idle: 0,
    load1: 0.5,
    availableGb: 12,
    selfMicros: 0,
    appTicks: { "101": 0, "202": 0 } as Record<string, number>,
    now: 0,
  };
  const files = (path: string): string => {
    if (path === "/proc/stat") return `cpu  ${machine.busy} 0 0 ${machine.idle} 0 0 0 0 0 0\ncpu0 1 2 3 4\n`;
    if (path === "/proc/meminfo") return meminfo(16, machine.availableGb);
    if (path === "/proc/loadavg") return `${machine.load1} 0.40 0.30 2/400 12345\n`;
    const [, , pid, file] = path.split("/");
    if (pid === "101" && file === "cmdline") return "node\0/var/www/pfa/nest-api/dist/main.js\0";
    if (pid === "202" && file === "cmdline") return "/usr/sbin/mysqld\0";
    if (pid === "303" && file === "cmdline") return "sshd\0";
    if (file === "stat") return `${pid} (proc name) S 1 1 1 0 -1 0 0 0 0 0 ${machine.appTicks[pid ?? ""] ?? 0} 0 0 0`;
    throw new Error(`ENOENT ${path}`);
  };
  const source: HostSource = {
    readText: async (path) => files(path),
    listPids: async () => ["101", "202", "303", "404"],
    self: (): SelfUsage => ({
      cpuMicros: machine.selfMicros,
      rssBytes: 2 * GB,
      heapUsedBytes: GB,
      heapLimitBytes: 4 * GB,
    }),
    cores: () => 4,
  };
  return { machine, source };
}

describe("/proc parsers", () => {
  it("counts idle and iowait as not busy", () => {
    expect(parseCpuTicks("cpu  100 5 20 800 50 3 2 0 0 0\ncpu0 1 1 1 1")).toEqual({ busy: 130, total: 980 });
  });

  it("reads MemTotal and MemAvailable in bytes", () => {
    expect(parseMemInfo(meminfo(16, 12))).toEqual({ totalBytes: 16 * GB, availableBytes: 12 * GB });
  });

  it("reads the 1-minute load", () => {
    expect(parseLoad1("3.42 2.10 1.00 4/512 999\n")).toBe(3.42);
  });

  it("reads utime + stime past a command name holding spaces and parentheses", () => {
    expect(parseProcessTicks("42 (node (worker) 1) S 1 1 1 0 -1 0 0 0 0 0 700 300 0 0")).toBe(1000);
  });
});

describe("the host sampler", () => {
  it("reports shares of every core since the previous reading, the app and the runner apart", async () => {
    const { machine, source } = fakeMachine();
    const sampler = new HostSampler({ source, appProcesses: ["/var/www/pfa/", "mysqld"], clock: () => machine.now });
    const first = await sampler.sample();
    expect(first.cpu).toBe(0);
    expect(first.appCpu).toBeNull();

    // 2 s on 4 cores = 8 core-seconds = 800 ticks.
    machine.now = 2_000;
    machine.busy = 600;
    machine.idle = 200;
    machine.selfMicros = 0.8e6;
    machine.appTicks = { "101": 200, "202": 200 };
    const second = await sampler.sample();
    expect(second.cpu).toBeCloseTo(0.75);
    expect(second.runnerCpu).toBeCloseTo(0.1);
    expect(second.appCpu).toBeCloseTo(0.5);
    expect(second.cores).toBe(4);
    expect(second.memAvailableBytes).toBe(12 * GB);
    expect(second.heapLimitBytes).toBe(4 * GB);
  });

  it("has no app figure when no app process is configured", async () => {
    const { machine, source } = fakeMachine();
    const sampler = new HostSampler({ source, appProcesses: [], clock: () => machine.now });
    await sampler.sample();
    machine.now = 2_000;
    expect((await sampler.sample()).appCpu).toBeNull();
  });

  it("throws without /proc, so a test never ramps blind", async () => {
    const { source } = fakeMachine();
    const sampler = new HostSampler({
      source: { ...source, readText: async () => Promise.reject(new Error("ENOENT")) },
      appProcesses: [],
    });
    await expect(sampler.sample()).rejects.toThrow();
  });
});

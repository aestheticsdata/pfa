import { readdir, readFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { getHeapStatistics } from "node:v8";

import type { CpuTicks, HostSample, HostSamplerOptions, HostSource, MemInfo } from "@core/interfaces/ceilingTypes";

/** Linux's USER_HZ: `/proc` counts CPU time in hundredths of a second on every architecture. */
const TICKS_PER_SEC = 100;
const KB = 1024;

/** The first line of `/proc/stat`: busy = everything but idle and iowait. */
export function parseCpuTicks(stat: string): CpuTicks {
  const line = stat.split("\n").find((row) => row.startsWith("cpu "));
  if (!line) throw new Error("no cpu line in /proc/stat");
  const fields = line.trim().split(/\s+/).slice(1).map(Number);
  const total = fields.reduce((sum, value) => sum + value, 0);
  const idle = (fields[3] ?? 0) + (fields[4] ?? 0);
  return { busy: total - idle, total };
}

export function parseMemInfo(meminfo: string): MemInfo {
  const kb = (key: string) => {
    const match = meminfo.match(new RegExp(`^${key}:\\s+(\\d+)`, "m"));
    if (!match) throw new Error(`no ${key} in /proc/meminfo`);
    return Number(match[1]) * KB;
  };
  return { totalBytes: kb("MemTotal"), availableBytes: kb("MemAvailable") };
}

export function parseLoad1(loadavg: string): number {
  const value = Number(loadavg.trim().split(/\s+/)[0]);
  if (!Number.isFinite(value)) throw new Error("unreadable /proc/loadavg");
  return value;
}

/**
 * utime + stime of `/proc/<pid>/stat`, in ticks. The command name sits in parentheses and may hold
 * spaces, so the fields are counted from the closing one.
 */
export function parseProcessTicks(stat: string): number {
  const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
  // After ")": state is field 3, utime 14, stime 15 — indexes 11 and 12 here.
  return Number(fields[11] ?? 0) + Number(fields[12] ?? 0);
}

/** The real machine: `/proc`, and Node's own view of this process. */
export const procSource: HostSource = {
  readText: (path) => readFile(path, "utf8"),
  listPids: async () => (await readdir("/proc")).filter((name) => /^\d+$/.test(name)),
  self: () => {
    const cpu = process.cpuUsage();
    const heap = getHeapStatistics();
    return {
      cpuMicros: cpu.user + cpu.system,
      rssBytes: process.memoryUsage.rss(),
      heapUsedBytes: heap.used_heap_size,
      heapLimitBytes: heap.heap_size_limit,
    };
  },
  cores: () => availableParallelism(),
};

interface Previous {
  at: number;
  host: CpuTicks;
  selfMicros: number;
  appTicks: number | null;
}

/**
 * Reads the machine every time it is asked: CPU as a share of every core since the last reading,
 * load, memory, and the CPU of the runner and of the app's processes apart — the runner shares the
 * machine with what it loads, and the report says who used what.
 */
export class HostSampler {
  private previous: Previous | null = null;

  constructor(private readonly options: HostSamplerOptions) {}

  /** Throws where there is no `/proc`: the caller refuses to ramp blind. */
  async sample(): Promise<HostSample> {
    const { source } = this.options;
    const at = (this.options.clock ?? Date.now)();
    const [stat, meminfo, loadavg, appTicks] = await Promise.all([
      source.readText("/proc/stat"),
      source.readText("/proc/meminfo"),
      source.readText("/proc/loadavg"),
      this.appTicks(),
    ]);
    const host = parseCpuTicks(stat);
    const mem = parseMemInfo(meminfo);
    const self = source.self();
    const cores = Math.max(1, source.cores());
    const previous = this.previous;
    this.previous = { at, host, selfMicros: self.cpuMicros, appTicks };

    const elapsedSec = previous ? Math.max(0.001, (at - previous.at) / 1000) : 0;
    const coreSeconds = elapsedSec * cores;
    const hostTicks = previous ? host.total - previous.host.total : 0;
    return {
      at,
      cores,
      cpu: previous && hostTicks > 0 ? clampShare((host.busy - previous.host.busy) / hostTicks) : 0,
      load1: parseLoad1(loadavg),
      memTotalBytes: mem.totalBytes,
      memAvailableBytes: mem.availableBytes,
      runnerCpu: previous ? clampShare((self.cpuMicros - previous.selfMicros) / 1e6 / coreSeconds) : 0,
      appCpu:
        previous && appTicks !== null && previous.appTicks !== null
          ? clampShare((appTicks - previous.appTicks) / TICKS_PER_SEC / coreSeconds)
          : null,
      rssBytes: self.rssBytes,
      heapUsedBytes: self.heapUsedBytes,
      heapLimitBytes: self.heapLimitBytes,
    };
  }

  /**
   * CPU ticks of every process whose command line holds one of `appProcesses`. A process that
   * exits mid-scan is skipped; one that restarts between two readings shows as a dip, not a spike.
   */
  private async appTicks(): Promise<number | null> {
    const { source, appProcesses } = this.options;
    if (appProcesses.length === 0) return null;
    let ticks = 0;
    let found = false;
    for (const pid of await source.listPids()) {
      try {
        const cmdline = (await source.readText(`/proc/${pid}/cmdline`)).replaceAll("\0", " ");
        if (!appProcesses.some((needle) => cmdline.includes(needle))) continue;
        ticks += parseProcessTicks(await source.readText(`/proc/${pid}/stat`));
        found = true;
      } catch {
        // Gone since the listing.
      }
    }
    return found ? ticks : null;
  }
}

function clampShare(value: number): number {
  return Math.max(0, Math.min(1, value));
}

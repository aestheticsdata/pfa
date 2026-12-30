import cluster from "node:cluster";
import { performance } from "node:perf_hooks";
import { CLUSTER_MESSAGE, CRON_LEADER_ENV } from "@cluster/clusterConstants";
import type { ClusterMessage, MetricsSource } from "@cluster/interfaces/clusterTypes";
import type { MeasuredCall } from "@infrastructure/zeus/interfaces/zeusTypes";

/**
 * The worker's side of the cluster (PFA-312): answers the primary's load and metrics questions,
 * and asks it for everyone's metrics when `/api/metrics` lands here. Outside a cluster — one
 * process, the default — none of this is started and every helper answers for a lone process.
 */

const ASK_TIMEOUT_MS = 5_000;

let metricsSource: MetricsSource | null = null;
let lastLoop = performance.eventLoopUtilization();
let nextAskId = 0;
const pendingAsks = new Map<number, (text: string | null) => void>();

export function isClusterWorker(): boolean {
  return cluster.isWorker;
}

/** Whether the scheduled jobs run in this process: the lone process, or the one leader worker. */
export function isCronLeader(): boolean {
  return !cluster.isWorker || process.env[CRON_LEADER_ENV] === "1";
}

/** The registry the primary merges into `/api/metrics`. Called once by `MetricsService`. */
export function setMetricsSource(source: MetricsSource): void {
  metricsSource = source;
}

export function startWorkerAgent(): void {
  process.on("message", (message: ClusterMessage) => void answer(message));
  // The primary went away without stopping us (SIGKILL): drain and leave rather than linger as an
  // orphan holding the port's share of connections.
  process.on("disconnect", () => process.kill(process.pid, "SIGINT"));
}

/** Everyone's metrics as Prometheus text, merged by the primary; `null` if it did not answer. */
export function askClusterMetrics(): Promise<string | null> {
  const id = nextAskId++;
  return new Promise((resolve) => {
    const timer = setTimeout(() => settle(id, null), ASK_TIMEOUT_MS);
    pendingAsks.set(id, (text) => {
      clearTimeout(timer);
      resolve(text);
    });
    process.send?.({ type: CLUSTER_MESSAGE.metricsAsk, id } satisfies ClusterMessage);
  });
}

/** Hands an ended call to the primary, which counts for every worker. Lost, without a word, if the primary is gone. */
export function tellExternalCall(call: MeasuredCall): void {
  if (!process.connected) return;
  // With a callback, a send that fails is given to it; without one, it is an error nobody catches.
  process.send?.({ type: CLUSTER_MESSAGE.externalCall, call } satisfies ClusterMessage, () => undefined);
}

function settle(id: number, text: string | null): void {
  const resolve = pendingAsks.get(id);
  pendingAsks.delete(id);
  resolve?.(text);
}

async function answer(message: ClusterMessage): Promise<void> {
  switch (message.type) {
    case CLUSTER_MESSAGE.loadRequest: {
      // Utilisation since the previous question: the share of that time the loop was never idle.
      const now = performance.eventLoopUtilization();
      const utilization = performance.eventLoopUtilization(now, lastLoop).utilization;
      lastLoop = now;
      process.send?.({ type: CLUSTER_MESSAGE.loadReport, id: message.id, utilization } satisfies ClusterMessage);
      return;
    }
    case CLUSTER_MESSAGE.metricsRequest: {
      const metrics = metricsSource ? await metricsSource() : [];
      process.send?.({ type: CLUSTER_MESSAGE.metricsReport, id: message.id, metrics } satisfies ClusterMessage);
      return;
    }
    case CLUSTER_MESSAGE.metricsText:
      settle(message.id, message.text);
      return;
    default:
      return;
  }
}

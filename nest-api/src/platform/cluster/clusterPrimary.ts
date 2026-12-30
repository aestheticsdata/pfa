import cluster, { type Worker } from "node:cluster";
import { CLUSTER_MESSAGE, CRON_LEADER_ENV, SCALE_DECISION, SCALING } from "@cluster/clusterConstants";
import type { ClusterMessage, MetricsJson, WorkerExit } from "@cluster/interfaces/clusterTypes";
import { decideScale } from "@cluster/scalingRules";
import ecsFormat from "@elastic/ecs-pino-format";
import { CallCounter } from "@infrastructure/zeus/call-counter";
import { ZeusClient } from "@infrastructure/zeus/zeus-client";
import pino from "pino";
import { AggregatorRegistry, Gauge, Registry } from "prom-client";

/** One sample of history per `sampleMs`; the longest rule needs `downSamples` of them. */
const HISTORY_LENGTH = SCALING.downSamples;

const logger = pino({ ...ecsFormat(), base: { "service.name": "pfa-api", "process.role": "cluster-primary" } });

type Reply = Extract<
  ClusterMessage,
  { type: typeof CLUSTER_MESSAGE.loadReport | typeof CLUSTER_MESSAGE.metricsReport }
>;

/**
 * The primary process of the API's cluster (PFA-312). It serves no request: it keeps between 1 and
 * `maxWorkers` Nest workers on the port, adds one when their event loops stay saturated, removes
 * one when the others could carry the load, replaces a worker that crashes, and merges every
 * worker's metrics into the one `/api/metrics` the monitoring scrapes.
 *
 * Its own gauges — `app_workers`, `app_workers_max` — are what tell Iknos and Zeus how many
 * processes the API runs right now.
 */
class ClusterPrimary {
  private readonly history: number[] = [];
  private readonly retiring = new Set<number>();
  private readonly replies = new Map<number, (reply: Reply | null) => void>();
  private readonly registry = new Registry();
  /** The workers' calls to outside services, counted here once for the whole API (PFA-356). */
  private readonly externalCalls = new CallCounter(new ZeusClient((message) => logger.warn(message)));
  private leaderId: number | null = null;
  private lastChange = Date.now();
  private nextRequestId = 0;
  private stopping = false;
  private sampling = false;
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly maxWorkers: number) {
    const live = () => this.liveWorkers().length;
    new Gauge({
      name: "app_workers",
      help: "API worker processes serving requests right now (PFA-312).",
      registers: [this.registry],
      aggregator: "first",
      collect() {
        this.set(live());
      },
    });
    new Gauge({
      name: "app_workers_max",
      help: "The most API worker processes the load may bring up (PFA_API_MAX_WORKERS).",
      registers: [this.registry],
      aggregator: "first",
    }).set(maxWorkers);
  }

  start(): void {
    cluster.on("message", (worker, message: ClusterMessage) => this.onMessage(worker, message));
    cluster.on("exit", (worker, code, signal) => this.onExit(worker, { code, signal }));
    for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => this.stop());

    this.externalCalls.start();
    this.fork();
    this.timer = setInterval(() => void this.sample(), SCALING.sampleMs);
    logger.info({ "cluster.max_workers": this.maxWorkers }, "API cluster started with 1 worker");
  }

  private liveWorkers(): Worker[] {
    return Object.values(cluster.workers ?? {}).filter(
      (worker): worker is Worker => !!worker && !worker.isDead() && !this.retiring.has(worker.id),
    );
  }

  private fork(): void {
    const leader = this.leaderId === null;
    const worker = cluster.fork({ [CRON_LEADER_ENV]: leader ? "1" : "0" });
    if (leader) this.leaderId = worker.id;
  }

  /** Asks every worker how busy its loop has been, then lets the rule decide. */
  private async sample(): Promise<void> {
    if (this.stopping || this.sampling) return;
    this.sampling = true;
    try {
      const workers = this.liveWorkers();
      if (workers.length === 0) return;
      const replies = await Promise.all(workers.map((worker) => this.ask(worker, CLUSTER_MESSAGE.loadRequest)));
      // No answer within the timeout: the loop is too busy to reply, which is the answer.
      const loads = replies.map((reply) => (reply?.type === CLUSTER_MESSAGE.loadReport ? reply.utilization : 1));
      this.history.push(loads.reduce((sum, load) => sum + load, 0) / loads.length);
      if (this.history.length > HISTORY_LENGTH) this.history.shift();
      this.apply(workers);
    } finally {
      this.sampling = false;
    }
  }

  private apply(workers: Worker[]): void {
    const decision = decideScale({
      workers: workers.length,
      maxWorkers: this.maxWorkers,
      history: this.history,
      sinceChangeMs: Date.now() - this.lastChange,
    });
    if (decision === SCALE_DECISION.hold) return;

    const mean = this.history.at(-1);
    if (decision === SCALE_DECISION.up) {
      this.fork();
      logger.info({ "cluster.workers": workers.length + 1, "cluster.utilization": mean }, "API worker added");
    } else {
      // The newest worker that is not the cron leader: the leader stays for the scheduled jobs.
      const victim = workers.filter((worker) => worker.id !== this.leaderId).at(-1);
      if (!victim) return;
      this.retiring.add(victim.id);
      // Nest drains on SIGINT: requests in flight finish, nothing new reaches a closing server.
      victim.process.kill("SIGINT");
      logger.info({ "cluster.workers": workers.length - 1, "cluster.utilization": mean }, "API worker removed");
    }
    this.lastChange = Date.now();
    this.history.length = 0;
  }

  private ask(worker: Worker, type: typeof CLUSTER_MESSAGE.loadRequest | typeof CLUSTER_MESSAGE.metricsRequest) {
    const id = this.nextRequestId++;
    return new Promise<Reply | null>((resolve) => {
      const timer = setTimeout(() => this.settle(id, null), SCALING.replyTimeoutMs);
      this.replies.set(id, (reply) => {
        clearTimeout(timer);
        resolve(reply);
      });
      worker.send({ type, id } satisfies ClusterMessage);
    });
  }

  private settle(id: number, reply: Reply | null): void {
    const resolve = this.replies.get(id);
    this.replies.delete(id);
    resolve?.(reply);
  }

  private onMessage(worker: Worker, message: ClusterMessage): void {
    switch (message.type) {
      case CLUSTER_MESSAGE.loadReport:
      case CLUSTER_MESSAGE.metricsReport:
        this.settle(message.id, message);
        return;
      case CLUSTER_MESSAGE.metricsAsk:
        void this.mergedMetrics().then((text) => {
          if (!worker.isDead()) worker.send({ type: CLUSTER_MESSAGE.metricsText, id: message.id, text });
        });
        return;
      case CLUSTER_MESSAGE.externalCall:
        this.externalCalls.add(message.call);
        return;
      default:
        return;
    }
  }

  /**
   * Every worker's registry plus this one, merged as Prometheus would: counters and histograms
   * summed, the gauges that are the same everywhere (sessions in Redis, the release) taken once.
   * A worker that does not answer is left out of this scrape rather than failing it.
   */
  private async mergedMetrics(): Promise<string> {
    const replies = await Promise.all(
      Object.values(cluster.workers ?? {})
        .filter((worker): worker is Worker => !!worker && !worker.isDead())
        .map((worker) => this.ask(worker, CLUSTER_MESSAGE.metricsRequest)),
    );
    const sets: MetricsJson[] = replies.flatMap((reply) =>
      reply?.type === CLUSTER_MESSAGE.metricsReport ? [reply.metrics] : [],
    );
    sets.push(await this.registry.getMetricsAsJSON());
    return AggregatorRegistry.aggregate(sets).metrics();
  }

  private onExit(worker: Worker, exit: WorkerExit): void {
    if (worker.id === this.leaderId) this.leaderId = null;
    const retired = this.retiring.delete(worker.id);

    if (this.stopping) {
      if (Object.values(cluster.workers ?? {}).every((other) => !other || other.isDead())) void this.leave();
      return;
    }
    if (retired) return;

    logger.error({ "process.exit_code": exit.code, "process.signal": exit.signal }, "API worker died, replacing it");
    setTimeout(() => {
      if (!this.stopping) this.fork();
    }, SCALING.respawnDelayMs);
  }

  /** A deploy's reload (SIGINT): every worker drains, then the primary leaves. */
  private stop(): void {
    if (this.stopping) return;
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    const workers = Object.values(cluster.workers ?? {}).filter((worker): worker is Worker => !!worker);
    if (workers.length === 0) void this.leave();
    // Once each: pm2 runs this app with `treekill: false`, so the workers hear it from here only —
    // a second SIGINT while Nest drains would kill the worker mid-request.
    for (const worker of workers) {
      if (!this.retiring.has(worker.id)) worker.process.kill("SIGINT");
    }
  }

  /** The last calls' count goes out first: two seconds at most. */
  private async leave(): Promise<void> {
    await this.externalCalls.stop();
    process.exit(0);
  }
}

export function runPrimary(maxWorkers: number): void {
  new ClusterPrimary(maxWorkers).start();
}

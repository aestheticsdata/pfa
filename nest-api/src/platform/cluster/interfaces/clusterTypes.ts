import type { CLUSTER_MESSAGE, SCALE_DECISION } from "@cluster/clusterConstants";
import type { MeasuredCall } from "@infrastructure/zeus/interfaces/zeusTypes";
import type { Registry } from "prom-client";

export type ScaleDecision = (typeof SCALE_DECISION)[keyof typeof SCALE_DECISION];

/** What the scaling rule looks at, each time the primary has sampled the workers. */
export interface ScaleInput {
  workers: number;
  maxWorkers: number;
  /** Mean event-loop utilisation of the workers, one entry per sample, oldest first. */
  history: readonly number[];
  /** Milliseconds since the worker count last changed. */
  sinceChangeMs: number;
}

export interface LoadRequest {
  type: typeof CLUSTER_MESSAGE.loadRequest;
  id: number;
}

export interface LoadReport {
  type: typeof CLUSTER_MESSAGE.loadReport;
  id: number;
  utilization: number;
}

export interface MetricsRequest {
  type: typeof CLUSTER_MESSAGE.metricsRequest;
  id: number;
}

export interface MetricsReport {
  type: typeof CLUSTER_MESSAGE.metricsReport;
  id: number;
  metrics: MetricsJson;
}

export interface MetricsAsk {
  type: typeof CLUSTER_MESSAGE.metricsAsk;
  id: number;
}

export interface MetricsText {
  type: typeof CLUSTER_MESSAGE.metricsText;
  id: number;
  text: string;
}

export interface ExternalCallEnded {
  type: typeof CLUSTER_MESSAGE.externalCall;
  call: MeasuredCall;
}

/** One registry's series as JSON — what `AggregatorRegistry.aggregate` merges. */
export type MetricsJson = Awaited<ReturnType<Registry["getMetricsAsJSON"]>>;

export type ClusterMessage =
  | LoadRequest
  | LoadReport
  | MetricsRequest
  | MetricsReport
  | MetricsAsk
  | MetricsText
  | ExternalCallEnded;

/** A worker's own metrics, as JSON for the primary to merge with the others'. */
export type MetricsSource = () => Promise<MetricsJson>;

/** How a worker ended, as `cluster`'s `exit` event reports it. */
export interface WorkerExit {
  code: number;
  signal: string | null;
}

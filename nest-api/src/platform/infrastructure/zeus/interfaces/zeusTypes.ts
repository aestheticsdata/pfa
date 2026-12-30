import type { EXTERNAL_API, ZEUS_ENDPOINT } from "@infrastructure/zeus/zeus-names";

export type ZeusEndpoint = (typeof ZEUS_ENDPOINT)[keyof typeof ZEUS_ENDPOINT];

export type ExternalApi = (typeof EXTERNAL_API)[keyof typeof EXTERNAL_API];

/** A call to an outside service that has just ended. */
export interface ExternalCall {
  api: ExternalApi;
  startedAt: Date;
  /** A status or a code, never a message: it leaves the server. Null when the call worked. */
  failure: string | null;
}

/** The same call, measured, in a form that goes from one process to another. */
export interface MeasuredCall {
  api: ExternalApi;
  occurredAt: string;
  durationMs: number;
  failure: string | null;
}

/** The calls to one service since the last count sent. */
export interface CallCount {
  total: number;
  failed: number;
  sumMs: number;
  maxMs: number;
}

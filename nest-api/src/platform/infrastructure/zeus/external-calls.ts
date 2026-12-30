import { isClusterWorker, tellExternalCall } from "@cluster/clusterWorker";
import { CallCounter } from "@infrastructure/zeus/call-counter";
import type { ExternalCall } from "@infrastructure/zeus/interfaces/zeusTypes";
import { ZeusClient } from "@infrastructure/zeus/zeus-client";
import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from "@nestjs/common";

/**
 * Where an adapter says that its call to an outside service has ended (PFA-356). On several processes
 * (PFA-312) the cluster's primary counts for all of them; a lone process counts for itself.
 */
@Injectable()
export class ExternalCalls implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ExternalCalls.name);
  private readonly counter = new CallCounter(new ZeusClient((message) => this.logger.warn(message)));

  onApplicationBootstrap(): void {
    this.counter.start();
  }

  /** After the requests in flight. A worker has counted nothing itself, so it sends nothing. */
  async onApplicationShutdown(): Promise<void> {
    await this.counter.stop();
  }

  /** Never throws, and nobody waits for it. */
  record({ api, startedAt, failure }: ExternalCall): void {
    const durationMs = Math.max(0, Date.now() - startedAt.getTime());
    const call = { api, occurredAt: startedAt.toISOString(), durationMs, failure };
    if (isClusterWorker()) tellExternalCall(call);
    else this.counter.add(call);
  }
}

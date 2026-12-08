import cluster from "node:cluster";
import { runPrimary } from "@cluster/clusterPrimary";
import { startWorkerAgent } from "@cluster/clusterWorker";
import { env } from "@config/env";
import { bootstrap } from "./server";

/**
 * One process by default. With `PFA_API_MAX_WORKERS` above 1 (production), this process becomes
 * the cluster's primary and the Nest app runs in workers it adds and removes with the load
 * (PFA-312). Static imports, not `import()`: this package compiles to CommonJS, where an
 * `import()` stays a real ESM import and the path aliases would not resolve.
 */
const maxWorkers = env.apiMaxWorkers;

if (cluster.isPrimary && maxWorkers > 1) {
  runPrimary(maxWorkers);
} else {
  if (cluster.isWorker) startWorkerAgent();
  void bootstrap();
}

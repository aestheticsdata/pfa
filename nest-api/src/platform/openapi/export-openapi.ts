// The OpenAPI document as a file (PFA-314): `pnpm openapi:export` writes `openapi.json`. Not a CI gate.
import "reflect-metadata";
import "./export-env";

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../../app.module";
import { GLOBAL_PREFIX, ROUTING_OPTIONS } from "../../app-options";
import { openApiDocument } from "./openapi-document";

/**
 * Run from `dist/`, because the Swagger CLI plugin that reads the DTOs only runs under `nest build`.
 * `preview: true` builds the module graph without instantiating a provider: no MySQL, no Redis is
 * needed to describe the routes. The `/api` prefix is the one production has.
 */
async function exportOpenApi(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    preview: true,
    logger: false,
    abortOnError: false,
    ...ROUTING_OPTIONS,
  });
  app.setGlobalPrefix(GLOBAL_PREFIX);
  const out = resolve(process.cwd(), "openapi.json");
  writeFileSync(out, `${JSON.stringify(openApiDocument(app), null, 2)}\n`);
  await app.close();
  process.stdout.write(`wrote ${out}\n`);
}

exportOpenApi().catch((error: unknown) => {
  process.stderr.write(`openapi:export failed: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});

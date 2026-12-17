import type { INestApplication } from "@nestjs/common";
import { SwaggerModule } from "@nestjs/swagger";
import { OPENAPI_PATH } from "./openapi.constants";
import { openApiDocument } from "./openapi-document";

/**
 * Only the JSON, at `/api/docs-json` (PFA-314): no Swagger UI, `/api/docs` and `/api/docs-yaml`
 * answer 404. Mounted on Express, outside every Nest guard, so it is public; the document is built
 * on the first request, not at boot. Call it after `setGlobalPrefix`, so the paths carry `/api`.
 */
export function setupOpenApi(app: INestApplication): void {
  SwaggerModule.setup(OPENAPI_PATH.json, app, () => openApiDocument(app), {
    ui: false,
    raw: ["json"],
    jsonDocumentUrl: OPENAPI_PATH.json,
  });
}

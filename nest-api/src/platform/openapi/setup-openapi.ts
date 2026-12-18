import type { INestApplication } from "@nestjs/common";
import { SwaggerModule } from "@nestjs/swagger";
import { ITINERA_REFERENCE_URL, OPENAPI_PATH } from "./openapi.constants";
import { openApiDocument } from "./openapi-document";

/**
 * Only the JSON, at `/api/docs-json` (PFA-314): no Swagger UI, `/api/docs-yaml` answers 404 and
 * `/api/docs` redirects (302) to PFA's reference page in Itinera (PFA-317). Both are mounted on
 * Express, outside every Nest guard and the global prefix, so they are public; the document is built
 * on the first request, not at boot. Call it after `setGlobalPrefix`, so the paths carry `/api`.
 */
export function setupOpenApi(app: INestApplication): void {
  SwaggerModule.setup(OPENAPI_PATH.json, app, () => openApiDocument(app), {
    ui: false,
    raw: ["json"],
    jsonDocumentUrl: OPENAPI_PATH.json,
  });
  app.getHttpAdapter().get(OPENAPI_PATH.docs, (_req, res) => res.redirect(302, ITINERA_REFERENCE_URL));
}

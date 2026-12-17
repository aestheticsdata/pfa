import { CSRF_HEADER_CANDIDATES } from "@contexts/identity/interface/csrf-token";
import { SESSION_COOKIE } from "@contexts/identity/interface/session-cookie";
import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { applySecurity } from "./apply-security";
import { OPENAPI_SECURITY } from "./openapi.constants";
import { operationIdOf, routeGuards } from "./route-guards";

const CSRF_HEADER = CSRF_HEADER_CANDIDATES[0];

const DESCRIPTION = [
  "PFA's API: spendings and their groups, receipts and OCR, price comparison, budget planning, " +
    "statistics and the dashboard, and the user's account.",
  "",
  `- **Session:** \`POST /api/users\` (email, password) signs in, sets the \`${SESSION_COOKIE}\` cookie ` +
    "(httpOnly, 10 minutes, rolling) and returns a `csrfToken`; `GET /api/users/me` and " +
    "`GET /api/users/csrf` return it again after a reload. `POST /api/users/logout` signs out.",
  `- **CSRF:** every unsafe verb on a signed-in session sends that token in \`${CSRF_HEADER}\`.`,
  "- **Public:** `GET /api/health`, sign-in, sign-up (`POST /api/users/add`, when sign-ups are open).",
].join("\n");

/**
 * The OpenAPI document (PFA-314), generated from the controllers by the Swagger CLI plugin
 * (`nest-cli.json`, which reads the class-validator DTOs), with each operation's security derived
 * from its guards (`route-guards.ts`, `apply-security.ts`). Tags: one per controller, from the plugin.
 */
export function openApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle("PFA API")
    .setDescription(DESCRIPTION)
    .setVersion("1")
    .addCookieAuth(
      SESSION_COOKIE,
      { type: "apiKey", in: "cookie", name: SESSION_COOKIE, description: "Set by `POST /api/users` (sign-in)." },
      OPENAPI_SECURITY.session,
    )
    .addApiKey(
      {
        type: "apiKey",
        in: "header",
        name: CSRF_HEADER,
        description:
          "Unsafe verbs on a session: the `csrfToken` that sign-in, `GET /api/users/me` and `GET /api/users/csrf` return.",
      },
      OPENAPI_SECURITY.csrf,
    )
    .build();
  const document = SwaggerModule.createDocument(app, config, { operationIdFactory: operationIdOf });
  return applySecurity(document, routeGuards(app));
}

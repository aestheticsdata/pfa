import type { OpenAPIObject, SecurityRequirementObject } from "@nestjs/swagger";
import type { OpenApiGuard, RouteGuards } from "./interfaces/openapiTypes";
import { OPENAPI_GUARD, OPENAPI_SECURITY } from "./openapi.constants";
import { operationsOf } from "./operations";

const SAFE_METHODS = new Set(["get", "head", "options"]);

const SESSION: SecurityRequirementObject = { [OPENAPI_SECURITY.session]: [] };
const SESSION_AND_CSRF: SecurityRequirementObject = { [OPENAPI_SECURITY.session]: [], [OPENAPI_SECURITY.csrf]: [] };
const ANONYMOUS: SecurityRequirementObject = {};

/**
 * What a caller must send to pass the guards, as `CsrfGuard` and `SessionAuthGuard` decide it:
 * - `SessionAuthGuard` → the `pfa.sid` cookie, plus `x-csrf-token` on an unsafe verb under `CsrfGuard`;
 * - `CsrfGuard` alone (logout) → nothing without a session, the token with one: both alternatives;
 * - neither → public.
 */
export function securityFor(guards: readonly OpenApiGuard[], method: string): SecurityRequirementObject[] {
  const csrf = guards.includes(OPENAPI_GUARD.csrf) && !SAFE_METHODS.has(method);
  if (guards.includes(OPENAPI_GUARD.session)) return [csrf ? SESSION_AND_CSRF : SESSION];
  return csrf ? [SESSION_AND_CSRF, ANONYMOUS] : [];
}

/**
 * Every operation gets the security its guards really apply (PFA-314), read from the
 * `@UseGuards(...)` of its controller and method — never written per route, so the document and
 * the guards cannot disagree. An operation the walk did not see (a hand-written `operationId`) stops
 * the build rather than be guessed public.
 */
export function applySecurity(doc: OpenAPIObject, routes: RouteGuards): OpenAPIObject {
  for (const { method, operation } of operationsOf(doc)) {
    const guards = routes.get(operation.operationId ?? "");
    if (guards === undefined) {
      throw new Error(`OpenAPI: no guards known for operation ${operation.operationId ?? "(no operationId)"}`);
    }
    operation.security = securityFor(guards, method);
  }
  return doc;
}

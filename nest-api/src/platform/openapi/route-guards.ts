import { CsrfGuard } from "@contexts/identity/interface/guards/csrf.guard";
import { SessionAuthGuard } from "@contexts/identity/interface/guards/session-auth.guard";
import type { INestApplication } from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { MetadataScanner, ModulesContainer } from "@nestjs/core";
import type { OpenApiGuard } from "./interfaces/openapiTypes";
import { OPENAPI_GUARD } from "./openapi.constants";

/** The guards that change what a caller sends. Any other (`SignupGuard`, the global `SyntheticIpGuard`) does not. */
const GUARD_OF = new Map<unknown, OpenApiGuard>([
  [SessionAuthGuard, OPENAPI_GUARD.session],
  [CsrfGuard, OPENAPI_GUARD.csrf],
]);

/** The operationId the document gives a route, and the key `routeGuards` files it under. */
export function operationIdOf(controllerKey: string, methodKey: string): string {
  return `${controllerKey}_${methodKey}`;
}

function guardsOn(target: object): OpenApiGuard[] {
  const guards: unknown[] = Reflect.getMetadata(GUARDS_METADATA, target) ?? [];
  return guards.flatMap((guard) => GUARD_OF.get(guard) ?? []);
}

/**
 * Walks the controllers Nest registered and reads, for each method, the guards of its class and
 * its own (PFA-314). Works on a `preview` app too: only metadata is read, nothing is instantiated.
 */
export function routeGuards(app: INestApplication): Map<string, readonly OpenApiGuard[]> {
  const scanner = new MetadataScanner();
  const routes = new Map<string, readonly OpenApiGuard[]>();
  for (const module of app.get(ModulesContainer).values()) {
    for (const { metatype } of module.controllers.values()) {
      if (typeof metatype !== "function") continue;
      const prototype = metatype.prototype as Record<string, object>;
      for (const method of scanner.getAllMethodNames(prototype)) {
        const guards = [...new Set([...guardsOn(metatype), ...guardsOn(prototype[method])])];
        routes.set(operationIdOf(metatype.name, method), guards);
      }
    }
  }
  return routes;
}

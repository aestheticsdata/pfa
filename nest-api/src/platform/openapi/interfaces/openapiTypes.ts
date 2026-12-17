import type { OperationObject } from "@nestjs/swagger";
import type { OPENAPI_GUARD } from "../openapi.constants";

/** A guard that changes what a caller must send, as the document names it. */
export type OpenApiGuard = (typeof OPENAPI_GUARD)[keyof typeof OPENAPI_GUARD];

/** The guards of each route, by operationId (`<Controller>_<method>`, see `operationIdOf`). */
export type RouteGuards = ReadonlyMap<string, readonly OpenApiGuard[]>;

/** One operation of the document, with the HTTP verb it sits under (`get`, `post`…). */
export interface DocumentOperation {
  method: string;
  operation: OperationObject;
}

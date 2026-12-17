import type { OpenAPIObject, OperationObject } from "@nestjs/swagger";
import type { DocumentOperation } from "./interfaces/openapiTypes";

/** Every operation of the document: the path items' verbs, never their shared `parameters` or `summary`. */
export function operationsOf(doc: OpenAPIObject): DocumentOperation[] {
  return Object.values(doc.paths).flatMap((item) =>
    Object.entries(item).flatMap(([method, value]) =>
      value !== null && typeof value === "object" && "responses" in value
        ? [{ method, operation: value as OperationObject }]
        : [],
    ),
  );
}

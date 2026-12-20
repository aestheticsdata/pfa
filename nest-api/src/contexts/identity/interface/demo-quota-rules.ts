import type { QuotaUsage } from "@contexts/identity/domain/interfaces/demoQuotaTypes";
import type { DemoQuotaRule, QuotaRequestParts } from "@contexts/identity/interface/interfaces/demoQuotaRuleTypes";

const hasField = (body: unknown, field: string): boolean =>
  typeof body === "object" && body !== null && (body as Record<string, unknown>)[field] !== undefined;

const paramOf = (request: QuotaRequestParts, name: string): string | null => {
  const value = request.params[name];
  return typeof value === "string" ? value : null;
};

/** The usages a request makes under its route's rules: a rule whose body field is absent counts nothing. */
export function usagesOf(rules: DemoQuotaRule[], request: QuotaRequestParts): QuotaUsage[] {
  return rules
    .filter((rule) => !rule.whenBodyHas || hasField(request.body, rule.whenBodyHas))
    .map((rule) => ({
      action: rule.action,
      item: rule.item,
      itemId: rule.itemParam ? paramOf(request, rule.itemParam) : null,
    }));
}

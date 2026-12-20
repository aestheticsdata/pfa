import type { DemoQuotaRule } from "@contexts/identity/interface/interfaces/demoQuotaRuleTypes";
import { SetMetadata } from "@nestjs/common";

export const DEMO_QUOTA_RULES = "demoQuotaRules";

/**
 * What this route counts against a demo account's quotas (PFA-338). `DemoQuotaInterceptor` reads
 * it on every request; for any other account the route runs exactly as before.
 */
export const DemoQuota = (...rules: DemoQuotaRule[]) => SetMetadata(DEMO_QUOTA_RULES, rules);

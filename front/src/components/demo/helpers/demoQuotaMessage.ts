import { isApiError } from "@helpers/http";
import { DemoImageTooLargeSchema, DemoQuotaErrorSchema } from "@src/schemas/demoAccounts";

import type { DemoQuotaMessage, DemoQuotaText } from "@components/demo/interfaces/demoTypes";
import type { DemoQuotaMeter } from "@src/schemas/demoAccounts";

const MEGABYTE = 1024 * 1024;

/**
 * What to tell a demo account whose request a quota refused (PFA-338), or null for any other
 * error: those keep their own message.
 */
export const demoQuotaMessage = (error: unknown, text: DemoQuotaText): DemoQuotaMessage | null => {
  if (!isApiError(error)) return null;
  const reached = DemoQuotaErrorSchema.safeParse(error.response.data);
  if (reached.success) {
    const { action, item, used, max } = reached.data;
    return { title: text.reached[action](text.items[item], used, max), description: text.rest[action] };
  }
  const tooLarge = DemoImageTooLargeSchema.safeParse(error.response.data);
  if (tooLarge.success) {
    return { title: text.imageTooLarge(Math.round(tooLarge.data.maxBytes / MEGABYTE)), description: text.rest.image };
  }
  return null;
};

export const isQuotaFull = (meter: DemoQuotaMeter): boolean => meter.used >= meter.max;

/** A meter's fill, 0–100. */
export const quotaPercent = (meter: DemoQuotaMeter): number =>
  meter.max > 0 ? Math.min(100, Math.round((meter.used / meter.max) * 100)) : 0;

/** Whether a demo quota refused this request: its own toast says so, nothing else should. */
export const isDemoQuotaRefusal = (error: unknown): boolean =>
  isApiError(error) &&
  (DemoQuotaErrorSchema.safeParse(error.response.data).success ||
    DemoImageTooLargeSchema.safeParse(error.response.data).success);

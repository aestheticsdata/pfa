import { isValidLifetime } from "@components/admin/helpers/demoAccountDisplay";
import { FIELD_LIMITS } from "@src/schemas/fieldLimits";
import { z } from "zod";

import type { Dictionary } from "@text/interfaces/textTypes";

const isHttpUrl = (value: string): boolean => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

/** Every field optional (PFA-337): a blank one is fine, a filled URL or email must be one. */
export const makeDemoAccountSchema = (errors: Dictionary["admin"]["form"]["errors"]) => {
  const text = (max: number) => z.string().max(max, errors.tooLong(max));
  return z.object({
    label: text(FIELD_LIMITS.demoLabel),
    recipientName: text(FIELD_LIMITS.demoLabel),
    linkedinUrl: text(FIELD_LIMITS.url).refine((value) => value.trim() === "" || isHttpUrl(value.trim()), errors.url),
    contactEmail: text(FIELD_LIMITS.email).refine(
      (value) => value.trim() === "" || z.email().safeParse(value.trim()).success,
      errors.email,
    ),
    notes: text(FIELD_LIMITS.demoNotes),
    lifetimeHours: z.number().refine(isValidLifetime, errors.lifetime),
  });
};

export type DemoAccountForm = z.infer<ReturnType<typeof makeDemoAccountSchema>>;

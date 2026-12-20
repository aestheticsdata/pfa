import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { z } from "zod";

// Recruiter demo accounts (PFA-337): the admin's list and generation, and the demo account's own
// dates for its banner. Dates arrive as ISO strings.

const nullableText = z.string().nullable();

export const DemoAccountSchema = z.object({
  id: z.string(),
  number: z.number(),
  status: z.enum([DEMO_STATUS.pending, DEMO_STATUS.active, DEMO_STATUS.expired, DEMO_STATUS.deleted]),
  label: nullableText,
  recipientName: nullableText,
  linkedinUrl: nullableText,
  contactEmail: nullableText,
  notes: nullableText,
  lifetimeHours: z.number(),
  createdAt: z.string(),
  firstUsedAt: z.string().nullable(),
  deletesAt: z.string().nullable(),
  deletedAt: z.string().nullable(),
});

export const DemoAccountListSchema = z.array(DemoAccountSchema);

/** The creation's answer: the only one that carries the password. */
export const GeneratedDemoAccountSchema = z.object({
  account: DemoAccountSchema,
  /** `/demo/<token>`: the browser puts the origin in front (`demoLinkUrl`). */
  path: z.string(),
  login: z.string(),
  password: z.string(),
});

export const DemoLinkSchema = z.object({ path: z.string() });

export const DemoSelfSchema = z.object({
  lifetimeHours: z.number(),
  firstUsedAt: z.string().nullable(),
  deletesAt: z.string().nullable(),
});

export type DemoAccount = z.infer<typeof DemoAccountSchema>;
export type GeneratedDemoAccount = z.infer<typeof GeneratedDemoAccountSchema>;
export type DemoSelf = z.infer<typeof DemoSelfSchema>;

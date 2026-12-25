import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { DEMO_QUOTA_ACTION, DEMO_QUOTA_CODE, DEMO_QUOTA_ITEM } from "@components/demo/config/demoQuota";
import { z } from "zod";

// Recruiter demo accounts (PFA-337): the admin's list and generation, and the demo account's own
// dates for its banner. Dates arrive as ISO strings.

const nullableText = z.string().nullable();

const QuotaItemSchema = z.enum(DEMO_QUOTA_ITEM);

const QuotaMeterSchema = z.object({ item: QuotaItemSchema, used: z.number(), max: z.number() });

/** What a demo account used of its quotas (PFA-338): its own card, and the admin's list. */
export const DemoQuotasSchema = z.object({
  images: QuotaMeterSchema,
  creations: z.array(QuotaMeterSchema),
  settings: z.array(QuotaMeterSchema),
  edits: z.object({ used: z.number(), perItem: z.number() }),
});

/** A request a demo quota refused (429). */
export const DemoQuotaErrorSchema = z.object({
  code: z.literal(DEMO_QUOTA_CODE.reached),
  action: z.enum(DEMO_QUOTA_ACTION),
  item: QuotaItemSchema,
  used: z.number(),
  max: z.number(),
});

/** A demo account's image over its size limit (400). */
export const DemoImageTooLargeSchema = z.object({
  code: z.literal(DEMO_QUOTA_CODE.imageTooLarge),
  maxBytes: z.number(),
});

/** A demo account's Postwell mailbox (PFA-351); its address is also its login. */
export const DemoMailboxSchema = z.object({ address: z.string(), url: z.string(), password: z.string() });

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
  /** In the list only (not the creation's answer); null once the account is deleted. */
  quotas: DemoQuotasSchema.nullable().optional(),
  /** In the list only (PFA-343): the login while the account can be used, else null. */
  login: z.string().nullable().optional(),
  /** In the list only (PFA-343): false for an older account whose password must be issued anew. */
  hasPassword: z.boolean().optional(),
  /** In the list only (PFA-344): the link's path and the password while the account can be used. */
  linkPath: z.string().nullable().optional(),
  password: z.string().nullable().optional(),
  /** In the list only (PFA-348): a notice about the account is still unread. */
  unread: z.boolean().optional(),
  /** In the list only (PFA-351): null without a mailbox, absent when the API has no mail settings. */
  mailbox: DemoMailboxSchema.nullable().optional(),
});

export const DemoAccountListSchema = z.array(DemoAccountSchema);

/** The creation's answer: the only one that carries the password. */
export const GeneratedDemoAccountSchema = z.object({
  account: DemoAccountSchema,
  /** `/demo/<token>`: the browser puts the origin in front (`demoLinkUrl`). */
  path: z.string(),
  login: z.string(),
  password: z.string(),
  /** Null when it could not be made yet, absent when the API has no mail settings (PFA-351). */
  mailbox: DemoMailboxSchema.nullable().optional(),
});

export const DemoLinkSchema = z.object({ path: z.string() });

/** The login and password again (PFA-343), or a newly issued password. */
export const DemoCredentialsSchema = z.object({ login: z.string(), password: z.string() });

export const DemoSelfSchema = z.object({
  lifetimeHours: z.number(),
  firstUsedAt: z.string().nullable(),
  deletesAt: z.string().nullable(),
  quotas: DemoQuotasSchema,
});

export type DemoAccount = z.infer<typeof DemoAccountSchema>;
export type GeneratedDemoAccount = z.infer<typeof GeneratedDemoAccountSchema>;
export type DemoCredentials = z.infer<typeof DemoCredentialsSchema>;
export type DemoMailbox = z.infer<typeof DemoMailboxSchema>;
export type DemoSelf = z.infer<typeof DemoSelfSchema>;
export type DemoQuotas = z.infer<typeof DemoQuotasSchema>;
export type DemoQuotaMeter = z.infer<typeof QuotaMeterSchema>;
export type DemoQuotaError = z.infer<typeof DemoQuotaErrorSchema>;

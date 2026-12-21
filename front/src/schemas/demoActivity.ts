import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, DEMO_NOTICE } from "@components/admin/config/demoActivity";
import { DemoAccountSchema } from "@src/schemas/demoAccounts";
import { z } from "zod";

// The demo accounts' activity log and the admin's notices (PFA-339). Dates arrive as ISO strings.

/** A record's fields as the log keeps them: plain values; a category by its name. */
const ValuesSchema = z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).nullable();

export const DemoActivityEntrySchema = z.object({
  id: z.string(),
  at: z.string(),
  action: z.enum(ACTIVITY_ACTION),
  subject: z.enum(ACTIVITY_SUBJECT),
  label: z.string().nullable(),
  before: ValuesSchema,
  after: ValuesSchema,
});

export const DemoImageSchema = z.object({
  file: z.string(),
  at: z.string(),
  label: z.string().nullable(),
});

export const DemoActivitySchema = z.object({
  account: DemoAccountSchema,
  entries: z.array(DemoActivityEntrySchema),
  images: z.array(DemoImageSchema),
});

export const DemoNoticeSchema = z.object({
  id: z.string(),
  demoAccountId: z.string(),
  label: z.string().nullable(),
  number: z.number(),
  kind: z.enum(DEMO_NOTICE),
  startedAt: z.string(),
  lastAt: z.string(),
  /**
   * How many of each action, keyed `<action>.<subject>`; for a filled quota `<quota>.<item>` and its
   * limit; for a deletion ahead, `deletesAt` in epoch milliseconds (PFA-348).
   */
  summary: z.record(z.string(), z.number()),
  read: z.boolean(),
  warning: z.boolean(),
});

export const DemoNoticeListSchema = z.array(DemoNoticeSchema);

export const DemoUnreadSchema = z.object({
  count: z.number(),
  warning: z.boolean(),
  /** The newest unread notice, for the in-app toast (PFA-348). */
  latest: DemoNoticeSchema.nullable().optional(),
});

export const DemoImageDataSchema = z.object({ data: z.string() });

export type DemoActivityEntry = z.infer<typeof DemoActivityEntrySchema>;
export type DemoActivity = z.infer<typeof DemoActivitySchema>;
export type DemoImage = z.infer<typeof DemoImageSchema>;
export type DemoNotice = z.infer<typeof DemoNoticeSchema>;
export type DemoUnread = z.infer<typeof DemoUnreadSchema>;

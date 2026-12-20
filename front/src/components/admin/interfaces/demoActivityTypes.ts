import type { ACTIVITY_ACTION, ACTIVITY_SUBJECT, DEMO_NOTICE } from "@components/admin/config/demoActivity";
import type { DemoActivityEntry } from "@src/schemas/demoActivity";

export type ActivityAction = (typeof ACTIVITY_ACTION)[keyof typeof ACTIVITY_ACTION];
export type ActivitySubject = (typeof ACTIVITY_SUBJECT)[keyof typeof ACTIVITY_SUBJECT];
export type DemoNoticeKind = (typeof DEMO_NOTICE)[keyof typeof DEMO_NOTICE];

/** One image of the admin's gallery: which account, which file. */
export interface DemoImageRef {
  accountId: string;
  file: string;
}

/** The log's entries of one calendar day, oldest first. */
export interface ActivityDay {
  /** `YYYY-MM-DD`, local time. */
  day: string;
  entries: DemoActivityEntry[];
}

/** One field of an entry, as the timeline shows it: its name, what it was, what it became. */
export interface ActivityChange {
  key: string;
  before: string | null;
  after: string | null;
}

/** How values are written out in the active locale. */
export interface ValueFormat {
  locale: string;
  amount: (value: number) => string;
  day: (iso: string) => string;
  yes: string;
  no: string;
}

/** A burst's summary as counts per action and subject, read back from `<action>.<subject>` keys. */
export interface SummaryPart {
  action: ActivityAction;
  subject: ActivitySubject;
  count: number;
}

/** How many of each kind of change the log holds, for the activity screen's tiles. */
export interface ActivityCounts {
  actions: number;
  sessions: number;
  created: number;
  updated: number;
  deleted: number;
}

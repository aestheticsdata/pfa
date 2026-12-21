import type { DEMO_NOTICE } from "@contexts/identity/domain/demo-activity";
import type { DemoAccountView } from "@contexts/identity/domain/interfaces/demoAccountTypes";
import type { ActivityAction, ActivitySubject, ActivityValues } from "@shared-kernel/interfaces/sharedKernelTypes";

export type DemoNoticeKind = (typeof DEMO_NOTICE)[keyof typeof DEMO_NOTICE];

/** One logged action of a demo account (PFA-339). What was done and when: nothing about who. */
export interface DemoActivityRecord {
  id: string;
  demoAccountId: string;
  at: Date;
  action: ActivityAction;
  subject: ActivitySubject;
  label: string | null;
  before: ActivityValues | null;
  after: ActivityValues | null;
}

/** How many of each action a burst holds, keyed `<action>.<subject>`: `{ "created.spending": 2 }`. */
export type NoticeSummary = Record<string, number>;

/**
 * One notice for the admin: a first use, or a burst of actions closed after 15 quiet minutes; a
 * filled quota, its summary `{ "<quota>.<item>": max }`; an automatic deletion ahead, its summary
 * `{ deletesAt: <epoch ms> }` (PFA-348).
 */
export interface DemoNotice {
  id: string;
  demoAccountId: string;
  kind: DemoNoticeKind;
  startedAt: Date;
  lastAt: Date;
  summary: NoticeSummary;
  readAt: Date | null;
}

/** A notice as the admin's list shows it, with the account's name. */
export interface DemoNoticeView {
  id: string;
  demoAccountId: string;
  /** The account's label, else its recipient, or null for the "Démo n° 3" fallback. */
  label: string | null;
  number: number;
  kind: DemoNoticeKind;
  startedAt: Date;
  lastAt: Date;
  summary: NoticeSummary;
  read: boolean;
  /** Something to look at first: a quota hit, a refused sign-in, an image. */
  warning: boolean;
}

/**
 * The admin badge: unread notices, and whether any of them is a warning. `latest` is the newest
 * unread one, for the toast that tells the admin of a new notice while in the app (PFA-348).
 */
export interface DemoUnread {
  count: number;
  warning: boolean;
  latest: DemoNoticeView | null;
}

/** An image a demo account sent, for the admin's gallery. */
export interface DemoImage {
  file: string;
  at: Date;
  /** The record it was attached to, as the log names it. */
  label: string | null;
}

/** One demo account's activity screen. */
export interface DemoActivityView {
  account: DemoAccountView;
  entries: DemoActivityRecord[];
  images: DemoImage[];
}

/** An action for one demo account, once it is known whose it is. */
export type DemoActivityInput = Omit<DemoActivityRecord, "id" | "demoAccountId" | "at" | "before" | "after"> & {
  before?: ActivityValues | null;
  after?: ActivityValues | null;
};

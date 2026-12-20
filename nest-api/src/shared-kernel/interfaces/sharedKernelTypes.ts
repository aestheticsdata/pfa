import type { ACTIVITY_ACTION, ACTIVITY_SUBJECT } from "@shared-kernel/activity-log";
import type { DOMAIN_ERROR_KIND } from "@shared-kernel/domain-error";

/** How a broken business rule reads from outside the domain (PFA-272). */
export type DomainErrorKind = (typeof DOMAIN_ERROR_KIND)[keyof typeof DOMAIN_ERROR_KIND];

/** Something that happened in the domain, named in the past tense (PFA-272). */
export interface DomainEvent {
  readonly name: string;
  readonly ownerId: string;
}

/** Reacts to one kind of domain event. */
export type DomainEventHandler = (event: DomainEvent) => Promise<void>;

/** What an action did (PFA-339): created, updated, deleted, an image sent, a quota hit. */
export type ActivityAction = (typeof ACTIVITY_ACTION)[keyof typeof ACTIVITY_ACTION];

/** What an action was done to (PFA-339). */
export type ActivitySubject = (typeof ACTIVITY_SUBJECT)[keyof typeof ACTIVITY_SUBJECT];

/**
 * A record's fields as the admin reads them in the activity log: plain values only, an amount as
 * its decimal text, a day as `YYYY-MM-DD`. A `categoryId` is shown as the category's name.
 */
export type ActivityValues = Record<string, string | number | boolean | null>;

/**
 * One action of a user, for the demo activity log (PFA-339). `before` is the record as it was
 * (updated, deleted), `after` as it became (created, updated). Never anything about the visitor.
 */
export interface ActivityEntry {
  ownerId: string;
  action: ActivityAction;
  subject: ActivitySubject;
  /** The record's name in the log: a spending's label, a category's name. */
  label: string | null;
  before?: ActivityValues | null;
  after?: ActivityValues | null;
}

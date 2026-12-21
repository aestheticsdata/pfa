import type {
  DemoActivityRecord,
  DemoNotice,
  DemoNoticeKind,
} from "@contexts/identity/domain/interfaces/demoActivityTypes";

/** The demo accounts' activity log and the admin's notices (PFA-339). */
export abstract class DemoActivityRepository {
  /** Kept as given, except a `categoryId` value, stored as the category's name. */
  abstract add(record: DemoActivityRecord): Promise<void>;
  /** Oldest first. */
  abstract forAccount(demoAccountId: string): Promise<DemoActivityRecord[]>;
  /** The account's latest notice of this kind, or null. */
  abstract lastNotice(demoAccountId: string, kind: DemoNoticeKind): Promise<DemoNotice | null>;
  /** The account's notices of this kind, in no set order (PFA-348). */
  abstract noticesOf(demoAccountId: string, kind: DemoNoticeKind): Promise<DemoNotice[]>;
  /** Inserted, or updated when its ID exists. */
  abstract saveNotice(notice: DemoNotice): Promise<void>;
  /** Newest burst first. */
  abstract notices(limit: number): Promise<DemoNotice[]>;
  abstract unread(): Promise<DemoNotice[]>;
  /** The given notices, or every unread one when `ids` is null. */
  abstract markRead(ids: string[] | null, at: Date): Promise<void>;
}

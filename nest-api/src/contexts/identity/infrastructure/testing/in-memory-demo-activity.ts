import type {
  DemoActivityRecord,
  DemoNotice,
  DemoNoticeKind,
} from "@contexts/identity/domain/interfaces/demoActivityTypes";
import { DemoActivityRepository } from "@contexts/identity/domain/ports/demo-activity.repository";

/** A driven adapter for unit tests (PFA-339): the log and the notices in memory. */
export class InMemoryDemoActivityRepository extends DemoActivityRepository {
  readonly records: DemoActivityRecord[] = [];
  readonly notes: DemoNotice[] = [];

  async add(record: DemoActivityRecord): Promise<void> {
    this.records.push(record);
  }

  async forAccount(demoAccountId: string): Promise<DemoActivityRecord[]> {
    return this.records.filter((record) => record.demoAccountId === demoAccountId);
  }

  async lastNotice(demoAccountId: string, kind: DemoNoticeKind): Promise<DemoNotice | null> {
    const mine = await this.noticesOf(demoAccountId, kind);
    return mine.sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime())[0] ?? null;
  }

  async noticesOf(demoAccountId: string, kind: DemoNoticeKind): Promise<DemoNotice[]> {
    return this.notes.filter((notice) => notice.demoAccountId === demoAccountId && notice.kind === kind);
  }

  async saveNotice(notice: DemoNotice): Promise<void> {
    const index = this.notes.findIndex((note) => note.id === notice.id);
    if (index === -1) this.notes.push(notice);
    else this.notes[index] = notice;
  }

  async notices(limit: number): Promise<DemoNotice[]> {
    return [...this.notes].sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime()).slice(0, limit);
  }

  async unread(): Promise<DemoNotice[]> {
    return this.notes.filter((notice) => notice.readAt === null);
  }

  async markRead(ids: string[] | null, at: Date): Promise<void> {
    for (const notice of this.notes) {
      if (notice.readAt === null && (!ids || ids.includes(notice.id))) notice.readAt = at;
    }
  }
}

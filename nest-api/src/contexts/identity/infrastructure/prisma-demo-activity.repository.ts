import type {
  DemoActivityRecord,
  DemoNotice,
  DemoNoticeKind,
  NoticeSummary,
} from "@contexts/identity/domain/interfaces/demoActivityTypes";
import { DemoActivityRepository } from "@contexts/identity/domain/ports/demo-activity.repository";
import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import type { DemoActivities, DemoNotifications, Prisma } from "@generated/prisma/client";
import { Injectable } from "@nestjs/common";
import type { ActivityAction, ActivitySubject, ActivityValues } from "@shared-kernel/interfaces/sharedKernelTypes";

/** The key a use case names a category by; the log keeps the name, which outlives a deletion. */
const CATEGORY_ID = "categoryId";
const CATEGORY = "category";
const LABEL_MAX = 100;

const valuesOf = (json: Prisma.JsonValue | null): ActivityValues | null =>
  json && typeof json === "object" && !Array.isArray(json) ? (json as ActivityValues) : null;

const toRecord = (row: DemoActivities): DemoActivityRecord => ({
  id: row.ID,
  demoAccountId: row.demoAccountID,
  at: row.at,
  action: row.action as ActivityAction,
  subject: row.subject as ActivitySubject,
  label: row.label,
  before: valuesOf(row.before),
  after: valuesOf(row.after),
});

const toNotice = (row: DemoNotifications): DemoNotice => ({
  id: row.ID,
  demoAccountId: row.demoAccountID,
  kind: row.kind as DemoNoticeKind,
  startedAt: row.startedAt,
  lastAt: row.lastAt,
  summary: (valuesOf(row.summary) ?? {}) as NoticeSummary,
  readAt: row.readAt,
});

const jsonOf = (values: ActivityValues | null) => values ?? undefined;

/**
 * Writes through the open transaction when there is one (PFA-341): an entry commits or rolls back
 * with the change it describes, and a retried transaction never logs twice.
 */
@Injectable()
export class PrismaDemoActivityRepository extends DemoActivityRepository {
  constructor(private readonly uow: PrismaUnitOfWork) {
    super();
  }

  private get prisma() {
    return this.uow.db;
  }

  async add(record: DemoActivityRecord): Promise<void> {
    const names = await this.categoryNames([record.before, record.after]);
    await this.prisma.demoActivities.create({
      data: {
        ID: record.id,
        demoAccountID: record.demoAccountId,
        at: record.at,
        action: record.action,
        subject: record.subject,
        label: record.label?.slice(0, LABEL_MAX) ?? null,
        before: jsonOf(withCategoryName(record.before, names)),
        after: jsonOf(withCategoryName(record.after, names)),
      },
    });
  }

  async forAccount(demoAccountId: string): Promise<DemoActivityRecord[]> {
    const rows = await this.prisma.demoActivities.findMany({
      where: { demoAccountID: demoAccountId },
      orderBy: { at: "asc" },
    });
    return rows.map(toRecord);
  }

  async lastNotice(demoAccountId: string, kind: DemoNoticeKind): Promise<DemoNotice | null> {
    const row = await this.prisma.demoNotifications.findFirst({
      where: { demoAccountID: demoAccountId, kind },
      orderBy: { lastAt: "desc" },
    });
    return row ? toNotice(row) : null;
  }

  async noticesOf(demoAccountId: string, kind: DemoNoticeKind): Promise<DemoNotice[]> {
    const rows = await this.prisma.demoNotifications.findMany({ where: { demoAccountID: demoAccountId, kind } });
    return rows.map(toNotice);
  }

  async saveNotice(notice: DemoNotice): Promise<void> {
    const fields = {
      demoAccountID: notice.demoAccountId,
      kind: notice.kind,
      startedAt: notice.startedAt,
      lastAt: notice.lastAt,
      summary: notice.summary,
      readAt: notice.readAt,
    };
    await this.prisma.demoNotifications.upsert({
      where: { ID: notice.id },
      create: { ID: notice.id, ...fields },
      update: fields,
    });
  }

  async notices(limit: number): Promise<DemoNotice[]> {
    const rows = await this.prisma.demoNotifications.findMany({ orderBy: { lastAt: "desc" }, take: limit });
    return rows.map(toNotice);
  }

  async unread(): Promise<DemoNotice[]> {
    return (await this.prisma.demoNotifications.findMany({ where: { readAt: null } })).map(toNotice);
  }

  async markRead(ids: string[] | null, at: Date): Promise<void> {
    await this.prisma.demoNotifications.updateMany({
      where: { readAt: null, ...(ids ? { ID: { in: ids } } : {}) },
      data: { readAt: at },
    });
  }

  private async categoryNames(values: (ActivityValues | null)[]): Promise<Map<string, string>> {
    const ids = values.flatMap((v) => (typeof v?.[CATEGORY_ID] === "string" ? [v[CATEGORY_ID]] : []));
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.categories.findMany({
      where: { ID: { in: ids } },
      select: { ID: true, name: true },
    });
    return new Map(rows.map((row) => [row.ID, row.name]));
  }
}

/** `categoryId` swapped for `category`, its name: an ID means nothing to the admin. */
export function withCategoryName(values: ActivityValues | null, names: Map<string, string>): ActivityValues | null {
  if (!values || !(CATEGORY_ID in values)) return values;
  const { [CATEGORY_ID]: id, ...rest } = values;
  return { ...rest, [CATEGORY]: typeof id === "string" ? (names.get(id) ?? null) : null };
}

import { randomUUID } from "node:crypto";
import type { DemoAccount } from "@contexts/identity/domain/demo-account";
import {
  DELETES_AT_KEY,
  DEMO_NOTICE,
  extendBurst,
  isDeletionEve,
  isOpenBurst,
  momentNotice,
  NOTICE_LIST_LIMIT,
  noticeKindOf,
  noticeWarns,
  quotaKey,
  summaryKey,
} from "@contexts/identity/domain/demo-activity";
import { QUOTA_ACTION, QUOTA_ITEM } from "@contexts/identity/domain/demo-quota";
import { UnknownDemoAccount } from "@contexts/identity/domain/identity-errors";
import type { DemoAccountState, DemoSignIn } from "@contexts/identity/domain/interfaces/demoAccountTypes";
import type {
  DemoActivityInput,
  DemoActivityView,
  DemoImage,
  DemoNotice,
  DemoNoticeView,
  DemoUnread,
} from "@contexts/identity/domain/interfaces/demoActivityTypes";
import { DemoAccountRepository } from "@contexts/identity/domain/ports/demo-account.repository";
import { DemoActivityRepository } from "@contexts/identity/domain/ports/demo-activity.repository";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import type { ActivityEntry, ActivityValues } from "@shared-kernel/interfaces/sharedKernelTypes";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

/**
 * The demo accounts' activity log and the admin's notices (PFA-339). Every use case reports what a
 * user did through {@link ActivityLog}; only a demo account's actions are kept. What is kept is
 * the action and its time, never anything about the visitor: no address, no browser.
 */
@Injectable()
export class DemoActivityService extends ActivityLog {
  constructor(
    private readonly demos: DemoAccountRepository,
    private readonly log: DemoActivityRepository,
    @InjectPinoLogger(DemoActivityService.name) private readonly logger: PinoLogger,
  ) {
    super();
  }

  /**
   * A use case's report. Nothing for an account that is not a demo account. A failure to log is
   * itself logged and swallowed: the visitor's action is already saved and must not answer 500.
   */
  async record(entry: ActivityEntry): Promise<void> {
    try {
      const demo = await this.demos.byUserId(entry.ownerId);
      if (!demo) return;
      const { ownerId: _ownerId, ...input } = entry;
      await this.add(demo, input);
    } catch (error) {
      this.logger.error({ err: error, "event.action": "demo-activity-record" }, "demo activity not recorded");
    }
  }

  /** A sign-in into a demo account, by link or password; the first one starts its lifetime. */
  signedIn(demo: DemoAccount, method: DemoSignIn, first: boolean): Promise<void> {
    return this.add(demo, {
      action: first ? ACTIVITY_ACTION.firstSignIn : ACTIVITY_ACTION.signedIn,
      subject: ACTIVITY_SUBJECT.account,
      label: null,
      after: { method },
    });
  }

  /**
   * A sign-in refused on a known demo account: its link after its lifetime, a wrong password for
   * its login. Counted on the account, without anything about who tried.
   */
  signInRefused(demo: DemoAccount, method: DemoSignIn): Promise<void> {
    return this.add(demo, {
      action: ACTIVITY_ACTION.signInRefused,
      subject: ACTIVITY_SUBJECT.account,
      label: null,
      after: { method },
    });
  }

  /** One account's log, oldest first, with the images it sent. */
  async activity(demoAccountId: string): Promise<DemoActivityView> {
    const demo = await this.demos.byId(demoAccountId);
    if (!demo) throw new UnknownDemoAccount();
    const entries = await this.log.forAccount(demoAccountId);
    const images: DemoImage[] = entries.flatMap((entry) => {
      const file = entry.after?.file;
      return entry.action === ACTIVITY_ACTION.imageUploaded && typeof file === "string"
        ? [{ file, at: entry.at, label: entry.label }]
        : [];
    });
    return { account: demo.view(new Date()), entries, images };
  }

  /**
   * The account whose image the admin asks for: only a file this demo account sent, as its log
   * names it, so no other file of any account is ever reachable from the admin's gallery.
   */
  async imageOwner(demoAccountId: string, file: string): Promise<string | null> {
    const demo = await this.demos.byId(demoAccountId);
    if (!demo?.userId) return null;
    const entries = await this.log.forAccount(demoAccountId);
    const sent = entries.some((entry) => entry.action === ACTIVITY_ACTION.imageUploaded && entry.after?.file === file);
    return sent ? demo.userId : null;
  }

  async notices(): Promise<DemoNoticeView[]> {
    const names = new Map((await this.demos.all()).map((demo) => [demo.id, demo.snapshot()]));
    return (await this.log.notices(NOTICE_LIST_LIMIT)).map((notice) =>
      noticeView(notice, names.get(notice.demoAccountId)),
    );
  }

  /** The badge, and the newest unread notice for the in-app toast (PFA-348). */
  async unread(): Promise<DemoUnread> {
    const unread = await this.log.unread();
    const newest = unread.reduce<DemoNotice | null>(
      (latest, notice) => (!latest || notice.lastAt.getTime() > latest.lastAt.getTime() ? notice : latest),
      null,
    );
    const demo = newest ? await this.demos.byId(newest.demoAccountId) : null;
    return {
      count: unread.length,
      warning: unread.some(noticeWarns),
      latest: newest ? noticeView(newest, demo?.snapshot()) : null,
    };
  }

  /** The demo accounts with an unread notice, for the dot in the admin's list (PFA-348). */
  async unreadAccounts(): Promise<Set<string>> {
    return new Set((await this.log.unread()).map((notice) => notice.demoAccountId));
  }

  /**
   * The day before an automatic deletion (PFA-348): one notice per account in use whose deletion
   * comes within a day, again only if the admin moves the date. Answers how many were written.
   */
  async warnDeletions(now: Date): Promise<number> {
    let written = 0;
    for (const demo of await this.demos.all()) {
      const deletesAt = demo.isUsable(now) ? demo.deletesAt() : null;
      if (!isDeletionEve(deletesAt, now)) continue;
      const sent = await this.log.noticesOf(demo.id, DEMO_NOTICE.deleteSoon);
      if (sent.some((notice) => notice.summary[DELETES_AT_KEY] === deletesAt.getTime())) continue;
      await this.log.saveNotice(
        momentNotice(
          {
            id: randomUUID(),
            demoAccountId: demo.id,
            kind: DEMO_NOTICE.deleteSoon,
            summary: { [DELETES_AT_KEY]: deletesAt.getTime() },
          },
          now,
        ),
      );
      written++;
    }
    return written;
  }

  /** The given notices, or all of them when `ids` is omitted. */
  markRead(ids: string[] | null): Promise<void> {
    return this.log.markRead(ids, new Date());
  }

  private async add(demo: DemoAccount, input: DemoActivityInput): Promise<void> {
    const now = new Date();
    await this.log.add({
      ...input,
      before: input.before ?? null,
      after: input.after ?? null,
      id: randomUUID(),
      demoAccountId: demo.id,
      at: now,
    });
    const kind = noticeKindOf(input.action);
    if (!kind) return;

    const key = summaryKey(input.action, input.subject);
    const last = kind === DEMO_NOTICE.activity ? await this.log.lastNotice(demo.id, kind) : null;
    const notice: DemoNotice = isOpenBurst(last, now)
      ? extendBurst(last, key, now)
      : {
          id: randomUUID(),
          demoAccountId: demo.id,
          kind,
          startedAt: now,
          lastAt: now,
          summary: { [key]: 1 },
          readAt: null,
        };
    await this.log.saveNotice(notice);
    if (input.action === ACTIVITY_ACTION.quotaRefused) await this.quotaFull(demo, input.after ?? null, now);
  }

  /**
   * A quota the account filled (PFA-348), told once per quota: the first refusal is when the
   * account stands at its limit. The refusal itself stays in the burst, with the others.
   */
  private async quotaFull(demo: DemoAccount, after: ActivityValues | null, now: Date): Promise<void> {
    const quota = Object.values(QUOTA_ACTION).find((value) => value === after?.quota);
    const item = Object.values(QUOTA_ITEM).find((value) => value === after?.item);
    const max = after?.max;
    if (!quota || !item || typeof max !== "number") return;
    const key = quotaKey(quota, item);
    const sent = await this.log.noticesOf(demo.id, DEMO_NOTICE.quotaFull);
    if (sent.some((notice) => key in notice.summary)) return;
    await this.log.saveNotice(
      momentNotice(
        { id: randomUUID(), demoAccountId: demo.id, kind: DEMO_NOTICE.quotaFull, summary: { [key]: max } },
        now,
      ),
    );
  }
}

/** A notice as the admin's list shows it, named after its account. */
function noticeView(notice: DemoNotice, demo: Readonly<DemoAccountState> | undefined): DemoNoticeView {
  return {
    id: notice.id,
    demoAccountId: notice.demoAccountId,
    label: demo?.label ?? demo?.recipientName ?? null,
    number: demo?.number ?? 0,
    kind: notice.kind,
    startedAt: notice.startedAt,
    lastAt: notice.lastAt,
    summary: notice.summary,
    read: notice.readAt !== null,
    warning: noticeWarns(notice),
  };
}

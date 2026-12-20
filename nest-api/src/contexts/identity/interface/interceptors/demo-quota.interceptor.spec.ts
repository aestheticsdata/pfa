import { DEMO_QUOTA_LIMITS } from "@config/demo-quotas";
import { DemoQuotasService } from "@contexts/identity/application/demo-quotas.service";
import { QUOTA_ACTION, QUOTA_ITEM } from "@contexts/identity/domain/demo-quota";
import { DemoImageTooLarge, DemoQuotaReached } from "@contexts/identity/domain/identity-errors";
import { InMemoryDemoQuotaLedger } from "@contexts/identity/infrastructure/testing/in-memory-demo-quota-ledger";
import { DEMO_QUOTA_RULES } from "@contexts/identity/interface/decorators/demo-quota.decorator";
import { DemoQuotaInterceptor } from "@contexts/identity/interface/interceptors/demo-quota.interceptor";
import type { DemoQuotaRule } from "@contexts/identity/interface/interfaces/demoQuotaRuleTypes";
import type { CallHandler, ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT } from "@shared-kernel/activity-log";
import { RecordingActivityLog } from "@shared-kernel/testing/recording-activity-log";
import { firstValueFrom, of, throwError } from "rxjs";

const DEMO = "demo-user";

interface FakeRequest {
  user?: { id: string };
  session?: { isDemo?: boolean };
  params: Record<string, string>;
  body: unknown;
  headers: Record<string, string>;
}

const contextFor = (request: FakeRequest, rules: DemoQuotaRule[] | undefined): ExecutionContext => {
  const handler = () => undefined;
  if (rules) Reflect.defineMetadata(DEMO_QUOTA_RULES, rules, handler);
  return {
    getType: () => "http",
    getHandler: () => handler,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
};

const demoRequest = (overrides: Partial<FakeRequest> = {}): FakeRequest => ({
  user: { id: DEMO },
  session: {},
  params: {},
  body: {},
  headers: {},
  ...overrides,
});

const setup = () => {
  const ledger = new InMemoryDemoQuotaLedger((userId) => userId === DEMO);
  const activity = new RecordingActivityLog();
  const interceptor = new DemoQuotaInterceptor(new Reflector(), new DemoQuotasService(ledger, activity));
  const handler = (result: () => unknown): CallHandler & { calls: number } => {
    const next = {
      calls: 0,
      handle: () => {
        next.calls += 1;
        try {
          return of(result());
        } catch (error) {
          return throwError(() => error);
        }
      },
    };
    return next;
  };
  const run = async (context: ExecutionContext, next: CallHandler) =>
    firstValueFrom(await interceptor.intercept(context, next));
  return { ledger, activity, handler, run };
};

const CREATE_SPENDING: DemoQuotaRule[] = [{ action: QUOTA_ACTION.create, item: QUOTA_ITEM.spending }];
const IMAGE: DemoQuotaRule[] = [{ action: QUOTA_ACTION.image, item: QUOTA_ITEM.receipt }];

/** PFA-338 — the one place a demo account's quotas are enforced. */
describe("DemoQuotaInterceptor", () => {
  it("lets 4 creations through and refuses the 5th before the route runs", async () => {
    const { handler, run } = setup();
    const next = handler(() => "created");
    for (let i = 0; i < 4; i++)
      await expect(run(contextFor(demoRequest(), CREATE_SPENDING), next)).resolves.toBe("created");
    await expect(run(contextFor(demoRequest(), CREATE_SPENDING), next)).rejects.toBeInstanceOf(DemoQuotaReached);
    expect(next.calls).toBe(4);
  });

  it("gives the slot back when the route fails", async () => {
    const { ledger, handler, run } = setup();
    const failing = handler(() => {
      throw new Error("validation failed");
    });
    await expect(run(contextFor(demoRequest(), CREATE_SPENDING), failing)).rejects.toThrow("validation failed");
    expect(ledger.rows).toHaveLength(0);
  });

  it("refuses a second edit of the same item, never a delete", async () => {
    const { handler, run } = setup();
    const rules: DemoQuotaRule[] = [{ action: QUOTA_ACTION.edit, item: QUOTA_ITEM.spending, itemParam: "id" }];
    const next = handler(() => "ok");
    await run(contextFor(demoRequest({ params: { id: "s-1" } }), rules), next);
    await expect(run(contextFor(demoRequest({ params: { id: "s-1" } }), rules), next)).rejects.toBeInstanceOf(
      DemoQuotaReached,
    );
    await expect(run(contextFor(demoRequest({ params: { id: "s-1" } }), undefined), next)).resolves.toBe("ok");
  });

  it("refuses a 4th image before the upload reaches the disk", async () => {
    const { handler, run } = setup();
    const upload = handler(() => "stored");
    for (let i = 0; i < 3; i++) await run(contextFor(demoRequest(), IMAGE), upload);
    await expect(run(contextFor(demoRequest(), IMAGE), upload)).rejects.toBeInstanceOf(DemoQuotaReached);
    expect(upload.calls).toBe(3);
  });

  it("refuses a demo image over the size limit, and keeps the slot", async () => {
    const { ledger, handler, run } = setup();
    const upload = handler(() => "stored");
    const big = demoRequest({ headers: { "content-length": String(DEMO_QUOTA_LIMITS.imageBytes * 2) } });
    await expect(run(contextFor(big, IMAGE), upload)).rejects.toBeInstanceOf(DemoImageTooLarge);
    expect(upload.calls).toBe(0);
    expect(ledger.rows).toHaveLength(0);
  });

  it("never counts a normal account, nor one whose session says it is not a demo", async () => {
    const { ledger, handler, run } = setup();
    const next = handler(() => "ok");
    for (let i = 0; i < 6; i++) {
      await run(contextFor(demoRequest({ user: { id: "normal-user" } }), CREATE_SPENDING), next);
      await run(contextFor(demoRequest({ session: { isDemo: false } }), CREATE_SPENDING), next);
    }
    expect(next.calls).toBe(12);
    expect(ledger.rows).toHaveLength(0);
  });

  it("passes a route without quota straight through", async () => {
    const { ledger, handler, run } = setup();
    await expect(
      run(
        contextFor(demoRequest(), undefined),
        handler(() => "read"),
      ),
    ).resolves.toBe("read");
    expect(ledger.rows).toHaveLength(0);
  });

  it("logs each refusal on the demo account, the route's own included (PFA-339)", async () => {
    const { ledger, activity, handler, run } = setup();
    const next = handler(() => "created");
    for (let i = 0; i < 4; i++) await run(contextFor(demoRequest(), CREATE_SPENDING), next);
    await expect(run(contextFor(demoRequest(), CREATE_SPENDING), next)).rejects.toBeInstanceOf(DemoQuotaReached);

    // A new category refused inside a route that claimed something else.
    const category = { action: QUOTA_ACTION.create, item: QUOTA_ITEM.category, itemId: null, max: 4 };
    const typed = handler(() => {
      throw new DemoQuotaReached(category, 4);
    });
    const rules: DemoQuotaRule[] = [{ action: QUOTA_ACTION.create, item: QUOTA_ITEM.recurring }];
    await expect(run(contextFor(demoRequest(), rules), typed)).rejects.toBeInstanceOf(DemoQuotaReached);

    expect(activity.entries).toEqual([
      expect.objectContaining({
        ownerId: DEMO,
        action: ACTIVITY_ACTION.quotaRefused,
        subject: ACTIVITY_SUBJECT.spending,
        after: { quota: QUOTA_ACTION.create, item: QUOTA_ITEM.spending, used: 4, max: 4 },
      }),
      expect.objectContaining({ action: ACTIVITY_ACTION.quotaRefused, subject: ACTIVITY_SUBJECT.category }),
    ]);
    expect(ledger.rows).toHaveLength(4);
  });
});

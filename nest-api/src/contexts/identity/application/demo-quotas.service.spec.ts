import { DemoQuotasService } from "@contexts/identity/application/demo-quotas.service";
import { QUOTA_ACTION, QUOTA_ITEM } from "@contexts/identity/domain/demo-quota";
import { DemoQuotaReached } from "@contexts/identity/domain/identity-errors";
import type { QuotaUsage } from "@contexts/identity/domain/interfaces/demoQuotaTypes";
import { InMemoryDemoQuotaLedger } from "@contexts/identity/infrastructure/testing/in-memory-demo-quota-ledger";
import { RecordingActivityLog } from "@shared-kernel/testing/recording-activity-log";

const DEMO = "demo-user";
const NORMAL = "normal-user";

const setup = () => {
  const ledger = new InMemoryDemoQuotaLedger((userId) => userId === DEMO);
  return { ledger, quotas: new DemoQuotasService(ledger, new RecordingActivityLog()) };
};

const create = (item: QuotaUsage["item"]): QuotaUsage => ({ action: QUOTA_ACTION.create, item, itemId: null });
const edit = (item: QuotaUsage["item"], itemId: string): QuotaUsage => ({ action: QUOTA_ACTION.edit, item, itemId });
const setting = (item: QuotaUsage["item"]): QuotaUsage => ({ action: QUOTA_ACTION.setting, item, itemId: null });
const image: QuotaUsage = { action: QUOTA_ACTION.image, item: QUOTA_ITEM.receipt, itemId: null };

const claimTimes = async (quotas: DemoQuotasService, usage: QuotaUsage, times: number) => {
  for (let i = 0; i < times; i++) await quotas.claim(DEMO, [usage]);
};

/** PFA-338 — what a demo account may do, counted per kind of item. */
describe("DemoQuotasService", () => {
  it.each([
    QUOTA_ITEM.spending,
    QUOTA_ITEM.group,
    QUOTA_ITEM.recurring,
    QUOTA_ITEM.exceptional,
    QUOTA_ITEM.category,
  ])("accepts a 4th %s creation and refuses the 5th, naming the quota", async (item) => {
    const { quotas } = setup();
    await claimTimes(quotas, create(item), 4);
    const refused = quotas.claim(DEMO, [create(item)]);
    await expect(refused).rejects.toBeInstanceOf(DemoQuotaReached);
    await expect(refused).rejects.toMatchObject({
      details: { code: "DEMO_QUOTA_REACHED", action: QUOTA_ACTION.create, item, used: 4, max: 4 },
    });
  });

  it("counts each kind of item on its own", async () => {
    const { quotas } = setup();
    await claimTimes(quotas, create(QUOTA_ITEM.spending), 4);
    await expect(quotas.claim(DEMO, [create(QUOTA_ITEM.recurring)])).resolves.toHaveLength(1);
  });

  it("lets an item be edited once, and every other item still once", async () => {
    const { quotas } = setup();
    await quotas.claim(DEMO, [edit(QUOTA_ITEM.spending, "s-1")]);
    await expect(quotas.claim(DEMO, [edit(QUOTA_ITEM.spending, "s-1")])).rejects.toBeInstanceOf(DemoQuotaReached);
    await expect(quotas.claim(DEMO, [edit(QUOTA_ITEM.spending, "s-2")])).resolves.toHaveLength(1);
    await expect(quotas.claim(DEMO, [edit(QUOTA_ITEM.category, "s-1")])).resolves.toHaveLength(1);
  });

  it.each([
    QUOTA_ITEM.weeklyCeiling,
    QUOTA_ITEM.budgetAmount,
  ])("accepts 4 changes of %s, refuses the 5th", async (item) => {
    const { quotas } = setup();
    await claimTimes(quotas, setting(item), 4);
    await expect(quotas.claim(DEMO, [setting(item)])).rejects.toBeInstanceOf(DemoQuotaReached);
  });

  it("accepts 3 images, refuses the 4th", async () => {
    const { quotas } = setup();
    await claimTimes(quotas, image, 3);
    await expect(quotas.claim(DEMO, [image])).rejects.toMatchObject({ details: { used: 3, max: 3 } });
  });

  it("claims all the usages of one request, or none", async () => {
    const { quotas, ledger } = setup();
    await claimTimes(quotas, setting(QUOTA_ITEM.weeklyCeiling), 4);
    await expect(
      quotas.claim(DEMO, [setting(QUOTA_ITEM.budgetAmount), setting(QUOTA_ITEM.weeklyCeiling)]),
    ).rejects.toBeInstanceOf(DemoQuotaReached);
    expect(ledger.rows.filter((row) => row.item === QUOTA_ITEM.budgetAmount)).toHaveLength(0);
  });

  it("gives a slot back when the action it was claimed for fails", async () => {
    const { quotas } = setup();
    await claimTimes(quotas, create(QUOTA_ITEM.spending), 3);
    const claimed = await quotas.claim(DEMO, [create(QUOTA_ITEM.spending)]);
    await quotas.release(claimed ?? []);
    await expect(quotas.claim(DEMO, [create(QUOTA_ITEM.spending)])).resolves.toHaveLength(1);
  });

  it("puts no quota on a normal or admin account, and records nothing for it", async () => {
    const { quotas, ledger } = setup();
    for (let i = 0; i < 10; i++) {
      await expect(quotas.claim(NORMAL, [create(QUOTA_ITEM.spending), image])).resolves.toBeNull();
    }
    expect(ledger.rows).toHaveLength(0);
  });
});

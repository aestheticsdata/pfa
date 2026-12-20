import { readdirSync } from "node:fs";
import { join } from "node:path";
import { env } from "@config/env";
import { PrismaService } from "@db/prisma.service";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createAuthenticatedSession } from "./auth-session.helper";
import { createE2eApp } from "./e2e-app";

type SupertestApp = Parameters<typeof request>[0];
type Agent = ReturnType<typeof request.agent>;

const FIXTURE_IMAGE = join(__dirname, "fixtures", "galaxy.jpg");
const QUOTA_REACHED = 429;

/**
 * Demo quotas end to end (PFA-338), on a real MySQL and Redis: the limits per kind of item, the
 * row lock under parallel requests, uploads refused before any file is stored, and the admin's
 * account left alone. Skipped when no DATABASE_URL is set.
 */
const withDatabase = process.env.DATABASE_URL ? describe : describe.skip;

withDatabase("Demo quotas (e2e)", () => {
  let app: INestApplication;
  let server: SupertestApp;
  let prisma: PrismaService;
  const created: string[] = [];
  const previousAdmin = process.env.ADMIN_EMAIL;

  beforeAll(async () => {
    process.env.ADMIN_EMAIL = "e2e-test@test.com";
    app = await createE2eApp();
    server = app.getHttpServer() as SupertestApp;
    prisma = app.get(PrismaService);
  }, 30000);

  afterAll(async () => {
    const demos = await prisma.demoAccounts.findMany({ where: { ID: { in: created } } });
    const users = demos.flatMap((demo) => (demo.userID ? [demo.userID] : []));
    const owned = { userID: { in: users } };
    await prisma.$transaction([
      prisma.spendings.deleteMany({ where: owned }),
      prisma.recurrings.deleteMany({ where: owned }),
      prisma.dashboards.deleteMany({ where: owned }),
      prisma.exceptionals.deleteMany({ where: owned }),
      prisma.categories.deleteMany({ where: owned }),
      prisma.demoQuotaUsage.deleteMany({ where: owned }),
      prisma.users.deleteMany({ where: { ID: { in: users }, isDemo: true } }),
      prisma.demoAccounts.deleteMany({ where: { ID: { in: created } } }),
    ]);
    await app.close();
    process.env.ADMIN_EMAIL = previousAdmin;
  });

  /** A fresh demo account, signed in by its link, with its CSRF token set. */
  const demoVisitor = async (): Promise<{ agent: Agent; userId: string }> => {
    const admin = await createAuthenticatedSession(server);
    const generated = await admin.agent.post("/api/admin/demo-accounts").send({}).expect(201);
    created.push(generated.body.account.id as string);
    const token = (generated.body.path as string).split("/").filter(Boolean).at(-1);
    const agent = request.agent(server);
    const signIn = await agent.post("/api/demo/sessions").send({ token }).expect(200);
    agent.set("x-csrf-token", signIn.body.csrfToken as string);
    return { agent, userId: signIn.body.user.id as string };
  };

  const spending = (label: string) => ({ date: new Date().toISOString(), label, amount: 12.5, currency: "EUR" });

  it("accepts 4 spendings, refuses the 5th with the quota code and writes nothing, even after a delete", async () => {
    const { agent, userId } = await demoVisitor();
    const before = await prisma.spendings.count({ where: { userID: userId } });
    const ids: string[] = [];
    for (let i = 0; i < 4; i++)
      ids.push(
        (
          await agent
            .post("/api/spendings")
            .send(spending(`q${i}`))
            .expect(201)
        ).body.ID,
      );

    const refused = await agent.post("/api/spendings").send(spending("q5")).expect(QUOTA_REACHED);
    expect(refused.body).toMatchObject({ code: "DEMO_QUOTA_REACHED", action: "create", item: "spending", max: 4 });
    expect(await prisma.spendings.count({ where: { userID: userId } })).toBe(before + 4);

    await agent.delete(`/api/spendings/${ids[0]}`).expect(200);
    await agent.post("/api/spendings").send(spending("q6")).expect(QUOTA_REACHED);
  }, 30000);

  it("never lets parallel requests at the limit exceed the quota", async () => {
    const { agent, userId } = await demoVisitor();
    const before = await prisma.spendings.count({ where: { userID: userId } });
    const answers = await Promise.all(
      Array.from({ length: 8 }, (_, i) => agent.post("/api/spendings").send(spending(`p${i}`))),
    );
    expect(answers.filter((res) => res.status === 201)).toHaveLength(4);
    expect(answers.filter((res) => res.status === QUOTA_REACHED)).toHaveLength(4);
    expect(await prisma.spendings.count({ where: { userID: userId } })).toBe(before + 4);
  }, 30000);

  it("lets a sample spending be edited once, then deleted", async () => {
    const { agent, userId } = await demoVisitor();
    const sample = await prisma.spendings.findFirstOrThrow({ where: { userID: userId } });
    const edit = { ...spending("edited"), date: sample.date.toISOString() };
    await agent.put(`/api/spendings/${sample.ID}`).send(edit).expect(200);
    await agent.put(`/api/spendings/${sample.ID}`).send(edit).expect(QUOTA_REACHED);
    await agent.delete(`/api/spendings/${sample.ID}`).expect(200);
  }, 30000);

  it("accepts 4 weekly ceiling changes and refuses the 5th", async () => {
    const { agent, userId } = await demoVisitor();
    const budget = await prisma.dashboards.findFirstOrThrow({ where: { userID: userId } });
    for (let i = 0; i < 4; i++)
      await agent
        .put(`/api/dashboard/${budget.ID}`)
        .send({ ceiling: 300 + i })
        .expect(200);
    await agent.put(`/api/dashboard/${budget.ID}`).send({ ceiling: 400 }).expect(QUOTA_REACHED);
    await agent.put(`/api/dashboard/${budget.ID}`).send({ amount: 4000 }).expect(200);
  }, 30000);

  it("accepts 3 images, refuses the 4th and stores no file for it", async () => {
    const { agent, userId } = await demoVisitor();
    const target = (await agent.post("/api/spendings").send(spending("img")).expect(201)).body.ID as string;
    const upload = () =>
      agent
        .post("/api/spendings/upload")
        .field("spendingID", target)
        .field("itemType", "spending")
        .field("date", new Date().toISOString())
        .field("label", "img")
        .attach("invoiceImageUpload", FIXTURE_IMAGE);
    for (let i = 0; i < 3; i++) await upload().expect(200);
    const filesBefore = readdirSync(join(env.invoicesPath, userId)).length;
    const refused = await upload().expect(QUOTA_REACHED);
    expect(refused.body).toMatchObject({ code: "DEMO_QUOTA_REACHED", item: "receipt", used: 3, max: 3 });
    expect(readdirSync(join(env.invoicesPath, userId)).length).toBe(filesBefore);
  }, 30000);

  it("shows the usage on the demo's own card and in the admin's list", async () => {
    const { agent, userId } = await demoVisitor();
    await agent.post("/api/spendings").send(spending("card")).expect(201);
    const me = await agent.get("/api/demo/me").expect(200);
    expect(me.body.quotas.creations[0]).toEqual({ item: "spending", used: 1, max: 4 });
    const admin = await createAuthenticatedSession(server);
    const list = (await admin.agent.get("/api/admin/demo-accounts").expect(200)).body as {
      quotas: { creations: { used: number }[] } | null;
    }[];
    expect(list.some((row) => row.quotas?.creations[0].used === 1)).toBe(true);
    expect(await prisma.demoQuotaUsage.count({ where: { userID: userId } })).toBe(1);
  }, 30000);

  it("puts no quota on the admin's account", async () => {
    const admin = await createAuthenticatedSession(server);
    const ids: string[] = [];
    for (let i = 0; i < 6; i++)
      ids.push(
        (
          await admin.agent
            .post("/api/spendings")
            .send(spending(`a${i}`))
            .expect(201)
        ).body.ID,
      );
    for (const id of ids) await admin.agent.delete(`/api/spendings/${id}`).expect(200);
    expect(await prisma.demoQuotaUsage.count({ where: { userID: admin.userId } })).toBe(0);
  }, 30000);
});

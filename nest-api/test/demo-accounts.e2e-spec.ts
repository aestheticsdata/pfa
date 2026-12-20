import { PrismaService } from "@db/prisma.service";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createAuthenticatedSession } from "./auth-session.helper";
import { createE2eApp } from "./e2e-app";

type SupertestApp = Parameters<typeof request>[0];

interface Generated {
  account: { id: string; number: number; status: string; label: string | null };
  path: string;
  login: string;
  password: string;
}

/**
 * Recruiter demo accounts end to end (PFA-337), on a real MySQL and Redis: generation with its
 * sample data, the link and the password into the account, the admin gate. Skipped when no
 * DATABASE_URL is set. The e2e user (e2e-test@test.com) is made admin for the run through
 * ADMIN_EMAIL; the next boot of the dev API gives the role back to whoever its .env names.
 */
const withDatabase = process.env.DATABASE_URL ? describe : describe.skip;

withDatabase("Demo accounts (e2e)", () => {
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
      prisma.users.deleteMany({ where: { ID: { in: users }, isDemo: true } }),
      prisma.demoAccounts.deleteMany({ where: { ID: { in: created } } }),
    ]);
    await app.close();
    process.env.ADMIN_EMAIL = previousAdmin;
  });

  const generate = async (body: object = {}): Promise<Generated> => {
    const admin = await createAuthenticatedSession(server);
    const res = await admin.agent.post("/api/admin/demo-accounts").send(body).expect(201);
    const generated = res.body as Generated;
    created.push(generated.account.id);
    return generated;
  };

  const tokenOf = (path: string) => path.split("/").filter(Boolean).at(-1) ?? "";

  it("creates an account with its own sample data from an empty form", async () => {
    const { login, password, path } = await generate();
    expect(path).toMatch(/\/demo\/[\w-]{43}$/);
    expect(password.length).toBeGreaterThanOrEqual(20);

    const user = await prisma.users.findUniqueOrThrow({ where: { email: login } });
    expect(user.isDemo).toBe(true);
    expect(user.password).not.toContain(password);
    const budgets = await prisma.dashboards.findMany({ where: { userID: user.ID } });
    expect(budgets.length).toBe(new Date().getMonth() + 1);
    expect(budgets.every((budget) => Number(budget.initialAmount) === 5000)).toBe(true);
    const first = await prisma.spendings.findFirst({ where: { userID: user.ID }, orderBy: { date: "asc" } });
    expect(first?.date.toISOString().slice(0, 10)).toBe(`${new Date().getFullYear()}-01-01`);
  }, 30000);

  it("tops the sample data up at the next sign-in, exactly the missing days, once", async () => {
    const { path, login, account } = await generate();
    const user = await prisma.users.findUniqueOrThrow({ where: { email: login } });
    const { seededThrough } = await prisma.demoAccounts.findUniqueOrThrow({ where: { ID: account.id } });
    const sixDaysBefore = new Date(seededThrough.getTime() - 6 * 24 * 60 * 60 * 1000);
    // As if the account had been made six days ago: drop those days and move the mark back.
    await prisma.spendings.deleteMany({ where: { userID: user.ID, date: { gt: sixDaysBefore } } });
    await prisma.demoAccounts.update({ where: { ID: account.id }, data: { seededThrough: sixDaysBefore } });
    const counts = async () => ({
      spendings: await prisma.spendings.count({ where: { userID: user.ID } }),
      dashboards: await prisma.dashboards.count({ where: { userID: user.ID } }),
      recurrings: await prisma.recurrings.count({ where: { userID: user.ID } }),
    });
    const before = await counts();

    await request(server)
      .post("/api/demo/sessions")
      .send({ token: tokenOf(path) })
      .expect(200);
    const after = await counts();
    expect(after.spendings).toBeGreaterThan(before.spendings);
    expect(after.dashboards).toBe(before.dashboards);
    expect(after.recurrings).toBe(before.recurrings);
    const days = await prisma.spendings.findMany({
      where: { userID: user.ID, date: { gt: sixDaysBefore } },
      select: { date: true },
    });
    expect(new Set(days.map((row) => row.date.toISOString().slice(0, 10))).size).toBe(6);
    expect((await prisma.demoAccounts.findUniqueOrThrow({ where: { ID: account.id } })).seededThrough).toEqual(
      seededThrough,
    );

    await request(server)
      .post("/api/demo/sessions")
      .send({ token: tokenOf(path) })
      .expect(200);
    expect(await counts()).toEqual(after);
  }, 30000);

  it("refuses a bad LinkedIn URL or email", async () => {
    const admin = await createAuthenticatedSession(server);
    await admin.agent.post("/api/admin/demo-accounts").send({ linkedinUrl: "nope" }).expect(400);
    await admin.agent.post("/api/admin/demo-accounts").send({ contactEmail: "nope" }).expect(400);
    await admin.agent.post("/api/admin/demo-accounts").send({ lifetimeHours: 0 }).expect(400);
  });

  it("signs into that account by link, twice, and by password; first use recorded once", async () => {
    const { path, login, password, account } = await generate({ label: "Acme" });
    const visitor = request.agent(server);
    const first = await visitor
      .post("/api/demo/sessions")
      .send({ token: tokenOf(path) })
      .expect(200);
    expect(first.body.user).toMatchObject({ email: login, isDemo: true });
    await visitor
      .post("/api/demo/sessions")
      .send({ token: tokenOf(path) })
      .expect(200);

    const me = await visitor.get("/api/demo/me").expect(200);
    expect(JSON.stringify(me.body)).not.toContain("Acme");
    const firstUsedAt = (await prisma.demoAccounts.findUniqueOrThrow({ where: { ID: account.id } })).firstUsedAt;
    expect(firstUsedAt).not.toBeNull();

    await request(server).post("/api/users").send({ email: login, password }).expect(200);
    expect((await prisma.demoAccounts.findUniqueOrThrow({ where: { ID: account.id } })).firstUsedAt).toEqual(
      firstUsedAt,
    );

    await visitor.get("/api/admin/demo-accounts").expect(403);
  }, 30000);

  it("refuses an unknown token", async () => {
    await request(server)
      .post("/api/demo/sessions")
      .send({ token: "x".repeat(43) })
      .expect(401);
  });

  it("answers 401 without a session and 403 to a non-admin", async () => {
    await request(server).get("/api/admin/demo-accounts").expect(401);
  });

  it("lists demo accounts only and edits one", async () => {
    const { account } = await generate();
    const admin = await createAuthenticatedSession(server);
    const list = (await admin.agent.get("/api/admin/demo-accounts").expect(200)).body as { id: string }[];
    expect(list.some((row) => row.id === account.id)).toBe(true);
    expect(JSON.stringify(list)).not.toContain("e2e-test@test.com");

    const updated = await admin.agent
      .patch(`/api/admin/demo-accounts/${account.id}`)
      .send({ recipientName: "Ada", lifetimeHours: 1 })
      .expect(200);
    expect(updated.body).toMatchObject({ recipientName: "Ada", lifetimeHours: 1 });
  }, 30000);
});

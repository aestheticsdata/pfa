import type { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import type { DemoActivityService } from "@contexts/identity/application/demo-activity.service";
import { AdminDemoAccountsController } from "@contexts/identity/interface/admin-demo-accounts.controller";
import { AdminGuard } from "@contexts/identity/interface/guards/admin.guard";
import { CsrfGuard } from "@contexts/identity/interface/guards/csrf.guard";
import { SessionAuthGuard } from "@contexts/identity/interface/guards/session-auth.guard";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import type { PinoLogger } from "nestjs-pino";

const guardsOf = (target: object): unknown[] => Reflect.getMetadata(GUARDS_METADATA, target) ?? [];

/** PFA-337 — the admin's demo accounts: admin only, and the password never reaches a log line. */
describe("AdminDemoAccountsController", () => {
  it("sits behind the session and the admin guard, and its writes behind CSRF", () => {
    expect(guardsOf(AdminDemoAccountsController)).toEqual([SessionAuthGuard, AdminGuard]);
    const prototype = AdminDemoAccountsController.prototype;
    expect(guardsOf(prototype.generate)).toEqual([CsrfGuard]);
    expect(guardsOf(prototype.update)).toEqual([CsrfGuard]);
    expect(guardsOf(prototype.remove)).toEqual([CsrfGuard]);
    expect(guardsOf(prototype.requestMailbox)).toEqual([CsrfGuard]);
  });

  it("returns the link as the front's /demo page, and logs the creation without the password or token", async () => {
    const logger = { info: jest.fn() } as unknown as PinoLogger;
    const demos = {
      generate: jest.fn().mockResolvedValue({
        account: { id: "d1" },
        token: "tok3n-value",
        login: "demo-1-abcd@pfa-demo.test",
        password: "Secret-Passw-ord12-34567",
      }),
    } as unknown as DemoAccountsService;

    const result = await new AdminDemoAccountsController(demos, {} as DemoActivityService, logger).generate({});

    expect(result.path).toBe("/demo/tok3n-value");
    expect(result.password).toBe("Secret-Passw-ord12-34567");
    const logged = JSON.stringify((logger.info as jest.Mock).mock.calls);
    expect(logged).not.toContain("Secret-Passw-ord12-34567");
    expect(logged).not.toContain("tok3n-value");
  });

  it("returns a mailbox asked for again, and logs nothing of it (PFA-351)", async () => {
    const logger = { info: jest.fn() } as unknown as PinoLogger;
    const mailbox = { address: "a@mail.test", url: "https://mail.test/demo#t", password: "Secret-Passw" };
    const demos = { requestMailbox: jest.fn().mockResolvedValue(mailbox) } as unknown as DemoAccountsService;
    const controller = new AdminDemoAccountsController(demos, {} as DemoActivityService, logger);
    expect(await controller.requestMailbox("d1")).toEqual(mailbox);
    expect(JSON.stringify((logger.info as jest.Mock).mock.calls)).not.toMatch(/mail\.test|Secret/);
  });
});

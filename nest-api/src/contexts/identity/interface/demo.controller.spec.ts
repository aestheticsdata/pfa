import type { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import type { SignInFlowService } from "@contexts/identity/application/sign-in-flow.service";
import { InvalidDemoLink } from "@contexts/identity/domain/identity-errors";
import { DemoLinkThrottle } from "@contexts/identity/domain/ports/demo-link-throttle";
import { DemoController } from "@contexts/identity/interface/demo.controller";
import { HttpStatus } from "@nestjs/common";
import type { Request } from "express";
import type { PinoLogger } from "nestjs-pino";

class CountingThrottle extends DemoLinkThrottle {
  failures = 0;
  constructor(private readonly locked: number | null) {
    super();
  }
  async retryAfter(): Promise<number | null> {
    return this.locked;
  }
  async recordFailure(): Promise<void> {
    this.failures++;
  }
}

const logger = { info: jest.fn(), warn: jest.fn() } as unknown as PinoLogger;
const flow = { track: jest.fn() } as unknown as SignInFlowService;
const request = () =>
  ({ ip: "203.0.113.9", session: {}, sessionID: "sid", res: { setHeader: jest.fn() } }) as unknown as Request;

/** PFA-337 — the demo link's endpoint is rate-limited per address. */
describe("DemoController", () => {
  it("answers 429 while the address is locked, without trying the token", async () => {
    const demos = { signInWithLink: jest.fn() } as unknown as DemoAccountsService;
    const controller = new DemoController(demos, flow, new CountingThrottle(120), logger);
    const req = request();

    await expect(controller.signIn({ token: "anything" }, req)).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });
    expect(demos.signInWithLink).not.toHaveBeenCalled();
    expect(req.res?.setHeader).toHaveBeenCalledWith("Retry-After", "120");
  });

  it("counts a wrong token against the address", async () => {
    const demos = {
      signInWithLink: jest.fn().mockRejectedValue(new InvalidDemoLink()),
    } as unknown as DemoAccountsService;
    const throttle = new CountingThrottle(null);
    const controller = new DemoController(demos, flow, throttle, logger);

    await expect(controller.signIn({ token: "wrong" }, request())).rejects.toBeInstanceOf(InvalidDemoLink);
    expect(throttle.failures).toBe(1);
  });

  it("opens a session for the link's account", async () => {
    const user = { id: "demo-user", email: "demo-1-abcd@pfa-demo.test", isDemo: true };
    const demos = { signInWithLink: jest.fn().mockResolvedValue({ user }) } as unknown as DemoAccountsService;
    const controller = new DemoController(demos, flow, new CountingThrottle(null), logger);
    const req = request();

    const result = await controller.signIn({ token: "good" }, req);
    expect(result.user).toBe(user);
    expect((req.session as { userId?: string }).userId).toBe("demo-user");
    expect(result.csrfToken).toEqual(expect.any(String));
  });
});

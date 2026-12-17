import type { ExecutionContext } from "@nestjs/common";
import { NotFoundException } from "@nestjs/common";
import { LoopbackOnlyGuard } from "./loopback-only.guard";

const context = (remoteAddress: string, headers: Record<string, string> = {}) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ socket: { remoteAddress }, headers }) }),
  }) as unknown as ExecutionContext;

/** PFA-316: `/api/metrics` answers the collector on the box, and 404 to anything nginx forwarded. */
describe("LoopbackOnlyGuard", () => {
  const guard = new LoopbackOnlyGuard();

  it("lets the collector scrape 127.0.0.1:6100 directly", () => {
    expect(guard.canActivate(context("127.0.0.1"))).toBe(true);
  });

  it("answers 404 to a request nginx forwarded, though its socket is loopback", () => {
    expect(() => guard.canActivate(context("127.0.0.1", { "x-real-ip": "203.0.113.9" }))).toThrow(NotFoundException);
  });

  it("answers 404 to another machine", () => {
    expect(() => guard.canActivate(context("203.0.113.9"))).toThrow(NotFoundException);
  });
});

import { isDirectLoopbackCaller, isLoopbackAddress } from "@infrastructure/http/loopback-caller";
import type { Request } from "express";

const caller = (remoteAddress: string | undefined, headers: Record<string, string> = {}) =>
  ({ socket: { remoteAddress }, headers }) as unknown as Pick<Request, "headers" | "socket">;

/** PFA-316: what counts as a process on ks-b talking to the API directly, not through nginx. */
describe("loopback caller", () => {
  it("knows every form Node reports loopback in", () => {
    for (const address of ["127.0.0.1", "127.0.1.1", "::1", "::ffff:127.0.0.1"]) {
      expect(isLoopbackAddress(address)).toBe(true);
    }
  });

  it("refuses other addresses, and no address", () => {
    for (const address of ["203.0.113.9", "::ffff:10.0.0.1", "128.0.0.1", "::2", "", undefined]) {
      expect(isLoopbackAddress(address)).toBe(false);
    }
  });

  it("lets a direct loopback caller in", () => {
    expect(isDirectLoopbackCaller(caller("127.0.0.1"))).toBe(true);
    expect(isDirectLoopbackCaller(caller("::ffff:127.0.0.1"))).toBe(true);
  });

  it("refuses anything that came through a proxy, even over loopback", () => {
    for (const header of ["x-forwarded-for", "x-real-ip", "forwarded"]) {
      expect(isDirectLoopbackCaller(caller("127.0.0.1", { [header]: "203.0.113.9" }))).toBe(false);
    }
  });

  it("refuses another machine", () => {
    expect(isDirectLoopbackCaller(caller("203.0.113.9"))).toBe(false);
  });
});

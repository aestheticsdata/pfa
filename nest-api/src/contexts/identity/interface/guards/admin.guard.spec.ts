import { Account } from "@contexts/identity/domain/account";
import type { Role } from "@contexts/identity/domain/interfaces/identityTypes";
import { ROLE } from "@contexts/identity/domain/role";
import { InMemoryAccountRepository } from "@contexts/identity/infrastructure/testing/in-memory-accounts";
import { AdminGuard } from "@contexts/identity/interface/guards/admin.guard";
import { type ExecutionContext, ForbiddenException, UnauthorizedException } from "@nestjs/common";

const account = (id: string, role: Role, isDemo = false) =>
  Account.restore({
    id,
    name: id,
    email: `${id}@example.com`,
    passwordHash: "hash",
    baseCurrency: "EUR",
    language: "fr",
    registerDate: new Date("2026-01-01"),
    isSynthetic: false,
    isDemo,
    disabledAt: null,
    role,
  });

const contextFor = (userId: string | undefined) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ session: { userId } }) }) }) as unknown as ExecutionContext;

/** PFA-336: every /admin/* route lets the admin through and answers 403 to anyone else. */
describe("AdminGuard", () => {
  const guard = new AdminGuard(
    new InMemoryAccountRepository([
      account("owner", ROLE.admin),
      account("visitor", ROLE.user),
      account("recruiter", ROLE.user, true),
    ]),
  );

  it("lets the admin in", async () => {
    await expect(guard.canActivate(contextFor("owner"))).resolves.toBe(true);
  });

  it("answers 403 to a signed-in user", async () => {
    await expect(guard.canActivate(contextFor("visitor"))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("answers 403 to a demo account (PFA-337)", async () => {
    await expect(guard.canActivate(contextFor("recruiter"))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("answers 403 when the session's account is gone", async () => {
    await expect(guard.canActivate(contextFor("deleted"))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("answers 401 without a session", async () => {
    await expect(guard.canActivate(contextFor(undefined))).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

import { AdminRoleSync } from "@contexts/identity/application/admin-role-sync.service";
import { Account } from "@contexts/identity/domain/account";
import type { Role } from "@contexts/identity/domain/interfaces/identityTypes";
import { AdminDesignation } from "@contexts/identity/domain/ports/admin-designation";
import { ROLE } from "@contexts/identity/domain/role";
import { InMemoryAccountRepository } from "@contexts/identity/infrastructure/testing/in-memory-accounts";

class FixedDesignation extends AdminDesignation {
  constructor(private readonly email: string | null) {
    super();
  }

  adminEmailLower(): string | null {
    return this.email;
  }
}

const account = (email: string, role: Role = ROLE.user) =>
  Account.restore({
    id: email,
    name: email,
    email,
    passwordHash: "hash",
    baseCurrency: "EUR",
    language: "fr",
    registerDate: new Date("2026-01-01"),
    isSynthetic: false,
    isDemo: false,
    disabledAt: null,
    role,
  });

const rolesOf = (repository: InMemoryAccountRepository) =>
  Object.fromEntries(repository.accounts.map((a) => [a.snapshot().email, a.snapshot().role]));

/** PFA-336: at every boot, ADMIN_EMAIL's account is `admin` and every other account `user`. */
describe("AdminRoleSync", () => {
  it("promotes the designated account, whatever the case of its email", async () => {
    const repository = new InMemoryAccountRepository([account("Owner@Example.com"), account("other@example.com")]);
    const counts = await new AdminRoleSync(repository, new FixedDesignation("owner@example.com")).sync();

    expect(counts).toEqual({ promoted: 1, demoted: 0 });
    expect(rolesOf(repository)).toEqual({ "Owner@Example.com": ROLE.admin, "other@example.com": ROLE.user });
  });

  it("demotes a former admin when ADMIN_EMAIL moves to another account", async () => {
    const repository = new InMemoryAccountRepository([
      account("old@example.com", ROLE.admin),
      account("new@example.com"),
    ]);
    const counts = await new AdminRoleSync(repository, new FixedDesignation("new@example.com")).sync();

    expect(counts).toEqual({ promoted: 1, demoted: 1 });
    expect(rolesOf(repository)).toEqual({ "old@example.com": ROLE.user, "new@example.com": ROLE.admin });
  });

  it("leaves no admin when ADMIN_EMAIL is unset", async () => {
    const repository = new InMemoryAccountRepository([account("old@example.com", ROLE.admin)]);
    const counts = await new AdminRoleSync(repository, new FixedDesignation(null)).sync();

    expect(counts).toEqual({ promoted: 0, demoted: 1 });
    expect(rolesOf(repository)).toEqual({ "old@example.com": ROLE.user });
  });

  it("changes nothing on a second boot", async () => {
    const repository = new InMemoryAccountRepository([account("owner@example.com", ROLE.admin)]);
    const counts = await new AdminRoleSync(repository, new FixedDesignation("owner@example.com")).sync();

    expect(counts).toEqual({ promoted: 0, demoted: 0 });
  });

  it("survives a database that is down at boot: logged, not thrown", async () => {
    const repository = new InMemoryAccountRepository();
    jest.spyOn(repository, "syncAdminRole").mockRejectedValue(new Error("ECONNREFUSED"));

    await expect(new AdminRoleSync(repository, new FixedDesignation("owner@example.com")).sync()).resolves.toBeNull();
  });
});

import { Account } from "@contexts/identity/domain/account";
import type { Role, SyntheticAccountRef } from "@contexts/identity/domain/interfaces/identityTypes";
import { AccountRepository } from "@contexts/identity/domain/ports/account.repository";
import { ROLE } from "@contexts/identity/domain/role";
import { SYNTHETIC_ACCOUNTS_WHERE } from "@contexts/identity/domain/synthetic-email";
import { PrismaService } from "@db/prisma.service";
import type { Users } from "@generated/prisma/client";
import { Injectable } from "@nestjs/common";

/** Anything but `admin` in the column reads as a plain user: the gate fails closed. */
const toRole = (value: string): Role => (value === ROLE.admin ? ROLE.admin : ROLE.user);

const toAccount = (row: Users) =>
  Account.restore({
    id: row.ID,
    name: row.name,
    email: row.email,
    passwordHash: row.password,
    baseCurrency: row.baseCurrency,
    language: row.language,
    registerDate: row.registerDate ?? new Date(0),
    isSynthetic: row.isSynthetic,
    disabledAt: row.disabledAt,
    role: toRole(row.role),
    isDemo: row.isDemo,
  });

@Injectable()
export class PrismaAccountRepository extends AccountRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async byEmail(email: string): Promise<Account | null> {
    const row = await this.prisma.users.findUnique({ where: { email } });
    return row && toAccount(row);
  }

  async byId(id: string): Promise<Account | null> {
    const row = await this.prisma.users.findUnique({ where: { ID: id } });
    return row && toAccount(row);
  }

  async add(account: Account): Promise<void> {
    const state = account.snapshot();
    await this.prisma.users.create({
      data: {
        ID: state.id,
        name: state.name,
        email: state.email,
        password: state.passwordHash,
        baseCurrency: state.baseCurrency,
        language: state.language,
        registerDate: state.registerDate,
        isSynthetic: state.isSynthetic,
        isDemo: state.isDemo,
      },
    });
  }

  async setLanguage(id: string, language: string | undefined): Promise<Account> {
    return toAccount(
      await this.prisma.users.update({ where: { ID: id }, data: language === undefined ? {} : { language } }),
    );
  }

  synthetic(email: string): Promise<SyntheticAccountRef | null> {
    return this.prisma.users.findFirst({
      where: { ...SYNTHETIC_ACCOUNTS_WHERE, email },
      select: { ID: true, email: true },
    });
  }

  async disable(id: string, at: Date): Promise<void> {
    await this.prisma.users.update({ where: { ID: id }, data: { disabledAt: at } });
  }

  /**
   * `LOWER(email)` rather than a Prisma filter: MySQL has no case-insensitive mode in Prisma, and
   * the production table's collation may be binary, where `=` alone would be case-sensitive.
   */
  async syncAdminRole(adminEmailLower: string | null) {
    if (adminEmailLower === null) {
      const demoted = await this.prisma.users.updateMany({ where: { role: ROLE.admin }, data: { role: ROLE.user } });
      return { promoted: 0, demoted: demoted.count };
    }
    const promoted = await this.prisma.$executeRaw`
      UPDATE Users SET role = ${ROLE.admin} WHERE LOWER(email) = ${adminEmailLower} AND role <> ${ROLE.admin}`;
    const demoted = await this.prisma.$executeRaw`
      UPDATE Users SET role = ${ROLE.user} WHERE role = ${ROLE.admin} AND LOWER(email) <> ${adminEmailLower}`;
    return { promoted, demoted };
  }
}

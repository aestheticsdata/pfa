import { AccountRepository } from "@contexts/identity/domain/ports/account.repository";
import { ROLE } from "@contexts/identity/domain/role";
import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";

/**
 * The gate of every `/admin/*` route (PFA-336), after `SessionAuthGuard`: the session's account,
 * read fresh from the database, must hold the `admin` role, or the answer is 403. Read per request
 * rather than kept in the session, so a role taken away at the next boot is gone at once.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly accounts: AccountRepository) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const userId = (request.session as { userId?: string } | undefined)?.userId;
    if (!userId) throw new UnauthorizedException("Session required");

    const account = await this.accounts.byId(userId);
    if (account?.snapshot().role !== ROLE.admin) throw new ForbiddenException();
    return true;
  }
}

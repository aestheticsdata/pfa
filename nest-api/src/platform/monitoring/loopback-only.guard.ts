import { isDirectLoopbackCaller } from "@infrastructure/http/loopback-caller";
import { CanActivate, ExecutionContext, Injectable, NotFoundException } from "@nestjs/common";
import type { Request } from "express";

/**
 * Keeps `/api/metrics` for the Iknos collector, which scrapes 127.0.0.1:6100 directly (PFA-316).
 * nginx denies the path too (PFA-315), but the vhost once lost that rule and published the
 * numbers; enforced here, no vhost rule is load-bearing. A 404, like nginx's answer would be: the
 * route does not admit to existing.
 */
@Injectable()
export class LoopbackOnlyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (!isDirectLoopbackCaller(context.switchToHttp().getRequest<Request>())) {
      throw new NotFoundException();
    }
    return true;
  }
}

import { DEMO_QUOTA_LIMITS } from "@config/demo-quotas";
import { DemoQuotasService } from "@contexts/identity/application/demo-quotas.service";
import { QUOTA_ACTION } from "@contexts/identity/domain/demo-quota";
import { DemoImageTooLarge, DemoQuotaReached } from "@contexts/identity/domain/identity-errors";
import type { QuotaUsage } from "@contexts/identity/domain/interfaces/demoQuotaTypes";
import type { SessionUser } from "@contexts/identity/domain/interfaces/identityTypes";
import { DEMO_QUOTA_RULES } from "@contexts/identity/interface/decorators/demo-quota.decorator";
import { usagesOf } from "@contexts/identity/interface/demo-quota-rules";
import type { DemoQuotaRule } from "@contexts/identity/interface/interfaces/demoQuotaRuleTypes";
import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { catchError, from, mergeMap, Observable, throwError } from "rxjs";

/** Room for the multipart envelope around an image at the size limit. */
const MULTIPART_ALLOWANCE_BYTES = 64 * 1024;

type HttpQuotaRequest = Request & { user?: SessionUser };

const tooLarge = (request: Request): boolean =>
  Number(request.headers["content-length"] ?? 0) > DEMO_QUOTA_LIMITS.imageBytes + MULTIPART_ALLOWANCE_BYTES;

/**
 * The one place demo quotas are enforced (PFA-338). Global, so it runs before a route's own
 * interceptors: a refused upload is answered before multer writes the file. Claims the route's
 * `@DemoQuota` usages, then gives them back if the route fails, so a refused or failed request
 * costs nothing. A session opened for a normal account says so, and skips the database.
 */
@Injectable()
export class DemoQuotaInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly quotas: DemoQuotasService,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const rules = this.reflector.get<DemoQuotaRule[] | undefined>(DEMO_QUOTA_RULES, context.getHandler());
    if (!rules?.length || context.getType() !== "http") return next.handle();

    const request = context.switchToHttp().getRequest<HttpQuotaRequest>();
    const userId = request.user?.id;
    if (!userId || (request.session as { isDemo?: boolean } | undefined)?.isDemo === false) return next.handle();

    const claimed = await this.claim(userId, usagesOf(rules, request));
    if (claimed === null) return next.handle();

    if (rules.some((rule) => rule.action === QUOTA_ACTION.image) && tooLarge(request)) {
      await this.quotas.release(claimed);
      throw new DemoImageTooLarge(DEMO_QUOTA_LIMITS.imageBytes);
    }

    return next
      .handle()
      .pipe(
        catchError((error: unknown) =>
          from(this.failed(userId, claimed, error)).pipe(mergeMap(() => throwError(() => error))),
        ),
      );
  }

  private async claim(userId: string, usages: QuotaUsage[]): Promise<string[] | null> {
    try {
      return await this.quotas.claim(userId, usages);
    } catch (error) {
      if (error instanceof DemoQuotaReached) await this.quotas.refused(userId, error);
      throw error;
    }
  }

  /** Gives the claim back; a quota the route itself hit (a new category) is logged too (PFA-339). */
  private async failed(userId: string, claimed: string[], error: unknown): Promise<void> {
    await this.quotas.release(claimed);
    if (error instanceof DemoQuotaReached) await this.quotas.refused(userId, error);
  }
}

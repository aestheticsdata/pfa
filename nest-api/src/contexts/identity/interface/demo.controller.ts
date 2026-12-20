import { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import { SignInFlowService } from "@contexts/identity/application/sign-in-flow.service";
import { InvalidDemoLink } from "@contexts/identity/domain/identity-errors";
import type { DemoSelfStatus } from "@contexts/identity/domain/interfaces/demoAccountTypes";
import type { SessionUser, SignInResponse } from "@contexts/identity/domain/interfaces/identityTypes";
import { DemoLinkThrottle } from "@contexts/identity/domain/ports/demo-link-throttle";
import { rotateCsrfToken } from "@contexts/identity/interface/csrf-token";
import { DemoSignInDto } from "@contexts/identity/interface/dto/demo-sign-in.dto";
import { SessionAuthGuard } from "@contexts/identity/interface/guards/session-auth.guard";
import { openSession } from "@contexts/identity/interface/open-session";
import { Body, Controller, Get, HttpCode, HttpException, HttpStatus, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

/**
 * The visitor's side of a recruiter demo (PFA-337). The front's public `/demo/<token>` page posts
 * the token here — in the body, so it never lands in an access log — and gets a session for that
 * demo account. Wrong tokens are counted per address and answered 429 past the sign-in budget.
 */
@Controller("demo")
export class DemoController {
  constructor(
    private readonly demos: DemoAccountsService,
    private readonly signInFlow: SignInFlowService,
    private readonly throttle: DemoLinkThrottle,
    @InjectPinoLogger(DemoController.name) private readonly logger: PinoLogger,
  ) {}

  @Post("sessions")
  @HttpCode(HttpStatus.OK)
  async signIn(@Body() dto: DemoSignInDto, @Req() req: Request): Promise<SignInResponse & { csrfToken: string }> {
    const retryAfter = await this.throttle.retryAfter(req.ip);
    if (retryAfter !== null) {
      req.res?.setHeader("Retry-After", String(retryAfter));
      throw new HttpException("Too many attempts, try again later", HttpStatus.TOO_MANY_REQUESTS);
    }

    let result: SignInResponse;
    try {
      result = await this.demos.signInWithLink(dto.token);
    } catch (error) {
      if (error instanceof InvalidDemoLink) await this.throttle.recordFailure(req.ip);
      this.logger.warn(
        {
          "event.category": "authentication",
          "event.action": "demo-link-login",
          "event.outcome": "failure",
          "client.ip": req.ip,
        },
        "demo-link-login failed",
      );
      throw error;
    }

    openSession(req, result);
    await this.signInFlow.track(result.user.id, req.sessionID);
    this.logger.info(
      {
        "event.category": "authentication",
        "event.action": "demo-link-login",
        "event.outcome": "success",
        "user.id": result.user.id,
        "client.ip": req.ip,
      },
      "demo-link-login succeeded",
    );
    return { ...result, csrfToken: rotateCsrfToken(req) };
  }

  /** The banner's dates. 404 for an account that is not a demo account. */
  @Get("me")
  @UseGuards(SessionAuthGuard)
  me(@Req() req: Request): Promise<DemoSelfStatus> {
    return this.demos.self((req as Request & { user: SessionUser }).user.id);
  }
}

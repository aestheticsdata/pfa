import type { QuotaRequest } from "@contexts/identity/domain/interfaces/demoQuotaTypes";
import {
  ConflictError,
  ForbiddenError,
  InvalidInputError,
  LimitReachedError,
  NotFoundError,
  UnauthorizedError,
} from "@shared-kernel/domain-error";

// Messages kept word for word: they are what the client has always received.

export class UnknownAccount extends UnauthorizedError {
  constructor() {
    super("User does not exist");
  }
}

export class InvalidCredentials extends UnauthorizedError {
  constructor() {
    super("Invalid credentials");
  }
}

export class AccountDisabled extends ForbiddenError {
  constructor() {
    super("Account disabled");
  }
}

export class EmailTaken extends ConflictError {
  constructor() {
    super("Email already exists");
  }
}

/** The session names an account that is gone. */
export class SessionAccountGone extends UnauthorizedError {
  constructor() {
    super("User not found");
  }
}

/** Not a bot's email, or no such bot: the back-office never touches anything else. */
export class UnknownSyntheticAccount extends NotFoundError {
  constructor() {
    super("Unknown synthetic account");
  }
}

/** A demo link nobody generated, or one whose account is gone or over its lifetime (PFA-337). */
export class InvalidDemoLink extends UnauthorizedError {
  constructor() {
    super("Invalid demo link");
  }
}

/** A demo account past its lifetime: its password no longer signs in either. */
export class DemoAccountExpired extends ForbiddenError {
  constructor() {
    super("Demo account expired");
  }
}

export class UnknownDemoAccount extends NotFoundError {
  constructor() {
    super("Unknown demo account");
  }
}

export class InvalidDemoLifetime extends InvalidInputError {
  constructor() {
    super("Demo lifetime must be a whole number of hours, from 1 hour to 6 months");
  }
}

/** Already as many live demo accounts as allowed: one must end before another is generated. */
export class DemoLimitReached extends ConflictError {
  constructor(max: number) {
    super("Demo account limit reached", { code: "DEMO_LIMIT_REACHED", max });
  }
}

/** The mailbox could not be made (PFA-351): the mail app is silent, full, or not connected. Asking again may work. */
export class DemoMailboxUnavailable extends ConflictError {
  constructor() {
    super("Demo mailbox unavailable", { code: "DEMO_MAILBOX_UNAVAILABLE" });
  }
}

/**
 * A demo account used up one of its quotas (PFA-338). The body names it, so the front can say
 * which limit: `{ code, action, item, used, max }`.
 */
export class DemoQuotaReached extends LimitReachedError {
  /** Kept on the error so the refusal can be logged on the demo account (PFA-339). */
  constructor(
    readonly request: QuotaRequest,
    readonly used: number,
  ) {
    super("Demo quota reached", {
      code: "DEMO_QUOTA_REACHED",
      action: request.action,
      item: request.item,
      used,
      max: request.max,
    });
  }
}

/** A demo account's receipt image over its size limit. */
export class DemoImageTooLarge extends InvalidInputError {
  constructor(maxBytes: number) {
    super("Demo image too large", { code: "DEMO_IMAGE_TOO_LARGE", maxBytes });
  }
}

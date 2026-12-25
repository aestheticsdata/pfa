import { isMailboxEndStale, mailboxEnd } from "@contexts/identity/domain/demo-mailbox";
import { InvalidDemoLifetime } from "@contexts/identity/domain/identity-errors";
import type {
  DemoAccountPatch,
  DemoAccountState,
  DemoAccountView,
  DemoRecipient,
  DemoSelfView,
  DemoStatus,
  NewDemoAccount,
} from "@contexts/identity/domain/interfaces/demoAccountTypes";

const HOUR_MS = 60 * 60 * 1000;

/** A demo account's lifetime, in hours (PFA-337): 7 days unless the admin picks 1 hour to 6 months. */
export const DEMO_LIFETIME_HOURS = {
  default: 7 * 24,
  min: 1,
  max: 6 * 30 * 24,
} as const;

/** How many demo accounts may exist at once (not yet used or in use): a creation beyond is refused. */
export const MAX_LIVE_DEMO_ACCOUNTS = 10;

/**
 * Where a demo link points: the front's `/demo/<token>` page. A path, not a URL: the admin's
 * browser puts its own origin in front, so the link is always on the domain PFA is served from.
 */
export const demoLinkPath = (token: string): string => `/demo/${encodeURIComponent(token)}`;

/** Demo logins live on a reserved domain: `.test` (RFC 2606) can hold no real mailbox. */
export const DEMO_EMAIL_DOMAIN = "pfa-demo.test";

export const DEMO_STATUS = {
  pending: "pending",
  active: "active",
  expired: "expired",
  deleted: "deleted",
} as const;

/** How a visitor got into a demo account. */
export const DEMO_SIGN_IN = {
  link: "link",
  password: "password",
} as const;

const EMPTY_RECIPIENT: DemoRecipient = {
  label: null,
  recipientName: null,
  linkedinUrl: null,
  contactEmail: null,
  notes: null,
};

/** A blank or whitespace-only field is "not filled in". */
const clean = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const cleanRecipient = (patch: Partial<DemoRecipient>): Partial<DemoRecipient> =>
  Object.fromEntries(
    (Object.keys(EMPTY_RECIPIENT) as (keyof DemoRecipient)[])
      .filter((key) => patch[key] !== undefined)
      .map((key) => [key, clean(patch[key])]),
  );

export function assertDemoLifetime(hours: number): void {
  if (!Number.isInteger(hours) || hours < DEMO_LIFETIME_HOURS.min || hours > DEMO_LIFETIME_HOURS.max) {
    throw new InvalidDemoLifetime();
  }
}

/**
 * A recruiter demo account (PFA-337). An unused link never expires; the lifetime starts at the
 * first sign-in, by link or by password, and the link keeps working until the account is deleted
 * at the end of it (PFA-340) or by the admin.
 */
export class DemoAccount {
  private constructor(private state: DemoAccountState) {}

  static restore(state: DemoAccountState): DemoAccount {
    return new DemoAccount({ ...state });
  }

  /** A new row: recipient fields cleaned, lifetime checked (7 days when omitted). */
  static create(state: NewDemoAccount): DemoAccount {
    const lifetimeHours = state.lifetimeHours ?? DEMO_LIFETIME_HOURS.default;
    assertDemoLifetime(lifetimeHours);
    return new DemoAccount({ ...state, ...EMPTY_RECIPIENT, ...cleanRecipient(state), lifetimeHours });
  }

  get id(): string {
    return this.state.id;
  }

  get userId(): string | null {
    return this.state.userId;
  }

  /** Null while the link was never used: an unused link never expires on its own. */
  deletesAt(): Date | null {
    const { firstUsedAt, lifetimeHours } = this.state;
    return firstUsedAt ? new Date(firstUsedAt.getTime() + lifetimeHours * HOUR_MS) : null;
  }

  status(now: Date): DemoStatus {
    if (this.state.deletedAt || !this.state.userId) return DEMO_STATUS.deleted;
    const deletesAt = this.deletesAt();
    if (!deletesAt) return DEMO_STATUS.pending;
    return deletesAt.getTime() > now.getTime() ? DEMO_STATUS.active : DEMO_STATUS.expired;
  }

  /** Not deleted, and its lifetime not over: the link and the password still let a visitor in. */
  isUsable(now: Date): boolean {
    const status = this.status(now);
    return status === DEMO_STATUS.pending || status === DEMO_STATUS.active;
  }

  /** Its lifetime is over and it is not deleted yet: the cleanup job's to delete (PFA-340). */
  isExpired(now: Date): boolean {
    return this.status(now) === DEMO_STATUS.expired;
  }

  /** When its mailbox has to end (PFA-351). */
  mailboxEnd(now: Date): Date {
    return mailboxEnd(this.deletesAt(), now);
  }

  /** The mailbox host was told another end than the account's. */
  isMailboxEndStale(now: Date): boolean {
    const { mailbox } = this.state;
    return mailbox !== null && this.isUsable(now) && isMailboxEndStale(mailbox.endsAt, this.mailboxEnd(now), now);
  }

  /** The mailbox that outlived this deleted account; null for a live one. */
  mailboxToRemove(): string | null {
    return this.state.deletedAt ? (this.state.mailbox?.id ?? null) : null;
  }

  /** The account and its data are gone (PFA-340): the row stays, without its account, for the list. */
  markDeleted(at: Date): void {
    this.state = { ...this.state, userId: null, deletedAt: this.state.deletedAt ?? at };
  }

  /** The first sign-in starts the lifetime; later ones change nothing. True when this one was the first. */
  recordSignIn(now: Date): boolean {
    if (this.state.firstUsedAt) return false;
    this.state = { ...this.state, firstUsedAt: now };
    return true;
  }

  /** Recipient fields and lifetime, as the admin edits them; a new lifetime moves the deletion date. */
  update(patch: DemoAccountPatch): void {
    if (patch.lifetimeHours !== undefined) assertDemoLifetime(patch.lifetimeHours);
    this.state = {
      ...this.state,
      ...cleanRecipient(patch),
      lifetimeHours: patch.lifetimeHours ?? this.state.lifetimeHours,
    };
  }

  view(now: Date): DemoAccountView {
    const {
      tokenHash: _hash,
      tokenCipher: _cipher,
      passwordCipher: _password,
      userId: _user,
      mailbox: _mailbox,
      ...rest
    } = this.state;
    const status = this.status(now);
    return { ...rest, status, deletesAt: status === DEMO_STATUS.deleted ? null : this.deletesAt() };
  }

  /** The demo account's own view of itself (the banner): no recipient info. */
  selfView(): DemoSelfView {
    const { lifetimeHours, firstUsedAt } = this.state;
    return { lifetimeHours, firstUsedAt, deletesAt: this.deletesAt() };
  }

  snapshot(): Readonly<DemoAccountState> {
    return { ...this.state };
  }
}

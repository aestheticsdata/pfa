import type { ROLE } from "@contexts/identity/domain/role";

export type Role = (typeof ROLE)[keyof typeof ROLE];

/** An account as the identity context keeps it (PFA-279). The password is only ever a hash. */
export interface AccountState {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  baseCurrency: string;
  language: string | null;
  registerDate: Date;
  /** A bot of the synthetic-users runner: set at sign-up from the reserved domain, never later. */
  isSynthetic: boolean;
  disabledAt: Date | null;
  /** Synced from ADMIN_EMAIL at every boot (PFA-336), never set by a route. */
  role: Role;
  /** A recruiter demo account (PFA-337): set at its creation by the admin, never later. */
  isDemo: boolean;
}

/** What a sign-up asks for, before the password is hashed. */
export interface Registration {
  name: string;
  email: string;
  password: string;
  baseCurrency?: string;
  language?: string;
  registerDate?: string | Date;
}

/** The user as the session's owner sees it: never the hash. */
export interface Profile {
  id: string;
  name: string;
  email: string;
  baseCurrency: string;
  language: string | null;
  role: Role;
  /** The front shows the demo banner and hides the account settings (PFA-337). */
  isDemo: boolean;
}

/** The sign-in, sign-up and /me answers (the session itself travels as a cookie). */
export interface SignInResponse {
  user: Profile;
}

/** Who a guarded request belongs to: the only thing other contexts learn of a user. */
export interface SessionUser {
  id: string;
}

/** A bot account found through the synthetic filter. */
export interface SyntheticAccountRef {
  ID: string;
  email: string;
}

/** How many rows a purge removed, per table. */
export interface PurgeCounts {
  users: number;
  spendings: number;
  groups: number;
  recurrings: number;
  dashboards: number;
  exceptionals: number;
  categories: number;
}

/** What one boot-time role sync changed (PFA-336). */
export interface AdminRoleSyncCounts {
  promoted: number;
  demoted: number;
}

/** A new account's identity and its password, already hashed. */
export interface NewAccount {
  id: string;
  passwordHash: string;
  /** Only the admin's demo generation (PFA-337) sets it. */
  isDemo?: boolean;
}

/** Who is trying to sign in or up, and from where. */
export interface SignInAttempt {
  email: string;
  ip: string | undefined;
  /** The bot runner's address: its daily run must never trip the throttle. */
  exempt: boolean;
}

export interface Credentials extends SignInAttempt {
  password: string;
}

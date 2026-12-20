/** A demo account's status, as GET /admin/demo-accounts gives it (PFA-337). */
export const DEMO_STATUS = {
  pending: "pending",
  active: "active",
  expired: "expired",
  deleted: "deleted",
} as const;

/** The unit of a custom lifetime in the generate / edit form. */
export const LIFETIME_UNIT = {
  hours: "hours",
  days: "days",
} as const;

const DAY_HOURS = 24;

/** Mirrors the API's bounds: 7 days by default, from 1 hour to 6 months (180 days). */
export const DEMO_LIFETIME_HOURS = {
  default: 7 * DAY_HOURS,
  min: 1,
  max: 180 * DAY_HOURS,
} as const;

/** The lifetime's quick choices, in hours: 24 h, 7 days, 30 days, 6 months. */
export const LIFETIME_PRESETS = {
  day: DAY_HOURS,
  week: 7 * DAY_HOURS,
  month: 30 * DAY_HOURS,
  halfYear: 180 * DAY_HOURS,
} as const;

export const HOURS_PER_DAY = DAY_HOURS;

/**
 * What an account may do (PFA-336): `admin` is the one account ADMIN_EMAIL names, synced at every
 * boot; every other account is a `user`. No route grants or revokes it.
 */
export const ROLE = {
  admin: "admin",
  user: "user",
} as const;

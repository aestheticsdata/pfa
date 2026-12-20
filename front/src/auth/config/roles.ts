/**
 * An account's role, as GET /users/me returns it (PFA-336). The server is the real gate: `admin`
 * here only decides what the UI shows; every /admin API route checks the role again.
 */
export const ROLE = {
  admin: "admin",
  user: "user",
} as const;

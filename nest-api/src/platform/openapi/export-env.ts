/**
 * Imported first by `export-openapi.ts` (PFA-314): `AppModule` validates the environment when it is
 * imported, and describing the routes needs no database, no Redis and no secret. These placeholders
 * fill only what is unset and connect to nothing — the export builds a `preview` app.
 */
const PLACEHOLDERS = {
  PORT: "0",
  DATABASE_URL: "mysql://openapi-export@localhost:3306/unused",
  SESSION_SECRET: "openapi-export-placeholder",
} as const;

for (const [name, value] of Object.entries(PLACEHOLDERS)) {
  process.env[name] ??= value;
}

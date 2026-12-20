#!/usr/bin/env node
/**
 * A throwaway database for the real-database tests in CI (PFA-341).
 *
 *   node scripts/ci-test-database.mjs create   → creates pfa_ci_<run id>, applies the migrations,
 *                                                 prints its URL (the only thing on stdout)
 *   node scripts/ci-test-database.mjs drop     → drops it; safe to run when it was never created
 *
 * Environment:
 *   CI_MYSQL_URL  mysql://pfa_ci:<password>@127.0.0.1:3306 — the CI user of the MariaDB the step starts, whose privileges cover
 *                 `pfa\_ci\_%` databases only (see docs/transactions.md §15)
 *   CI_RUN_ID     the pipeline's run id; the database is pfa_ci_<run id>
 *
 * Why not `prisma migrate deploy`: Prisma orders migration folders by name, so `10_…` and `11_…`
 * sort before `2_…` and `11_money_decimal_10_2` would run before `6_receipt_lines` creates its
 * table. Production applied them in creation order, one at a time. Here they run in numeric order,
 * which is that same order; the CI step then checks with `prisma migrate diff` that the result is
 * exactly schema.prisma.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import mariadb from "mariadb";

const PREFIX = "pfa_ci_";
const MIGRATIONS = join(import.meta.dirname, "..", "prisma", "migrations");
/** MySQL caps a database name at 64 characters. */
const MAX_NAME = 64;

function fail(message) {
  process.stderr.write(`ci-test-database: ${message}\n`);
  process.exit(1);
}

function databaseName(runId) {
  const suffix = String(runId ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_");
  if (!suffix) fail("CI_RUN_ID is not set");
  return `${PREFIX}${suffix}`.slice(0, MAX_NAME);
}

function serverOf(url) {
  if (!url) fail("CI_MYSQL_URL is not set");
  const parsed = new URL(url);
  return {
    url: parsed,
    connection: {
      host: parsed.hostname,
      port: Number.parseInt(parsed.port || "3306", 10),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      allowPublicKeyRetrieval: true,
      multipleStatements: true,
    },
  };
}

/** The migration folders in the order they were written: by their number, not by name. */
function migrationsInOrder() {
  return readdirSync(MIGRATIONS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^\d+_/.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10));
}

async function create(server, name) {
  const connection = await mariadb.createConnection(server.connection);
  try {
    await connection.query(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await connection.query(`USE \`${name}\``);
    for (const migration of migrationsInOrder()) {
      await connection.query(readFileSync(join(MIGRATIONS, migration, "migration.sql"), "utf8"));
      process.stderr.write(`applied ${migration}\n`);
    }
  } finally {
    await connection.end();
  }
  const url = new URL(server.url);
  url.pathname = `/${name}`;
  process.stdout.write(`${url.toString()}\n`);
}

async function drop(server, name) {
  const connection = await mariadb.createConnection(server.connection);
  try {
    await connection.query(`DROP DATABASE IF EXISTS \`${name}\``);
    process.stderr.write(`dropped ${name}\n`);
  } finally {
    await connection.end();
  }
}

const command = process.argv[2];
const name = databaseName(process.env.CI_RUN_ID);
// Never anything but a CI database: the grant says so too, this says it first.
if (!name.startsWith(PREFIX)) fail(`refusing to touch ${name}`);
const server = serverOf(process.env.CI_MYSQL_URL);

if (command === "create") await create(server, name);
else if (command === "drop") await drop(server, name);
else fail("usage: ci-test-database.mjs create|drop");

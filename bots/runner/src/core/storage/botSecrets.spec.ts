import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BotSecrets } from "@core/storage/botSecrets";
import { afterEach, describe, expect, it } from "vitest";

const dirs: string[] = [];

async function secretsFile(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "bot-secrets-"));
  dirs.push(dir);
  return join(dir, "bot-secrets.json");
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("bot secrets", () => {
  it("has every password on disk by the time it is handed out, even created all at once", async () => {
    const path = await secretsFile();
    const secrets = await BotSecrets.load(path);
    const emails = Array.from({ length: 200 }, (_, i) => `legionary-${i}@synthetic.test`);
    const passwords = await Promise.all(emails.map((email) => secrets.passwordFor(email)));

    const saved = JSON.parse(await readFile(path, "utf8")) as Record<string, string>;
    expect(Object.keys(saved)).toHaveLength(200);
    for (const [i, email] of emails.entries()) expect(saved[email]).toBe(passwords[i]);
  });

  it("gives a bot the same password again, and keeps it across a reload", async () => {
    const path = await secretsFile();
    const secrets = await BotSecrets.load(path);
    const first = await secrets.passwordFor("ceres@synthetic.test");
    expect(await secrets.passwordFor("ceres@synthetic.test")).toBe(first);
    expect(await (await BotSecrets.load(path)).passwordFor("ceres@synthetic.test")).toBe(first);
  });
});

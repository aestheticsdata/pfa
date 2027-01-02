import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { text } from "node:stream/consumers";
import { KEEPSAKE_OUTCOME } from "@contexts/identity/domain/keepsake";
import { KeepsakeOverHttp } from "@contexts/identity/infrastructure/keepsake-over-http";
import type { ExternalCalls } from "@infrastructure/zeus/external-calls";
import { Logger } from "@nestjs/common";

const KEY = "keepsake_test-key";
const AT = new Date("2027-01-10T10:00:00Z");
const NEWS = {
  externalId: "7b0f7a52-7c0e-4c1e-9d53-0c5b7f3a2f10",
  happenedAt: AT,
  name: "Acme",
  signIn: "demo-1-abc@pfa-demo.test",
  createdAt: AT,
  endsAt: null,
  secrets: {
    password: undefined,
    linkPath: "/demo/tok3n",
    mailboxAddress: null,
    mailboxLink: null,
    mailboxPassword: null,
  },
};
const ACCOUNT = `/api/apps/v1/accounts/${NEWS.externalId}`;
const SETTINGS = ["KEEPSAKE_URL", "KEEPSAKE_KEY", "FRONTEND_URL"];

interface Seen {
  asked: string;
  authorization?: string;
  body: string;
}

/** PFA-358 — Keepsake's API, played by a server on this machine, written from its guide. */
describe("KeepsakeOverHttp", () => {
  const record = jest.fn();
  const keepsake = new KeepsakeOverHttp({ record } as unknown as ExternalCalls);
  const failures = () => record.mock.calls.map(([{ api, failure }]) => [api, failure]);
  const seen: Seen[] = [];
  const before = SETTINGS.map((name) => [name, process.env[name]] as const);
  let answer: { status: number; headers?: Record<string, string> };
  let server: Server;
  let warned: jest.SpyInstance;

  beforeAll(async () => {
    server = createServer(async (request, response) => {
      const { method, url, headers } = request;
      seen.push({ asked: `${method} ${url}`, authorization: headers.authorization, body: await text(request) });
      response.writeHead(answer.status, answer.headers).end(answer.status === 204 ? undefined : '{"code":"refused"}');
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));

  beforeEach(() => {
    seen.length = 0;
    record.mockReset();
    answer = { status: 204 };
    process.env.KEEPSAKE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    process.env.KEEPSAKE_KEY = KEY;
    process.env.FRONTEND_URL = "https://pfa.test";
    warned = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    warned.mockRestore();
    for (const [name, value] of before) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it("is connected with its settings only", () => {
    expect(keepsake.isConnected()).toBe(true);
    delete process.env.KEEPSAKE_URL;
    expect(keepsake.isConnected()).toBe(false);
  });

  it("puts the whole account, and leaves out the secret that is not known", async () => {
    expect(await keepsake.tell(NEWS)).toEqual({ outcome: KEEPSAKE_OUTCOME.taken, retryAfterMs: null });
    expect(seen[0]).toMatchObject({ asked: `PUT ${ACCOUNT}`, authorization: `Bearer ${KEY}` });
    expect(JSON.parse(seen[0].body)).toEqual({
      happenedAt: "2027-01-10T10:00:00.000Z",
      kind: "demo",
      name: "Acme",
      signIn: "demo-1-abc@pfa-demo.test",
      createdAt: "2027-01-10T10:00:00.000Z",
      endsAt: null,
      secrets: {
        link: "https://pfa.test/demo/tok3n",
        mailboxAddress: null,
        mailboxLink: null,
        mailboxPassword: null,
      },
    });
    expect(failures()).toEqual([["keepsake", null]]);
  });

  it("tells a deletion, and takes an unknown account for a yes", async () => {
    answer = { status: 404 };
    const deletion = { externalId: NEWS.externalId, happenedAt: AT };
    expect((await keepsake.tellDeleted(deletion)).outcome).toBe(KEEPSAKE_OUTCOME.taken);
    expect(seen[0]).toMatchObject({
      asked: `DELETE ${ACCOUNT}?happenedAt=2027-01-10T10%3A00%3A00.000Z`,
      body: "",
    });
    expect(failures()).toEqual([["keepsake", null]]);
  });

  it("gives a sign of life", async () => {
    expect((await keepsake.signOfLife()).outcome).toBe(KEEPSAKE_OUTCOME.taken);
    expect(seen[0]).toMatchObject({ asked: "POST /api/apps/v1/sign-of-life", body: "" });
  });

  it.each([
    [400, KEEPSAKE_OUTCOME.wrongNews],
    [413, KEEPSAKE_OUTCOME.wrongNews],
    [401, KEEPSAKE_OUTCOME.wrongKey],
    [404, KEEPSAKE_OUTCOME.later],
    [500, KEEPSAKE_OUTCOME.later],
  ])("reads a %i as %s, and logs nothing of the account", async (status, outcome) => {
    answer = { status };
    expect(await keepsake.tell(NEWS)).toEqual({ outcome, retryAfterMs: null });
    expect(failures()).toEqual([["keepsake", `HTTP ${status}`]]);
    const line = String(warned.mock.calls[0]);
    for (const secret of [KEY, NEWS.name, NEWS.signIn, NEWS.externalId, "tok3n"]) expect(line).not.toContain(secret);
  });

  it("reads how long to wait", async () => {
    answer = { status: 429, headers: { "retry-after": "90" } };
    expect(await keepsake.tell(NEWS)).toEqual({ outcome: KEEPSAKE_OUTCOME.tooMany, retryAfterMs: 90_000 });
  });

  it("never follows a redirection: it would carry the key", async () => {
    answer = { status: 307, headers: { location: "/elsewhere" } };
    expect((await keepsake.tell(NEWS)).outcome).toBe(KEEPSAKE_OUTCOME.later);
    expect(seen).toHaveLength(1);
  });

  it("does not throw when nobody answers", async () => {
    process.env.KEEPSAKE_URL = "http://127.0.0.1:1";
    expect((await keepsake.tell(NEWS)).outcome).toBe(KEEPSAKE_OUTCOME.later);
    expect(failures()).toEqual([["keepsake", expect.any(String)]]);
  });
});

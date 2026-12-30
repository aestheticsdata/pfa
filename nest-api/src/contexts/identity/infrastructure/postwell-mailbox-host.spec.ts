import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { MAILBOX_LANGUAGE } from "@contexts/identity/domain/demo-mailbox";
import { PostwellMailboxHost } from "@contexts/identity/infrastructure/postwell-mailbox-host";
import { setMailSettings } from "@contexts/identity/infrastructure/testing/mail-settings";
import type { ExternalCalls } from "@infrastructure/zeus/external-calls";
import { Logger } from "@nestjs/common";

const MAILBOX = {
  id: "7b0f7a52-7c0e-4c1e-9d53-0c5b7f3a2f10",
  address: "demo.k3x@mail.test",
  login: "demo.k3x@mail.test",
  url: "https://mail.test/demo#tok3n",
  password: "Secret-Passw-ord12",
};
const REQUEST = {
  externalId: "demo-1",
  label: "Acme",
  language: MAILBOX_LANGUAGE.fr,
  endsAt: new Date("2026-12-27T10:00:00Z"),
};

interface Seen {
  method?: string;
  url?: string;
  authorization?: string;
  body: string;
}

const bodyOf = async (request: IncomingMessage): Promise<string> => {
  let body = "";
  for await (const chunk of request) body += chunk;
  return body;
};

/** PFA-351 — Postwell's API, played by a server on this machine. */
describe("PostwellMailboxHost", () => {
  const record = jest.fn();
  const host = new PostwellMailboxHost({ record } as unknown as ExternalCalls);
  const reported = () => record.mock.calls.map(([{ api, failure }]) => [api, failure]);
  const seen: Seen[] = [];
  let answer = { status: 200, body: "", headers: {} as Record<string, string> };
  let server: Server;
  let restore: () => void;
  let warned: jest.SpyInstance;

  beforeAll(async () => {
    server = createServer(async (request, response) => {
      const { method, url, headers } = request;
      seen.push({ method, url, authorization: headers.authorization, body: await bodyOf(request) });
      response.writeHead(answer.status, answer.headers).end(answer.body);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));

  beforeEach(() => {
    seen.length = 0;
    record.mockReset();
    restore = setMailSettings({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` });
    warned = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    restore();
    warned.mockRestore();
  });

  const answers = (status: number, body: unknown = "", headers = {}) => {
    answer = { status, body: typeof body === "string" ? body : JSON.stringify(body), headers };
  };

  it("asks with the key and the end in UTC, and keeps only what it knows of the answer", async () => {
    answers(200, { ...MAILBOX, expiresAt: "2026-12-27T10:00:00.000Z", more: 1 });
    expect(await host.open(REQUEST)).toEqual(MAILBOX);
    expect(seen).toEqual([
      expect.objectContaining({ method: "POST", url: "/api/v1/demo-mailboxes", authorization: "Bearer test-key" }),
    ]);
    expect(JSON.parse(seen[0].body)).toEqual({ ...REQUEST, endsAt: "2026-12-27T10:00:00.000Z" });
    expect(reported()).toEqual([["postwell", null]]);
  });

  it("gives nothing for a refusal, and logs its number and code only", async () => {
    answers(409, { code: "too_many_mailboxes", message: `no room for ${MAILBOX.address}` });
    expect(await host.open(REQUEST)).toBeNull();
    expect(warned.mock.calls).toEqual([["Postwell answered 409 too_many_mailboxes: open a demo mailbox"]]);
    expect(reported()).toEqual([["postwell", "HTTP 409"]]);
  });

  it.each([
    ["not JSON", "<html>"],
    ["a list", [MAILBOX]],
    ["no password", { ...MAILBOX, password: undefined }],
    ["a link that is not one", { ...MAILBOX, url: "javascript:alert(1)" }],
  ])("refuses an answer that is %s, without logging it", async (_name, body) => {
    answers(200, body);
    expect(await host.open(REQUEST)).toBeNull();
    expect(JSON.stringify(warned.mock.calls)).not.toMatch(/mail\.test|Secret/);
    expect(reported()).toEqual([["postwell", "unusable answer"]]);
  });

  it("does not follow a redirection", async () => {
    answers(302, "", { location: "/elsewhere" });
    expect(await host.open(REQUEST)).toBeNull();
    expect(seen).toHaveLength(1);
  });

  it.each([
    [204, true, null],
    [404, true, null],
    [500, false, "HTTP 500"],
    [401, false, "HTTP 401"],
  ])("a deletion answered %p is done: %p", async (status, done, failure) => {
    answers(status);
    expect(await host.remove(MAILBOX.id)).toBe(done);
    expect(seen[0]).toMatchObject({ method: "DELETE", url: `/api/v1/mailboxes/${MAILBOX.id}` });
    expect(reported()).toEqual([["postwell", failure]]);
  });

  it("takes silence for a failure, never an error", async () => {
    restore();
    restore = setMailSettings({});
    expect(await host.open(REQUEST)).toBeNull();
    expect(await host.remove(MAILBOX.id)).toBe(false);
    // Port 1: `fetch` itself refuses it, without a code from the network.
    expect(reported()).toEqual([
      ["postwell", "TypeError"],
      ["postwell", "TypeError"],
    ]);
  });

  it("is not connected without settings, and then asks nothing", async () => {
    expect(host.isConnected()).toBe(true);
    delete process.env.POSTWELL_URL;
    expect(host.isConnected()).toBe(false);
    expect(await host.open(REQUEST)).toBeNull();
    expect(seen).toEqual([]);
    expect(record).not.toHaveBeenCalled();
  });
});

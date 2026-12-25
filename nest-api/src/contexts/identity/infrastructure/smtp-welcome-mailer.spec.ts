import { type AddressInfo, createServer, type Server } from "node:net";
import { createInterface } from "node:readline";
import { MAILBOX_LANGUAGE } from "@contexts/identity/domain/demo-mailbox";
import { SmtpWelcomeMailer } from "@contexts/identity/infrastructure/smtp-welcome-mailer";
import { setMailSettings } from "@contexts/identity/infrastructure/testing/mail-settings";
import { Logger } from "@nestjs/common";

const TO = "demo.k3x@mail.test";
const REQUEST = {
  demoAccountId: "demo-1",
  to: TO,
  path: "/demo/tok",
  lifetimeHours: 168,
  language: MAILBOX_LANGUAGE.en,
};

/** PFA-351 — the welcome email, handed to a mail server on this machine. */
describe("SmtpWelcomeMailer", () => {
  let server: Server;
  let restore: () => void;
  let warned: jest.SpyInstance;
  let recipientReply: string;
  let lines: string[];

  beforeEach(async () => {
    lines = [];
    recipientReply = "250 OK";
    server = createServer((socket) => {
      let isMessage = false;
      const say = (line: string) => socket.write(`${line}\r\n`);
      say("220 mail.test ESMTP");
      createInterface({ input: socket }).on("line", (line) => {
        lines.push(line);
        if (isMessage) {
          if (line !== ".") return;
          isMessage = false;
          say("250 kept");
        } else if (line.startsWith("EHLO")) say("250-mail.test\r\n250 AUTH PLAIN");
        else if (line.startsWith("AUTH")) say("235 welcome");
        else if (line.startsWith("RCPT")) say(recipientReply);
        else if (line === "DATA") {
          isMessage = true;
          say("354 go on");
        } else say("250 OK");
      });
      socket.on("error", () => {});
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    restore = setMailSettings({ smtpPort: (server.address() as AddressInfo).port });
    warned = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
  });
  afterEach(async () => {
    restore();
    warned.mockRestore();
    await new Promise((resolve) => server.close(resolve));
  });

  it("sends it from the app, with the demo link and the account's own Message-ID", async () => {
    await new SmtpWelcomeMailer().send(REQUEST);
    const message = lines.join("\n");
    expect(message).toContain("From: PFA <demo@pfa.test>");
    expect(message).toContain(`To: ${TO}`);
    expect(message).toContain("Message-ID: <demo-welcome.demo-1@pfa.test>");
    expect(message).toContain("https://pfa.test/demo/tok");
    expect(warned).not.toHaveBeenCalled();
  });

  it("logs a refusal by its number, without the address, and does not throw", async () => {
    recipientReply = `550 5.1.1 no mailbox ${TO}`;
    await expect(new SmtpWelcomeMailer().send(REQUEST)).resolves.toBeUndefined();
    expect(warned.mock.calls).toEqual([["Welcome email of demo account demo-1 not sent: 550"]]);
  });

  it("does not throw when nobody answers", async () => {
    restore();
    restore = setMailSettings({});
    await expect(new SmtpWelcomeMailer().send(REQUEST)).resolves.toBeUndefined();
    expect(warned.mock.calls).toEqual([["Welcome email of demo account demo-1 not sent: no answer"]]);
  });
});

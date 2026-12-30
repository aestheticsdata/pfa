import { env } from "@config/env";
import type { WelcomeRequest } from "@contexts/identity/domain/interfaces/demoMailboxTypes";
import { WelcomeMailer } from "@contexts/identity/domain/ports/welcome-mailer";
import { writeWelcomeEmail } from "@contexts/identity/domain/welcome-email";
import { errorCode } from "@infrastructure/zeus/error-code";
import { ExternalCalls } from "@infrastructure/zeus/external-calls";
import { EXTERNAL_API } from "@infrastructure/zeus/zeus-names";
import { Injectable, Logger } from "@nestjs/common";
import { createTransport } from "nodemailer";

const GREETING_MS = 5_000;
const SILENCE_MS = 20_000;
const SENDER_NAME = "PFA";

/** The welcome email over Postwell's SMTP (PFA-351), one connection for each. */
@Injectable()
export class SmtpWelcomeMailer extends WelcomeMailer {
  private readonly logger = new Logger(SmtpWelcomeMailer.name);

  constructor(private readonly externalCalls: ExternalCalls) {
    super();
  }

  async send({ demoAccountId, to, path, lifetimeHours, language }: WelcomeRequest): Promise<void> {
    const settings = env.postwell;
    if (!settings) return;
    const { smtp, mailFrom } = settings;
    const transport = createTransport({
      host: smtp.host,
      port: smtp.port,
      auth: { user: smtp.login, pass: smtp.password },
      // Postwell has no certificate on this port, which only the private network reaches.
      secure: false,
      ignoreTLS: true,
      connectionTimeout: GREETING_MS,
      greetingTimeout: GREETING_MS,
      socketTimeout: SILENCE_MS,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    const startedAt = new Date();
    try {
      await transport.sendMail({
        from: { name: SENDER_NAME, address: mailFrom },
        // An object is one recipient, whatever it holds: a string would be read as a list.
        to: { name: "", address: to },
        // Always the same for one account: sent again, it is not a second message.
        messageId: `<demo-welcome.${demoAccountId}@${mailFrom.split("@").at(-1)}>`,
        headers: { "Auto-Submitted": "auto-generated" },
        ...writeWelcomeEmail({ url: new URL(path, env.frontendUrl).href, lifetimeHours, language }),
      });
      this.record(startedAt, null);
    } catch (error) {
      // The server's words repeat the address: only its number is logged.
      const { responseCode } = error as { responseCode?: unknown };
      const isReply = typeof responseCode === "number";
      this.record(startedAt, isReply ? `SMTP ${responseCode}` : errorCode(error));
      const reply = isReply ? responseCode : "no answer";
      this.logger.warn(`Welcome email of demo account ${demoAccountId} not sent: ${reply}`);
    } finally {
      transport.close();
    }
  }

  private record(startedAt: Date, failure: string | null): void {
    this.externalCalls.record({ api: EXTERNAL_API.postwellSmtp, startedAt, failure });
  }
}

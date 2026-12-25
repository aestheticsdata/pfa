import { env } from "@config/env";
import type { MailboxRequest, OpenedMailbox } from "@contexts/identity/domain/interfaces/demoMailboxTypes";
import { MailboxHost } from "@contexts/identity/domain/ports/mailbox-host";
import { Injectable, Logger } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { IsEmail, IsNotEmpty, IsString, IsUrl, IsUUID, MaxLength, validateSync } from "class-validator";

/** The admin waits for it after a creation. */
const TIMEOUT_MS = 3_000;
const HTTP_METHOD = { post: "POST", delete: "DELETE" } as const;
const NOT_FOUND = 404;
/** Only a word is worth logging: the rest of an answer may hold an address. */
const REFUSAL_CODE = /^[a-z_]{1,40}$/i;

/** The part of Postwell's answer that is kept. The lengths are the columns', once sealed. */
class DemoMailboxAnswer implements OpenedMailbox {
  @IsUUID()
  id!: string;

  @IsEmail()
  @MaxLength(254)
  address!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  login!: string;

  @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false })
  @MaxLength(340)
  url!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  password!: string;
}

interface Question {
  method: (typeof HTTP_METHOD)[keyof typeof HTTP_METHOD];
  path: string;
  /** What is asked, without identifiers, for the log. */
  name: string;
  body?: object;
}

interface Answer {
  status: number;
  isDone: boolean;
  content: unknown;
}

/** Postwell's calls for a connected app (its `/api/v1`, PFA-351). Its answers are never logged. */
@Injectable()
export class PostwellMailboxHost extends MailboxHost {
  private readonly logger = new Logger(PostwellMailboxHost.name);

  isConnected(): boolean {
    return env.postwell !== null;
  }

  async open({ endsAt, ...request }: MailboxRequest): Promise<OpenedMailbox | null> {
    const answer = await this.ask({
      method: HTTP_METHOD.post,
      path: "/api/v1/demo-mailboxes",
      name: "open a demo mailbox",
      body: { ...request, endsAt: endsAt.toISOString() },
    });
    if (!answer?.isDone) return null;
    const mailbox = plainToInstance(DemoMailboxAnswer, answer.content);
    if (!(mailbox instanceof DemoMailboxAnswer) || validateSync(mailbox).length > 0) {
      this.logger.warn("Postwell's answer is not a demo mailbox");
      return null;
    }
    const { id, address, login, url, password } = mailbox;
    return { id, address, login, url, password };
  }

  async remove(mailboxId: string): Promise<boolean> {
    const answer = await this.ask({
      method: HTTP_METHOD.delete,
      path: `/api/v1/mailboxes/${encodeURIComponent(mailboxId)}`,
      name: "delete a mailbox",
    });
    return answer !== null && (answer.isDone || answer.status === NOT_FOUND);
  }

  /** Null when Postwell did not answer. */
  private async ask({ method, path, name, body }: Question): Promise<Answer | null> {
    const settings = env.postwell;
    if (!settings) return null;
    try {
      const response = await fetch(new URL(path, settings.url), {
        method,
        headers: {
          accept: "application/json",
          authorization: `Bearer ${settings.apiKey}`,
          ...(body && { "content-type": "application/json" }),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        // Following one would hand the key to another address.
        redirect: "manual",
      });
      const content = jsonOf(await response.text());
      if (!response.ok) this.logger.warn(`Postwell answered ${response.status}${codeOf(content)}: ${name}`);
      return { status: response.status, isDone: response.ok, content };
    } catch {
      this.logger.warn(`Postwell does not answer: ${name}`);
      return null;
    }
  }
}

function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function codeOf(content: unknown): string {
  const code = (content as { code?: unknown } | null)?.code;
  return typeof code === "string" && REFUSAL_CODE.test(code) ? ` ${code}` : "";
}

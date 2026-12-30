import { env } from "@config/env";
import type { MailboxRequest, OpenedMailbox } from "@contexts/identity/domain/interfaces/demoMailboxTypes";
import { MailboxHost } from "@contexts/identity/domain/ports/mailbox-host";
import { errorCode } from "@infrastructure/zeus/error-code";
import { ExternalCalls } from "@infrastructure/zeus/external-calls";
import { EXTERNAL_API } from "@infrastructure/zeus/zeus-names";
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
  /** Whether PFA can use the answer; one it cannot use is a failed call for Zeus. */
  isExpected: (answer: Answer) => boolean;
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

  constructor(private readonly externalCalls: ExternalCalls) {
    super();
  }

  isConnected(): boolean {
    return env.postwell !== null;
  }

  async open({ endsAt, ...request }: MailboxRequest): Promise<OpenedMailbox | null> {
    const answer = await this.ask({
      method: HTTP_METHOD.post,
      path: "/api/v1/demo-mailboxes",
      name: "open a demo mailbox",
      body: { ...request, endsAt: endsAt.toISOString() },
      isExpected: ({ isDone, content }) => isDone && mailboxOf(content) !== null,
    });
    if (!answer?.isDone) return null;
    const mailbox = mailboxOf(answer.content);
    if (!mailbox) this.logger.warn("Postwell's answer is not a demo mailbox");
    return mailbox;
  }

  async remove(mailboxId: string): Promise<boolean> {
    const answer = await this.ask({
      method: HTTP_METHOD.delete,
      path: `/api/v1/mailboxes/${encodeURIComponent(mailboxId)}`,
      name: "delete a mailbox",
      isExpected: isRemoved,
    });
    return answer !== null && isRemoved(answer);
  }

  /** Null when Postwell did not answer. */
  private async ask({ method, path, name, body, isExpected }: Question): Promise<Answer | null> {
    const settings = env.postwell;
    if (!settings) return null;
    const startedAt = new Date();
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
      const answer = { status: response.status, isDone: response.ok, content };
      this.record(startedAt, isExpected(answer) ? null : refusalOf(answer));
      return answer;
    } catch (error) {
      this.record(startedAt, errorCode(error));
      this.logger.warn(`Postwell does not answer: ${name}`);
      return null;
    }
  }

  private record(startedAt: Date, failure: string | null): void {
    this.externalCalls.record({ api: EXTERNAL_API.postwell, startedAt, failure });
  }
}

/** Only what is known of a demo mailbox; null when the content is not one. */
function mailboxOf(content: unknown): OpenedMailbox | null {
  const mailbox = plainToInstance(DemoMailboxAnswer, content);
  if (!(mailbox instanceof DemoMailboxAnswer) || validateSync(mailbox).length > 0) return null;
  const { id, address, login, url, password } = mailbox;
  return { id, address, login, url, password };
}

/** A mailbox that no longer exists is removed all the same. */
function isRemoved({ isDone, status }: Answer): boolean {
  return isDone || status === NOT_FOUND;
}

function refusalOf({ isDone, status }: Answer): string {
  return isDone ? "unusable answer" : `HTTP ${status}`;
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

import { env } from "@config/env";
import type {
  DeletionForKeepsake,
  KeepsakeAnswer,
  KeepsakeOutcome,
  NewsForKeepsake,
} from "@contexts/identity/domain/interfaces/keepsakeTypes";
import { KEEPSAKE_OUTCOME } from "@contexts/identity/domain/keepsake";
import { Keepsake } from "@contexts/identity/domain/ports/keepsake";
import { errorCode } from "@infrastructure/zeus/error-code";
import { ExternalCalls } from "@infrastructure/zeus/external-calls";
import { EXTERNAL_API } from "@infrastructure/zeus/zeus-names";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";

const TIMEOUT_MS = 5_000;
const HTTP_METHOD = { put: "PUT", post: "POST", delete: "DELETE" } as const;
const SECONDS = /^\d{1,5}$/;
/** Every account told from here is one: nobody keeps it. */
const DEMO_KIND = "demo";

interface Question {
  method: (typeof HTTP_METHOD)[keyof typeof HTTP_METHOD];
  path: string;
  /** What is asked, without identifiers, for the log. */
  name: string;
  body?: object;
}

/** Keepsake's calls for a connected app (its `docs/connectAnApp.md`, PFA-358). No body, nor the key, is ever logged. */
@Injectable()
export class KeepsakeOverHttp extends Keepsake {
  private readonly logger = new Logger(KeepsakeOverHttp.name);

  constructor(private readonly externalCalls: ExternalCalls) {
    super();
  }

  isConnected(): boolean {
    return env.keepsake !== null;
  }

  tell({ externalId, happenedAt, createdAt, endsAt, secrets, ...who }: NewsForKeepsake): Promise<KeepsakeAnswer> {
    const { linkPath, ...others } = secrets;
    return this.ask({
      method: HTTP_METHOD.put,
      path: accountPath(externalId),
      name: "tell an account",
      // JSON leaves out what is undefined.
      body: {
        ...who,
        kind: DEMO_KIND,
        happenedAt: happenedAt.toISOString(),
        createdAt: createdAt.toISOString(),
        endsAt: endsAt?.toISOString() ?? null,
        secrets: { ...others, link: linkPath && new URL(linkPath, env.frontendUrl).href },
      },
    });
  }

  tellDeleted({ externalId, happenedAt }: DeletionForKeepsake): Promise<KeepsakeAnswer> {
    const query = new URLSearchParams({ happenedAt: happenedAt.toISOString() });
    return this.ask({
      method: HTTP_METHOD.delete,
      path: `${accountPath(externalId)}?${query}`,
      name: "tell a deletion",
    });
  }

  signOfLife(): Promise<KeepsakeAnswer> {
    return this.ask({ method: HTTP_METHOD.post, path: "/api/apps/v1/sign-of-life", name: "give a sign of life" });
  }

  private async ask({ method, path, name, body }: Question): Promise<KeepsakeAnswer> {
    const settings = env.keepsake;
    if (!settings) return { outcome: KEEPSAKE_OUTCOME.later, retryAfterMs: null };
    const startedAt = new Date();
    try {
      const response = await fetch(new URL(path, settings.url), {
        method,
        headers: { authorization: `Bearer ${settings.key}`, ...(body && { "content-type": "application/json" }) },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        // Following one would hand the key to another address.
        redirect: "manual",
      });
      await response.body?.cancel();
      const outcome = outcomeOf(method, response);
      const isTaken = outcome === KEEPSAKE_OUTCOME.taken;
      this.record(startedAt, isTaken ? null : `HTTP ${response.status}`);
      if (!isTaken) this.logger.warn(`Keepsake answered ${response.status}: ${name}`);
      return { outcome, retryAfterMs: retryAfterOf(response) };
    } catch (error) {
      this.record(startedAt, errorCode(error));
      this.logger.warn(`Keepsake does not answer: ${name}`);
      return { outcome: KEEPSAKE_OUTCOME.later, retryAfterMs: null };
    }
  }

  private record(startedAt: Date, failure: string | null): void {
    this.externalCalls.record({ api: EXTERNAL_API.keepsake, startedAt, failure });
  }
}

const accountPath = (externalId: string) => `/api/apps/v1/accounts/${encodeURIComponent(externalId)}`;

function outcomeOf(method: Question["method"], { ok, status }: Response): KeepsakeOutcome {
  if (ok) return KEEPSAKE_OUTCOME.taken;
  switch (status) {
    case HttpStatus.BAD_REQUEST:
    case HttpStatus.PAYLOAD_TOO_LARGE:
      return KEEPSAKE_OUTCOME.wrongNews;
    case HttpStatus.UNAUTHORIZED:
      return KEEPSAKE_OUTCOME.wrongKey;
    case HttpStatus.TOO_MANY_REQUESTS:
      return KEEPSAKE_OUTCOME.tooMany;
    case HttpStatus.NOT_FOUND:
      // It never heard of that account, and remembers that it is gone.
      return method === HTTP_METHOD.delete ? KEEPSAKE_OUTCOME.taken : KEEPSAKE_OUTCOME.later;
    default:
      return KEEPSAKE_OUTCOME.later;
  }
}

function retryAfterOf(response: Response): number | null {
  const seconds = response.headers.get("retry-after") ?? "";
  return SECONDS.test(seconds) ? Number(seconds) * 1_000 : null;
}

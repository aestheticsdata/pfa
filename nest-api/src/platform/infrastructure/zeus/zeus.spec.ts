import * as clusterWorker from "@cluster/clusterWorker";
import { CallCounter, FAILURE_REPORTS_PER_MINUTE } from "@infrastructure/zeus/call-counter";
import { errorCode } from "@infrastructure/zeus/error-code";
import { ExternalCalls } from "@infrastructure/zeus/external-calls";
import type { MeasuredCall } from "@infrastructure/zeus/interfaces/zeusTypes";
import { ZeusClient } from "@infrastructure/zeus/zeus-client";
import { EXTERNAL_API, ZEUS_ENDPOINT } from "@infrastructure/zeus/zeus-names";
import { withZeusReport } from "@infrastructure/zeus-report";

jest.mock("@cluster/clusterWorker", () => ({ isClusterWorker: jest.fn(() => false), tellExternalCall: jest.fn() }));

const NOW = "2026-12-30T10:00:00.000Z";
const SETTINGS = { ZEUS_INGEST_URL: "https://zeus.test/api/cron-runs", ZEUS_INGEST_TOKEN: "token" };
const before = { ...process.env };
const request = jest.fn();
const warn = jest.fn();
let realFetch: typeof fetch;

const answer = (status: number) => new Response(null, { status });
const sent = () => request.mock.calls.map(([url, init]) => [String(url), JSON.parse(init.body)]);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(NOW) });
  realFetch = global.fetch;
  global.fetch = request;
  request.mockReset().mockImplementation(async () => answer(202));
  warn.mockReset();
  delete process.env.ZEUS_APP_NAME;
  Object.assign(process.env, SETTINGS);
});
afterEach(() => {
  jest.useRealTimers();
  global.fetch = realFetch;
  process.env = { ...before };
});

describe("ZeusClient", () => {
  it("sends each kind of report beside the crons' address, with PFA's name and the token", async () => {
    const zeus = new ZeusClient(warn);
    await zeus.send(ZEUS_ENDPOINT.callRollups, { api: "postwell" });
    await zeus.send(ZEUS_ENDPOINT.callFailures, { api: "postwell" });
    expect(sent()).toEqual([
      ["https://zeus.test/api/external-call-rollups", { app: "pfa", api: "postwell" }],
      ["https://zeus.test/api/external-call-failures", { app: "pfa", api: "postwell" }],
    ]);
    expect(request.mock.calls[0][1].headers).toMatchObject({ authorization: "Bearer token" });
  });

  it.each(["ZEUS_INGEST_URL", "ZEUS_INGEST_TOKEN"])("sends nothing without %s", async (name) => {
    delete process.env[name];
    await new ZeusClient(warn).send(ZEUS_ENDPOINT.callRollups, {});
    await withZeusReport("a-job", "0 * * * *", async () => undefined);
    expect(request).not.toHaveBeenCalled();
  });

  it("never throws, and says once per breakdown that Zeus takes nothing", async () => {
    const zeus = new ZeusClient(warn);
    request.mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValueOnce(answer(401));
    await zeus.send(ZEUS_ENDPOINT.callRollups, {});
    await zeus.send(ZEUS_ENDPOINT.callRollups, {});
    expect(warn.mock.calls).toEqual([["Zeus takes no report: external-call-rollups did not answer (TypeError)"]]);
    await zeus.send(ZEUS_ENDPOINT.callRollups, {});
    request.mockResolvedValueOnce(answer(401));
    await zeus.send(ZEUS_ENDPOINT.callRollups, {});
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenLastCalledWith("Zeus takes no report: external-call-rollups answered 401");
  });
});

describe("errorCode", () => {
  it("gives the network's code or the error's name, never the message", () => {
    const refused = Object.assign(new Error("connect ECONNREFUSED 10.0.0.1:443"), { code: "ECONNREFUSED" });
    expect(errorCode(refused)).toBe("ECONNREFUSED");
    expect(errorCode(new TypeError("fetch failed", { cause: refused }))).toBe("ECONNREFUSED");
    expect(errorCode(new DOMException("The operation timed out", "TimeoutError"))).toBe("TimeoutError");
    expect(errorCode(Object.assign(new Error("x"), { code: "someone@example.com" }))).toBe("Error");
    expect(errorCode("10.0.0.1 is down")).toBe("unknown");
  });
});

describe("withZeusReport", () => {
  it("reports a job that throws by its code, never its message, and gives the error back", async () => {
    const error = new RangeError("someone@example.com");
    await expect(withZeusReport("a-job", "0 * * * *", () => Promise.reject(error))).rejects.toBe(error);
    expect(sent()[0][1]).toMatchObject({ app: "pfa", cron: "a-job", status: "failed", summary: "RangeError" });
  });
});

describe("CallCounter", () => {
  const call = (failure: string | null, durationMs = 0): MeasuredCall => ({
    api: EXTERNAL_API.postwell,
    occurredAt: NOW,
    durationMs,
    failure,
  });

  it("tells a failure at once, and sends the count of all calls every five minutes", async () => {
    const counter = new CallCounter(new ZeusClient(warn));
    counter.start();
    counter.add(call(null, 300));
    expect(request).not.toHaveBeenCalled();
    counter.add(call("HTTP 502", 100));
    expect(sent()).toEqual([
      [
        "https://zeus.test/api/external-call-failures",
        { app: "pfa", api: "postwell", occurredAt: NOW, durationMs: 100, summary: "HTTP 502" },
      ],
    ]);

    request.mockClear();
    // Ten minutes: the second window had no call, so it sends nothing.
    await jest.advanceTimersByTimeAsync(10 * 60_000);
    const window = { windowStart: NOW, windowEnd: "2026-12-30T10:05:00.000Z" };
    const count = { totalCalls: 2, failedCalls: 1, avgDurationMs: 200, maxDurationMs: 300 };
    expect(sent()).toEqual([
      ["https://zeus.test/api/external-call-rollups", { app: "pfa", api: "postwell", ...window, ...count }],
    ]);
    await counter.stop();
  });

  it("caps the failures told in a minute, and still counts them all, up to the end", async () => {
    const counter = new CallCounter(new ZeusClient(warn));
    for (let i = 0; i < 100; i += 1) counter.add(call("HTTP 502"));
    expect(request).toHaveBeenCalledTimes(FAILURE_REPORTS_PER_MINUTE);
    jest.advanceTimersByTime(60_000);
    counter.add(call("HTTP 502"));
    expect(request).toHaveBeenCalledTimes(FAILURE_REPORTS_PER_MINUTE + 1);

    request.mockClear();
    await counter.stop();
    expect(sent()).toHaveLength(1);
    expect(sent()[0][1]).toMatchObject({ totalCalls: 101, failedCalls: 101 });
  });
});

describe("ExternalCalls", () => {
  const measured = { api: EXTERNAL_API.postwell, occurredAt: NOW, durationMs: 250, failure: null };
  const recordOne = () => {
    const calls = new ExternalCalls();
    const startedAt = new Date();
    jest.advanceTimersByTime(250);
    calls.record({ api: EXTERNAL_API.postwell, startedAt, failure: null });
    return calls;
  };

  it("counts by itself in a lone process, up to its stop", async () => {
    await recordOne().onApplicationShutdown();
    expect(sent()[0][1]).toMatchObject({ totalCalls: 1, failedCalls: 0, maxDurationMs: 250 });
    expect(clusterWorker.tellExternalCall).not.toHaveBeenCalled();
  });

  it("hands the call to the cluster's primary in a worker, and sends nothing itself", async () => {
    jest.mocked(clusterWorker.isClusterWorker).mockReturnValueOnce(true);
    await recordOne().onApplicationShutdown();
    expect(clusterWorker.tellExternalCall).toHaveBeenCalledWith(measured);
    expect(request).not.toHaveBeenCalled();
  });
});

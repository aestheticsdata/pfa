import type { KeepsakeNewsService } from "@contexts/identity/application/keepsake-news.service";
import { KeepsakeCron } from "@contexts/identity/interface/keepsake.cron";
import { Logger } from "@nestjs/common";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const setup = (isConnected = true) => {
  const news = {
    isConnected: () => isConnected,
    signOfLife: jest.fn().mockResolvedValue(true),
    sendWaiting: jest.fn().mockResolvedValue(undefined),
  };
  return { news, cron: new KeepsakeCron(news as unknown as KeepsakeNewsService) };
};
const pass = (ms: number) => jest.setSystemTime(Date.now() + ms);

/** PFA-358 — when Keepsake is spoken to. */
describe("KeepsakeCron", () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date("2027-01-10T10:00:00Z") }));
  afterEach(() => jest.useRealTimers());

  it("does nothing without the settings", async () => {
    const { news, cron } = setup(false);
    await cron.run();
    expect(news.signOfLife).not.toHaveBeenCalled();
    expect(news.sendWaiting).not.toHaveBeenCalled();
  });

  it("gives a sign of life at the start and once a day, and looks for news each time", async () => {
    const { news, cron } = setup();
    for (let hours = 0; hours < 15; hours++) {
      await cron.run();
      pass(HOUR);
    }
    expect(news.signOfLife).toHaveBeenCalledTimes(2);
    expect(news.sendWaiting).toHaveBeenCalledTimes(15);
  });

  it("gives it again an hour after a failure", async () => {
    const { news, cron } = setup();
    news.signOfLife.mockResolvedValueOnce(false);
    await cron.run();
    pass(HOUR - 1);
    await cron.run();
    expect(news.signOfLife).toHaveBeenCalledTimes(1);
    pass(1);
    await cron.run();
    expect(news.signOfLife).toHaveBeenCalledTimes(2);
  });

  it("does not start again while it runs, and survives a failure without quoting it", async () => {
    const logged = jest.spyOn(Logger.prototype, "error").mockImplementation(() => {});
    const { news, cron } = setup();
    let fail: (error: Error) => void = () => {};
    news.sendWaiting.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    const first = cron.run();
    await cron.run();
    fail(new Error("a value of the database"));
    await first;
    expect(news.sendWaiting).toHaveBeenCalledTimes(1);
    expect(String(logged.mock.calls[0])).not.toContain("a value");
    await cron.run();
    expect(news.sendWaiting).toHaveBeenCalledTimes(2);
    logged.mockRestore();
  });
});

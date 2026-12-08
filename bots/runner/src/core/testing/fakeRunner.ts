import { BOT_KIND } from "@core/constants/bot";
import { Runner } from "@core/engine/runner";
import { RateLimiter } from "@core/limits/rateLimiter";
import { UploadBudget } from "@core/limits/uploadBudget";
import { BotSecrets } from "@core/storage/botSecrets";

import type { AppDefinition } from "@core/interfaces/appTypes";
import type { PersistedRunnerState } from "@core/interfaces/runnerTypes";
import type { FakeRunnerOptions } from "@core/testing/interfaces/fakeRunnerTypes";

/** A runner over a fake app (no HTTP): for testing the engine and the control API in isolation. */
export async function fakeRunner(options: FakeRunnerOptions = {}): Promise<Runner<unknown>> {
  const app: AppDefinition<unknown> = {
    id: "fake",
    name: "Fake",
    baseUrl: "http://127.0.0.1:9",
    timeZone: "Europe/Paris",
    defaultQuietHours: options.quietHours ?? { from: "22:00", to: "10:00" },
    syntheticDomain: "synthetic.test",
    sessionIdleMs: options.sessionIdleMs ?? 10 * 60 * 1000,
    bots: (options.emails ?? ["bot@synthetic.test"]).map((email, i) => ({
      id: `bot-${i}`,
      email,
      kind: BOT_KIND.daily,
      persona: {},
    })),
    loadBots: Array.from({ length: options.loadBots ?? 0 }, (_, i) => ({
      id: `load-${i}`,
      email: `load-${i}@synthetic.test`,
      kind: BOT_KIND.load,
      persona: {},
    })),
    actionsDir: "/nonexistent",
    authenticate: options.authenticate ?? (async () => {}),
    accounts: options.accounts,
  };
  const saved: PersistedRunnerState[] = options.saved ?? [];
  return new Runner({
    app,
    actions: options.actions ?? [],
    limits: { maxBots: options.maxBots ?? 500, maxRps: 1000, uploadBudgetBytes: 1024, uploadWindowDays: 365 },
    limiter: new RateLimiter(1000),
    uploads: new UploadBudget({ budgetBytes: 1024, windowMs: 1000, entries: [] }),
    ceiling: options.ceiling,
    secrets: await BotSecrets.load(options.secretsPath ?? "/tmp/bot-runner-test-secrets.json"),
    initialState: options.initialState ?? { disabledBots: [], disabledActions: [] },
    seed: options.seed ?? "test",
    initialActivity: options.initialActivity,
    saveActivity: async (activity) => {
      options.savedActivity?.push(structuredClone(activity));
    },
    saveState: async (state) => {
      saved.push(structuredClone(state));
    },
  });
}

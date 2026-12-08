import { z } from "zod";
import {
  BOT_VIEW_STATE,
  CEILING_BOUNDS,
  LOAD_PACE,
  MAX_CEILING_BOTS,
  MAX_LOAD_BOTS,
  POPULATION,
} from "#app/contracts/panel.js";

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM, 24 h (00:00–23:59)");
const id = z.string().min(1).max(64);
/** A bulk toggle may name every bot: all the load bots and the few daily ones. */
const DAILY_BOT_ROOM = 16;

export const targetSchema = z.object({ target: z.number().int().min(0).max(MAX_LOAD_BOTS) });
export const rampSchema = z.object({
  step: z.number().int().min(1).max(MAX_LOAD_BOTS),
  everySec: z.number().int().min(1).max(3600),
});
export const loadPaceSchema = z.object({ pace: z.enum([LOAD_PACE.daily, LOAD_PACE.burst]) });
export const quietHoursSchema = z
  .object({ from: clock, to: clock })
  .refine((hours) => hours.from !== hours.to, { message: "From and To must differ" });
export const enabledSchema = z.object({ enabled: z.boolean() });
export const bulkSchema = z.object({
  ids: z
    .array(id)
    .min(1)
    .max(MAX_LOAD_BOTS + DAILY_BOT_ROOM),
  enabled: z.boolean(),
});
/** "Find ceiling" (PFA-310): the runner checks again against its own caps. */
export const ceilingSchema = z
  .object({
    startBots: z.number().int().min(0).max(MAX_CEILING_BOTS),
    maxBots: z.number().int().min(1).max(MAX_CEILING_BOTS),
    stepBots: z.number().int().min(CEILING_BOUNDS.stepBotsMin).max(CEILING_BOUNDS.stepBotsMax),
    stepSec: z.number().int().min(CEILING_BOUNDS.stepSecMin).max(CEILING_BOUNDS.stepSecMax),
  })
  .refine((settings) => settings.maxBots > settings.startBots, { message: "Max must be above the start" });
export const closeAccountSchema = z.object({ purge: z.boolean() });

export const botsQuerySchema = z.object({
  population: z.enum([POPULATION.all, POPULATION.daily, POPULATION.load]).default(POPULATION.all),
  state: z.enum(["all", ...Object.values(BOT_VIEW_STATE)]).default("all"),
  q: z.string().max(100).default(""),
  page: z.coerce.number().int().min(0).default(0),
});

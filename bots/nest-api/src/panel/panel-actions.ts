/** Every change the panel can make to a runner; also the audit log's `action` for it. */
export const CONTROL_ACTION = {
  dailySet: "daily.set",
  targetSet: "target.set",
  rampSet: "ramp.set",
  loadSet: "load.set",
  loadPaceSet: "load-pace.set",
  quietHoursSet: "quiet-hours.set",
  botsToggle: "bots.toggle",
  botRestartSession: "bot.restart-session",
  actionToggle: "action.toggle",
  actionsEnableAll: "actions.enable-all",
  ceilingStart: "ceiling.start",
  ceilingStop: "ceiling.stop",
} as const;

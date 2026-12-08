import type {
  ActivityPoint,
  BotView,
  CeilingHostView,
  CeilingStepView,
  CeilingView,
  OverviewView,
  QuietHoursView,
  StatusView,
} from "@contracts/interfaces/panelTypes";
import type { ReactNode } from "react";

export interface OverviewProps {
  app: string;
  appName: string;
  configured: boolean;
  view: OverviewView;
}

export interface ControlProps {
  app: string;
  status: StatusView;
}

/** The controls, with the last ceiling test: its step in progress shows under "Find ceiling". */
export interface ControlsCardProps extends ControlProps {
  ceiling: CeilingView | null;
}

export interface CeilingCardProps {
  report: CeilingView;
}

export interface CeilingStepsProps {
  steps: CeilingStepView[];
}

export interface CeilingHostProps {
  host: CeilingHostView;
}

export interface QuietHoursProps {
  app: string;
  quiet: QuietHoursView;
}

export interface StatTileProps {
  label: ReactNode;
  value: ReactNode;
  sub: ReactNode;
  /** Colour of the big number (warn / bad thresholds). */
  valueClass?: string;
}

export interface DailyBotsCardProps {
  app: string;
  bots: BotView[];
}

export interface StatusCardProps {
  app: string;
  status: StatusView;
  /** The last 80 s (burst) or, with `day`, the last 24 h in 15-minute slices (daily pace, PFA-206). */
  history: ActivityPoint[];
  day: boolean;
  /** The registry's actions, in order: the day chart's colours. */
  actionNames: string[];
  /** The daily bots' ids: the rest of a slice's bots are load bots. */
  dailyIds: string[];
}

export interface StatusChartProps {
  app: string;
  history: ActivityPoint[];
  actionNames: string[];
  dailyIds: string[];
}

export interface StatusOnlyProps {
  status: StatusView;
}

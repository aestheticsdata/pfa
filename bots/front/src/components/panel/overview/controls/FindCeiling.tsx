"use client";

import useApply from "@components/hooks/useApply";
import useNow from "@components/hooks/useNow";
import Section from "@components/panel/shared/Section";
import SectionLabel from "@components/panel/shared/SectionLabel";
import Button from "@components/ui/Button";
import { FIELD_CLASSES } from "@components/ui/fieldClasses";
import Label from "@components/ui/Label";
import { BUTTON_SIZE, BUTTON_VARIANT } from "@components/ui/variants";
import { CEILING_STATUS } from "@contracts/panel";
import { countdown } from "@lib/format/format";
import { startCeiling, stopCeiling } from "@lib/panel/panelActions";
import { OVERVIEW_TEXT } from "@text/overview";
import { useState } from "react";

import type { ControlsCardProps } from "@components/panel/overview/interfaces/overviewTypes";

const MAX_PRESETS = [5_000, 10_000, 15_000];
/** Within the runner's bounds (`CEILING_BOUNDS`: 50 to 5,000 bots, 30 to 600 s). */
const STEPS = [250, 500, 1_000, 2_000];
const STEP_SECONDS = [30, 60, 120, 300];
const DEFAULT_MAX = 10_000;
const DEFAULT_STEP = 500;
const DEFAULT_SECONDS = 60;
const secondsLabel = (seconds: number) => (seconds >= 60 ? `${seconds / 60} min` : `${seconds} s`);

/**
 * "Find ceiling" (PFA-310): from the load target (say the 2,000 preset), the runner adds a step of
 * bots until the server saturates, then stops by itself on what the machine reports. While a test
 * runs, the step in progress and a Stop button replace the start.
 */
const FindCeiling = ({ app, status, ceiling }: ControlsCardProps) => {
  const { pending, apply } = useApply();
  const now = useNow(1000);
  const text = OVERVIEW_TEXT.ceiling;
  const caps = status.ceiling;
  const maxOptions = MAX_PRESETS.filter((preset) => caps && preset <= caps.maxBots);
  const [maxBots, setMaxBots] = useState(Math.min(DEFAULT_MAX, caps?.maxBots ?? DEFAULT_MAX));
  const [stepBots, setStepBots] = useState(DEFAULT_STEP);
  const [stepSec, setStepSec] = useState(DEFAULT_SECONDS);
  const current = ceiling?.status === CEILING_STATUS.running ? ceiling.current : null;
  const startBots = status.target;
  const blocked = !caps ? text.unavailable : startBots >= maxBots ? text.aboveMax : null;

  return (
    <Section>
      <SectionLabel label={text.title}>
        <b className="font-mono text-note font-medium text-text">
          {current ? text.running(current.index, current.bots) : status.ceilingActive ? "…" : text.off}
        </b>
      </SectionLabel>
      {status.ceilingActive ? (
        <>
          {current && (
            <p className="m-0 mb-2 font-mono text-xs text-dim">
              {text.endsIn(countdown(Math.max(0, Math.ceil((Date.parse(current.endsAt) - now) / 1000))))}
            </p>
          )}
          <Button
            variant={BUTTON_VARIANT.danger}
            size={BUTTON_SIZE.sm}
            disabled={pending}
            onClick={() => apply(() => stopCeiling(app), text.stopped)}
            className="w-full justify-center"
          >
            {text.stop}
          </Button>
        </>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <label className="flex min-w-0 flex-col gap-1.5">
              <Label>{text.max}</Label>
              <select
                className={FIELD_CLASSES}
                value={maxBots}
                disabled={!caps}
                onChange={(event) => setMaxBots(Number(event.target.value))}
              >
                {maxOptions.map((preset) => (
                  <option
                    key={preset}
                    value={preset}
                  >
                    {preset}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1.5">
              <Label>{text.step}</Label>
              <select
                className={FIELD_CLASSES}
                value={stepBots}
                disabled={!caps}
                onChange={(event) => setStepBots(Number(event.target.value))}
              >
                {STEPS.map((step) => (
                  <option
                    key={step}
                    value={step}
                  >
                    +{step}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1.5">
              <Label>{text.every}</Label>
              <select
                className={FIELD_CLASSES}
                value={stepSec}
                disabled={!caps}
                onChange={(event) => setStepSec(Number(event.target.value))}
              >
                {STEP_SECONDS.map((seconds) => (
                  <option
                    key={seconds}
                    value={seconds}
                  >
                    {secondsLabel(seconds)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Button
            variant={BUTTON_VARIANT.primary}
            size={BUTTON_SIZE.sm}
            disabled={pending || blocked !== null}
            onClick={() => apply(() => startCeiling({ app, startBots, maxBots, stepBots, stepSec }), text.started)}
            className="mt-2.5 w-full justify-center"
            data-testid="ceiling-start"
          >
            {text.start(startBots)}
          </Button>
        </>
      )}
      <p className="m-0 mt-2 font-mono text-xs text-dim">{blocked ?? text.hint}</p>
    </Section>
  );
};

export default FindCeiling;

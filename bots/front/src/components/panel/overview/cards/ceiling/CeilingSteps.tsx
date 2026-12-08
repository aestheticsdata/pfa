import { cx } from "@lib/classNames/cx";
import { OVERVIEW_TEXT } from "@text/overview";

import type { CeilingStepsProps } from "@components/panel/overview/interfaces/overviewTypes";

const HEAD =
  "whitespace-nowrap border-b border-line-soft px-2.5 py-2 text-right text-tiny font-medium uppercase tracking-th text-dim first:pl-3.5 first:text-left last:pr-3.5";
const CELL =
  "whitespace-nowrap border-b border-line-soft px-2.5 py-1.75 text-right first:pl-3.5 first:text-left last:pr-3.5";

/** One row per step, the step that ended the test in red: what the server did as the bots grew. */
const CeilingSteps = ({ steps }: CeilingStepsProps) => {
  const text = OVERVIEW_TEXT.ceilingCard;
  const c = text.columns;
  const percent = (value: number | null) => (value === null ? text.none : `${value}%`);
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse font-mono text-note tabular [&_tbody_tr:last-child_td]:border-b-0">
        <thead>
          <tr>
            {[c.step, c.bots, c.rps, c.p95, c.errors, c.cpu, c.app, c.runner, c.memory, c.heap, c.verdict].map(
              (label, i) => (
                <th
                  // biome-ignore lint/suspicious/noArrayIndexKey: fixed header, one label may be empty
                  key={i}
                  className={HEAD}
                >
                  {label}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {steps.map((step) => (
            <tr
              key={step.index}
              className={cx(step.breach && "text-bad")}
            >
              <td className={CELL}>{step.index + 1}</td>
              <td className={CELL}>{step.bots}</td>
              <td className={CELL}>{step.rps}</td>
              <td className={CELL}>{step.p95} ms</td>
              <td className={CELL}>{percent(step.errorRate)}</td>
              <td className={CELL}>
                {step.cpu}%<span className="text-dim"> / {step.cpuPeak}%</span>
              </td>
              <td className={CELL}>
                {percent(step.appCpu)}
                {step.appCores !== null && <span className="text-dim"> · {text.cores(step.appCores)}</span>}
              </td>
              <td className={CELL}>{percent(step.runnerCpu)}</td>
              <td className={CELL}>{percent(step.memAvailable)}</td>
              <td className={CELL}>
                {step.heapMB}
                <span className="text-dim"> / {step.heapLimitMB} MB</span>
              </td>
              <td className={cx(CELL, "font-sans text-xs", !step.breach && "text-dim")}>
                {step.breach
                  ? (text.reasons[step.breach] ?? step.breach)
                  : step.runnerBound
                    ? text.runnerBound
                    : text.clean}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default CeilingSteps;

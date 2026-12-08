import CeilingHost from "@components/panel/overview/cards/ceiling/CeilingHost";
import CeilingSteps from "@components/panel/overview/cards/ceiling/CeilingSteps";
import Card from "@components/ui/Card";
import CardHeader from "@components/ui/CardHeader";
import { CEILING_STATUS, CEILING_STOP } from "@contracts/panel";
import { cx } from "@lib/classNames/cx";
import { OVERVIEW_TEXT } from "@text/overview";

import type { CeilingCardProps } from "@components/panel/overview/interfaces/overviewTypes";

/**
 * The last ceiling test (PFA-310): the verdict — how many bots the server held, and what stopped
 * the climb — the machine as last read while it runs, and one row per step.
 */
const CeilingCard = ({ report }: CeilingCardProps) => {
  const text = OVERVIEW_TEXT.ceilingCard;
  const running = report.status === CEILING_STATUS.running;
  const clean = report.stopReason === CEILING_STOP.reachedMax || report.stopReason === CEILING_STOP.aborted;
  return (
    <Card testId="ceiling-card">
      <CardHeader
        title={text.title}
        sub={text.sub(report.cores, report.memTotalGB)}
      />
      <div className="grid grid-cols-1 gap-3 px-3.5 py-3 tablet:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-tiny uppercase tracking-label text-dim">{text.resultLabel}</span>
          <span className="font-mono text-heading font-semibold text-text">
            {report.ceilingBots === null ? text.noResult : text.result(report.ceilingBots)}
          </span>
          <span className="font-mono text-xs text-dim">
            {text.settings(report.settings)}
            {report.baselineP95 !== null && ` · ${text.baseline(report.baselineP95)}`}
          </span>
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-tiny uppercase tracking-label text-dim">{text.stopLabel}</span>
          {running ? (
            <span className="font-mono text-heading font-semibold text-ok">{text.running}</span>
          ) : (
            <>
              <span className={cx("text-body font-medium", clean ? "text-text" : "text-warn")}>
                {report.stopReason ? (text.reasons[report.stopReason] ?? report.stopReason) : text.none}
              </span>
              {report.stopDetail && <span className="font-mono text-xs text-dim">{report.stopDetail}</span>}
              {report.appBound && <span className="text-xs text-text">{text.appBound(report.appBound)}</span>}
            </>
          )}
        </div>
      </div>
      {report.current?.host && (
        <div className="border-t border-line-soft px-3.5 py-3">
          <CeilingHost host={report.current.host} />
        </div>
      )}
      {report.steps.length > 0 && (
        <div className="border-t border-line-soft">
          <CeilingSteps steps={report.steps} />
        </div>
      )}
    </Card>
  );
};

export default CeilingCard;

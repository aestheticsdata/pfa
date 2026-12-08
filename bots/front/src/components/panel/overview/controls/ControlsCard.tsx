import DailySwitch from "@components/panel/overview/controls/DailySwitch";
import FindCeiling from "@components/panel/overview/controls/FindCeiling";
import LoadPace from "@components/panel/overview/controls/LoadPace";
import LoadSwitch from "@components/panel/overview/controls/LoadSwitch";
import LoadTarget from "@components/panel/overview/controls/LoadTarget";
import QuietHours from "@components/panel/overview/controls/QuietHours";
import RampUp from "@components/panel/overview/controls/RampUp";
import Card from "@components/ui/Card";

import type { ControlsCardProps } from "@components/panel/overview/interfaces/overviewTypes";

/**
 * Daily switch, load switch, load target, ramp-up, load pace, find ceiling (PFA-310), quiet hours. One column on a phone and
 * on desktop; on a tablet the card goes full width in two columns (switches + target | ramp, pace +
 * quiet hours).
 */
const ControlsCard = ({ app, status, ceiling }: ControlsCardProps) => (
  <Card
    className="tablet:grid tablet:grid-cols-2 desktop:block"
    testId="controls-card"
  >
    <div className="contents tablet:block tablet:min-w-0 desktop:contents">
      <DailySwitch
        app={app}
        status={status}
      />
      <LoadSwitch
        app={app}
        status={status}
      />
      <LoadTarget
        app={app}
        status={status}
      />
    </div>
    <div className="contents tablet:block tablet:min-w-0 tablet:border-l tablet:border-line-soft tablet:[&>*:first-child]:border-t-0 desktop:contents desktop:[&>*:first-child]:border-t">
      <RampUp
        app={app}
        status={status}
      />
      <LoadPace
        app={app}
        status={status}
      />
      <FindCeiling
        app={app}
        status={status}
        ceiling={ceiling}
      />
      <QuietHours
        app={app}
        quiet={status.quietHours}
      />
    </div>
  </Card>
);

export default ControlsCard;

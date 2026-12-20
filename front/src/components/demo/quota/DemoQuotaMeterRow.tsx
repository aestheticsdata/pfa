import { isQuotaFull, quotaPercent } from "@components/demo/helpers/demoQuotaMessage";
import { MeterBar } from "@components/shared/MeterBar";
import { cn } from "@lib/utils";

import type { DemoQuotaMeter } from "@src/schemas/demoAccounts";

interface DemoQuotaMeterRowProps {
  label: string;
  meter: DemoQuotaMeter;
}

/** One quota: its label, `used/max`, and a meter that turns `exc` once full (screen 08). */
const DemoQuotaMeterRow = ({ label, meter }: DemoQuotaMeterRowProps) => {
  const full = isQuotaFull(meter);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-ink-2">{label}</span>
        <span className={cn("num", full ? "text-exc" : "text-ink")}>
          {meter.used}/{meter.max}
        </span>
      </div>
      <MeterBar
        value={quotaPercent(meter)}
        height={4}
        fill={full ? "var(--exc)" : undefined}
      />
    </div>
  );
};

export default DemoQuotaMeterRow;

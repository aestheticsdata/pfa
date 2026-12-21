import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { formatHours, formatTimeLeft, remainingPercent } from "@components/admin/helpers/demoAccountDisplay";
import { MeterBar } from "@components/shared/MeterBar";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { format, parseISO } from "date-fns";

import type { DemoAccount } from "@src/schemas/demoAccounts";

interface DemoDeletionCellProps {
  account: DemoAccount;
  now: Date;
}

/**
 * When the account goes: its lifetime, starting at first sign-in, while the link is unused; else the time left with a meter
 * and the exact date. Nothing once it is over.
 */
const DemoDeletionCell = ({ account, now }: DemoDeletionCellProps) => {
  const text = useTranslations("admin");
  const locale = useDateLocale();

  if (account.status === DEMO_STATUS.pending) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="num text-compact font-medium text-ink">
          {formatHours(account.lifetimeHours, text.duration)}
        </span>
        <span className="num text-2xs text-ink-3">{text.list.pendingStart}</span>
      </div>
    );
  }
  if (account.status !== DEMO_STATUS.active || !account.deletesAt) {
    return <span className="text-ink-4">—</span>;
  }

  const deletesAt = parseISO(account.deletesAt);
  return (
    <div className="flex w-37.5 flex-col gap-1.5">
      <span className="num text-compact font-medium text-ink">{formatTimeLeft(deletesAt, now, text.duration)}</span>
      <MeterBar
        value={remainingPercent(account, now)}
        height={4}
      />
      <span className="num text-2xs text-ink-3">
        {text.list.deletesOn(format(deletesAt, "d MMM, HH:mm", { locale }))}
      </span>
    </div>
  );
};

export default DemoDeletionCell;

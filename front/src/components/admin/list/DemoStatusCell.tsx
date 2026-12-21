import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import DemoStatusBadge from "@components/admin/list/DemoStatusBadge";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { format, parseISO } from "date-fns";

import type { DemoAccount } from "@src/schemas/demoAccounts";

/** The badge, and under it since when (active) or since when it is over. */
interface DemoStatusCellProps {
  account: DemoAccount;
}

const DemoStatusCell = ({ account }: DemoStatusCellProps) => {
  const text = useTranslations("admin");
  const locale = useDateLocale();
  const at = (iso: string) => format(parseISO(iso), "d MMM, HH:mm", { locale });

  const sub =
    account.status === DEMO_STATUS.pending
      ? text.status.pendingSub
      : account.status === DEMO_STATUS.active && account.firstUsedAt
        ? text.status.activeSince(at(account.firstUsedAt))
        : account.status === DEMO_STATUS.expired && account.deletesAt
          ? text.status.expiredOn(at(account.deletesAt))
          : account.status === DEMO_STATUS.deleted && account.deletedAt
            ? text.status.deletedOn(at(account.deletedAt))
            : null;

  return (
    <div className="flex flex-col items-start gap-1.25">
      <DemoStatusBadge status={account.status} />
      {sub && <span className="num text-2xs text-ink-3">{sub}</span>}
    </div>
  );
};

export default DemoStatusCell;

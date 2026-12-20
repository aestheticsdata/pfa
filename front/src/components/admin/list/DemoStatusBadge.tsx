import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { Badge } from "@components/ui/badge";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";

import type { DemoStatus } from "@components/admin/interfaces/demoAccountTypes";

/** One look per status (PFA-337): outline while unused, the accent while active, muted once expired, coral once deleted. */
const LOOK: Record<DemoStatus, string> = {
  [DEMO_STATUS.pending]: "border-line text-ink-2",
  [DEMO_STATUS.active]: "border-transparent bg-accent-bg text-accent-strong",
  [DEMO_STATUS.expired]: "border-transparent bg-surface-hi text-ink-3",
  [DEMO_STATUS.deleted]: "border-danger-border-soft bg-neg-bg text-neg",
};

interface DemoStatusBadgeProps {
  status: DemoStatus;
}

const DemoStatusBadge = ({ status }: DemoStatusBadgeProps) => {
  const text = useTranslations("admin");
  return (
    <Badge
      variant="outline"
      className={cn(LOOK[status])}
    >
      {text.status[status]}
    </Badge>
  );
};

export default DemoStatusBadge;

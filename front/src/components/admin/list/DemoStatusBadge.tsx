import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { Badge } from "@components/ui/badge";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";

import type { DemoStatus } from "@components/admin/interfaces/demoAccountTypes";

/**
 * One badge look per status (PFA-347): the solid accent while active, outlined while unused, muted
 * once expired, and coral once deleted (PFA-337, kept by PFA-349).
 */
const VARIANT = {
  [DEMO_STATUS.pending]: "outline",
  [DEMO_STATUS.active]: "default",
  [DEMO_STATUS.expired]: "secondary",
  [DEMO_STATUS.deleted]: "outline",
} as const satisfies Record<DemoStatus, "default" | "secondary" | "outline">;

/** The coral of a deleted account, over its outline. */
const DELETED_LOOK = "border-danger-border-soft bg-neg-bg text-neg";

interface DemoStatusBadgeProps {
  status: DemoStatus;
}

const DemoStatusBadge = ({ status }: DemoStatusBadgeProps) => {
  const text = useTranslations("admin");
  return (
    <Badge
      variant={VARIANT[status]}
      className={cn(status === DEMO_STATUS.deleted && DELETED_LOOK)}
    >
      {text.status[status]}
    </Badge>
  );
};

export default DemoStatusBadge;

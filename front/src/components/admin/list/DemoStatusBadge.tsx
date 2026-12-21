import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { Badge } from "@components/ui/badge";
import useTranslations from "@i18n/useTranslations";

import type { DemoStatus } from "@components/admin/interfaces/demoAccountTypes";

/**
 * One badge look per status (PFA-347): the solid accent while active, outlined while unused or once
 * deleted, muted once expired. Never red: red is kept for the delete actions.
 */
const VARIANT = {
  [DEMO_STATUS.pending]: "outline",
  [DEMO_STATUS.active]: "default",
  [DEMO_STATUS.expired]: "secondary",
  [DEMO_STATUS.deleted]: "outline",
} as const satisfies Record<DemoStatus, "default" | "secondary" | "outline">;

interface DemoStatusBadgeProps {
  status: DemoStatus;
}

const DemoStatusBadge = ({ status }: DemoStatusBadgeProps) => {
  const text = useTranslations("admin");
  return <Badge variant={VARIANT[status]}>{text.status[status]}</Badge>;
};

export default DemoStatusBadge;

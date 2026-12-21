import { cn } from "@lib/utils";
import { ChevronDown, ChevronUp } from "lucide-react";

import type { ReactNode } from "react";

/** A foldable group's state and the words of its toggle. */
interface GroupFold {
  collapsed: boolean;
  onToggle: () => void;
  hide: string;
  show: string;
}

interface DemoListGroupProps {
  title: string;
  count: number;
  children: ReactNode;
  /** Set to make the group foldable. */
  fold?: GroupFold;
  className?: string;
}

/** One group of the admin demo list (PFA-347): title, count, a hairline, and its cards. */
const DemoListGroup = ({ title, count, children, fold, className }: DemoListGroupProps) => {
  const collapsed = fold?.collapsed ?? false;

  return (
    <section
      aria-label={title}
      className={cn("flex flex-col", className)}
    >
      <div className="mb-2.5 flex items-center gap-2.5">
        <h3 className="text-xs font-medium text-ink-2">{title}</h3>
        <span className="num rounded-full bg-surface-hi px-1.75 py-px text-2xs text-ink-3">{count}</span>
        <span
          className="h-px flex-1 bg-line-soft"
          aria-hidden
        />
        {fold && (
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={fold.onToggle}
            className="inline-flex items-center gap-1.5 text-xs text-ink-3 transition-colors hover:text-ink"
          >
            {collapsed ? fold.show : fold.hide}
            {collapsed ? <ChevronDown className="size-3" /> : <ChevronUp className="size-3" />}
          </button>
        )}
      </div>
      {!collapsed && children}
    </section>
  );
};

export default DemoListGroup;

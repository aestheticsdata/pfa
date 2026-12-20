import { Skeleton } from "@components/ui/skeleton";

/** Stable keys for the placeholder rows. */
const ROWS = ["first", "second", "third", "fourth"];

/** Loading (PFA-337, screen 07): skeleton lines in place of the rows. */
const DemoAccountsSkeleton = () => (
  <div
    className="flex flex-col"
    aria-hidden
  >
    {ROWS.map((row) => (
      <div
        key={row}
        className="flex items-center gap-4 border-b border-line-soft py-4 last:border-b-0"
      >
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-3 w-40 bg-surface-hi" />
          <Skeleton className="h-2.5 w-24 bg-surface-hi" />
        </div>
        <Skeleton className="h-6 w-24 bg-surface-hi" />
        <Skeleton className="size-8 bg-surface-hi" />
        <Skeleton className="size-8 bg-surface-hi" />
      </div>
    ))}
  </div>
);

export default DemoAccountsSkeleton;

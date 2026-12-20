import type { StickyBarBox } from "@lib/interfaces/focusTypes";

/** Elements the Tab key stops on. */
export const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not(:disabled)",
  "input:not(:disabled):not([type='hidden'])",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

/** Marks a bar pinned over the page (header, sticky bands): see stickyOffset. */
export const STICKY_BAR_ATTR = "data-sticky-bar";

const PINNED_POSITIONS = ["sticky", "fixed"];

/**
 * How far down the viewport the pinned bars reach: the lowest bottom edge among
 * the bars actually pinned (a bar that is only sticky from `md` up is static
 * below it, and scrolls away with the page). 0 when none is pinned.
 */
export const stickyOffset = (bars: StickyBarBox[]) =>
  bars
    .filter((bar) => PINNED_POSITIONS.includes(bar.position))
    .reduce((lowest, bar) => Math.max(lowest, bar.top + bar.height), 0);

/**
 * Index step an arrow key makes in a grid laid out `columns` wide, left to
 * right then top to bottom: ±1 across, ±columns down and up. null for any
 * other key.
 */
export const gridStep = (key: string, columns: number) => {
  switch (key) {
    case "ArrowLeft":
      return -1;
    case "ArrowRight":
      return 1;
    case "ArrowUp":
      return -columns;
    case "ArrowDown":
      return columns;
    default:
      return null;
  }
};

/**
 * Where Tab must send the focus to keep it inside a trap, given the trap's
 * focusable items in order: wrap from the last to the first (or back, with
 * Shift), pull it back in from outside, and null when the browser's own move
 * already stays inside.
 */
export const trapTarget = <T>(items: T[], active: T | null, backwards: boolean) => {
  if (items.length === 0) return null;
  const first = items[0];
  const last = items[items.length - 1];
  if (active === null || !items.includes(active)) return backwards ? last : first;
  if (backwards && active === first) return last;
  if (!backwards && active === last) return first;
  return null;
};

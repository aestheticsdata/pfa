"use client";

import { STICKY_BAR_ATTR, stickyOffset } from "@lib/focus";
import { useEffect } from "react";

const OFFSET_PROPERTY = "--sticky-offset";

/**
 * Keeps a Tabbed-to element clear of the bars pinned over the page (WCAG
 * 2.4.11): on each Tab press, before the focus moves, measures how far down the
 * `[data-sticky-bar]` bars reach and hands it to the root's scroll-padding
 * (base.css). Measured on demand rather than observed: the bars change height
 * with the viewport and the page, and only a keyboard user needs the number.
 */
export const useStickyFocusOffset = () => {
  useEffect(() => {
    const measure = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const bars = Array.from(document.querySelectorAll<HTMLElement>(`[${STICKY_BAR_ATTR}]`), (bar) => {
        const style = getComputedStyle(bar);
        return { position: style.position, top: Number.parseFloat(style.top) || 0, height: bar.offsetHeight };
      });
      document.documentElement.style.setProperty(OFFSET_PROPERTY, `${stickyOffset(bars)}px`);
    };
    document.addEventListener("keydown", measure, { capture: true });
    return () => document.removeEventListener("keydown", measure, { capture: true });
  }, []);
};

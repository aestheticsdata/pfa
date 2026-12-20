"use client";

import { FOCUSABLE_SELECTOR, trapTarget } from "@lib/focus";
import { useEffect, useRef } from "react";

import type { RefObject } from "react";

/**
 * Modal focus for a hand-rolled overlay (the mobile drawer): while `active`,
 * the focus moves into `container`, Tab and Shift+Tab cycle inside it, Escape
 * calls `onClose`; once inactive the focus goes back to whatever held it
 * before. Radix overlays do all of this themselves.
 */
export const useFocusTrap = (container: RefObject<HTMLElement | null>, active: boolean, onClose: () => void) => {
  // The latest onClose, without re-running the trap (and re-focusing) when the
  // caller hands a fresh function on each render.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const root = container.current;
    if (!active || !root) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const items = () => Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
    items()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const target = trapTarget(items(), focused, event.shiftKey);
      if (!target) return;
      event.preventDefault();
      target.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (opener?.isConnected) opener.focus();
    };
  }, [container, active]);
};

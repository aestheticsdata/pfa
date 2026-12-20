"use client";

import { useState } from "react";

/**
 * `onCloseAutoFocus` for a Radix dialog opened from state rather than from a
 * `DialogTrigger` — every dialog of the app. Radix hands the focus back to its
 * trigger only, so without one it fell to `<body>` on close and a keyboard user
 * restarted from the top of the page. This remembers what held the focus when
 * the content mounted (the button that opened it) and returns there; the
 * caller's own handler runs first and can still take over with
 * `preventDefault()`.
 */
export const useFocusReturn = (onCloseAutoFocus?: (event: Event) => void) => {
  const [opener] = useState(() => (typeof document === "undefined" ? null : document.activeElement));

  return (event: Event) => {
    onCloseAutoFocus?.(event);
    if (event.defaultPrevented) return;
    // Gone (a menu item whose menu closed) or nothing useful: Radix decides.
    if (!(opener instanceof HTMLElement) || opener === document.body || !opener.isConnected) return;
    event.preventDefault();
    opener.focus();
  };
};

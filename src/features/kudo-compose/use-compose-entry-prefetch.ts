"use client";

import { useEffect } from "react";

/** Put on a control that opens the write-kudo window (the FAB, the Live board's compose pill). */
export const COMPOSE_ENTRY_ATTRIBUTE = "data-compose-entry";
const ENTRY_SELECTOR = `[${COMPOSE_ENTRY_ATTRIBUTE}]`;
const IDLE_TIMEOUT_MS = 300;

/**
 * P14 review W1: the write-kudo chunk (Tiptap and the form) is fetched only once a Sunner points
 * at or focuses a compose entry, at the browser's next idle moment (300 ms at most), so a page view
 * without that intent downloads nothing extra. Compose entries exist only in the signed-in shell.
 * By the time the entry is clicked the chunk is usually in, and the window opens at once.
 */
export function useComposeEntryPrefetch(prefetch: () => void) {
  useEffect(() => {
    let cancelIdle: (() => void) | null = null;
    const onIntent = (event: Event) => {
      if (!(event.target instanceof Element) || !event.target.closest(ENTRY_SELECTOR)) return;
      stopListening();
      if (typeof window.requestIdleCallback === "function") {
        const handle = window.requestIdleCallback(prefetch, { timeout: IDLE_TIMEOUT_MS });
        cancelIdle = () => window.cancelIdleCallback(handle);
      } else {
        const handle = window.setTimeout(prefetch, 1);
        cancelIdle = () => window.clearTimeout(handle);
      }
    };
    const stopListening = () => {
      document.removeEventListener("pointerover", onIntent);
      document.removeEventListener("focusin", onIntent);
    };
    document.addEventListener("pointerover", onIntent, { passive: true });
    document.addEventListener("focusin", onIntent);
    return () => {
      stopListening();
      cancelIdle?.();
    };
  }, [prefetch]);
}

"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { trapTabKey } from "@/features/kudo-compose/dialog-focus-trap";

/** Marks an open date-time picker inside a dialog: Escape closes the picker first (SCR-admin-campaign-form § 4). */
export const PICKER_OPEN_ATTRIBUTE = "data-picker-open";

/**
 * Modal shell of the campaign form and the delete popup: a dimmed page, a centred panel that
 * takes focus (its `[data-autofocus]` element, else itself), keeps Tab inside and closes on
 * Escape unless a picker is open or the dialog is busy (`dismissible` false). The backdrop does
 * not close it, so a stray click never throws away a typed form (FR-403 lists Cancel, close, Esc).
 */
export function CampaignDialogFrame({ role = "dialog", labelledBy, describedBy, dismissible, onDismiss, className, testId, children }: {
  role?: "dialog" | "alertdialog";
  labelledBy: string;
  describedBy?: string;
  dismissible: boolean;
  onDismiss: () => void;
  className: string;
  testId: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = panel.current;
    (root?.querySelector<HTMLElement>("[data-autofocus]") ?? root)?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      if (panel.current?.querySelector(`[${PICKER_OPEN_ATTRIBUTE}]`)) return;
      event.stopPropagation();
      if (dismissible) onDismiss();
      return;
    }
    trapTabKey(event, panel.current);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay" data-testid={`${testId}-backdrop`}>
      <div
        ref={panel}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        data-testid={testId}
        className={`relative outline-none ${className}`}
      >
        {children}
      </div>
    </div>
  );
}

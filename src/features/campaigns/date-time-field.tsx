"use client";

import type { KeyboardEvent } from "react";
import { useDismissablePopover } from "@/components/shell/use-dismissable-popover";
import { CalendarIcon } from "@/features/admin/admin-icons";
import { reportToday } from "@/features/admin/report-dates";
import { useLocale } from "@/i18n/locale-provider";
import { PICKER_OPEN_ATTRIBUTE } from "./campaign-dialog-frame";
import { displayLocalMinute, parseDisplayedMinute } from "./campaign-local-time";
import { DateTimePickerPanel } from "./date-time-picker-panel";

export const FIELD_CLASS =
  "h-12 w-full rounded-panel border bg-white px-4 text-sm text-on-primary placeholder:text-compose-muted focus:outline-2 focus:outline-primary-border disabled:opacity-60";

/**
 * Start or End of the campaign form (E04–E07, FR-203): one field showing "DD/MM/YYYY - HH:mm" in
 * Vietnam time (Figma 832:12113). The admin types it, or opens the picker with the field or the
 * calendar icon. Escape closes the picker before the form (the dialog checks
 * `data-picker-open`); focus goes back to the field.
 */
export function DateTimeField({ id, label, value, onChange, invalid, describedBy, minDay, defaultTime, dialogLabel, disabled }: {
  id: string;
  label: string;
  /** What the field shows (typed text or a picked value). */
  value: string;
  onChange: (text: string) => void;
  invalid: boolean;
  describedBy?: string;
  minDay: string | null;
  defaultTime: string;
  dialogLabel: string;
  disabled: boolean;
}) {
  const { t } = useLocale();
  const { open, setOpen, ref } = useDismissablePopover<HTMLDivElement>();

  function closePicker() {
    setOpen(false);
    ref.current?.querySelector<HTMLElement>("[data-popover-trigger]")?.focus();
  }

  // Escape closes the picker here, not by relying on the popover hook's document listener, and
  // stops there so the form stays open (review W4).
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape" || !open) return;
    event.stopPropagation();
    closePicker();
  }

  return (
    <div ref={ref} className="relative" onKeyDown={onKeyDown} {...(open ? { [PICKER_OPEN_ATTRIBUTE]: "" } : {})}>
      <input
        id={id}
        type="text"
        data-popover-trigger
        autoComplete="off"
        value={value}
        placeholder={label}
        disabled={disabled}
        aria-required="true"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onClick={() => setOpen(true)}
        onChange={(event) => onChange(event.target.value)}
        className={`${FIELD_CLASS} pr-11 ${invalid ? "border-danger" : "border-white"}`}
      />
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${t("campaigns.picker.open")}: ${label}`}
        onClick={() => setOpen(!open)}
        className="absolute right-3 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center text-on-primary"
      >
        <CalendarIcon size={24} />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={dialogLabel}
          data-testid={`${id}-picker`}
          className="absolute left-0 top-full z-40 mt-[18px] rounded-control bg-white shadow-[0_4px_16px_rgb(0_0_0/0.25)] before:absolute before:-top-1.5 before:left-6 before:size-3 before:rotate-45 before:bg-white"
        >
          <DateTimePickerPanel
            local={parseDisplayedMinute(value)}
            today={reportToday()}
            minDay={minDay}
            defaultTime={defaultTime}
            onChange={(local) => onChange(displayLocalMinute(local))}
            onDone={closePicker}
          />
        </div>
      )}
    </div>
  );
}

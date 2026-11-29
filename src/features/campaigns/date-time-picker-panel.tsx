"use client";

import { useEffect, useRef, useState } from "react";
import { DateRangeCalendar } from "@/features/admin/date-range-calendar";
import { monthOf } from "@/features/admin/report-dates";
import { useLocale } from "@/i18n/locale-provider";

const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, m) => String(m).padStart(2, "0"));

/** One scrolling column of the time panel; the chosen value is tinted and scrolled into view. */
function TimeColumn({ label, values, chosen, onPick }: { label: string; values: string[]; chosen: string | null; onPick: (value: string) => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = list.current;
    const picked = root?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (root && picked) root.scrollTop = picked.offsetTop; // only this column scrolls, never the page
  }, [chosen]);
  return (
    <div ref={list} role="group" aria-label={label} className="relative h-[252px] flex-1 overflow-y-auto">
      {values.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === chosen}
          onClick={() => onPick(value)}
          className={`flex h-7 w-full items-center pl-3.5 text-sm ${value === chosen ? "bg-compose font-medium" : "hover:bg-primary-muted"}`}
        >
          {value}
        </button>
      ))}
    </div>
  );
}

/**
 * The date-time picker (Figma "date picker" 1413:9045, "pick date" 2492:9140, "Dropdown chọn
 * thời gian" 860:14284; FR-203): one Monday-first month (shared with the F010 range calendar),
 * Today under it, and hour / minute columns with Ok. Every pick updates the field at once; Ok,
 * Escape or a click outside closes it. `minDay` disables earlier days (an end before the start, E13).
 */
export function DateTimePickerPanel({ local, today, minDay, defaultTime, onChange, onDone }: {
  /** The current value as `YYYY-MM-DDTHH:mm`, or null while the field is empty or unreadable. */
  local: string | null;
  today: string;
  minDay: string | null;
  /** Time given to a day picked while no time is set ("00:00" start, "23:59" end, as designed). */
  defaultTime: string;
  onChange: (local: string) => void;
  onDone: () => void;
}) {
  const { t } = useLocale();
  const day = local?.slice(0, 10) ?? null;
  const time = local?.slice(11, 16) ?? null;
  const fallbackDay = minDay && minDay > today ? minDay : today;
  const [view, setView] = useState(() => monthOf(day ?? fallbackDay));
  const isDayDisabled = minDay ? (d: string) => d < minDay : undefined;

  const pickDay = (next: string) => onChange(`${next}T${time ?? defaultTime}`);
  const pickTime = (hour: string | null, minute: string | null) => {
    const [h, m] = (time ?? defaultTime).split(":");
    onChange(`${day ?? fallbackDay}T${hour ?? h}:${minute ?? m}`);
  };

  return (
    <div className="flex text-on-primary">
      <div className="flex flex-col">
        <DateRangeCalendar
          months={1}
          view={view}
          onViewChange={setView}
          selection={{ start: day, end: day }}
          today={today}
          isDayDisabled={isDayDisabled}
          onPick={pickDay}
        />
        <div className="flex h-11 items-center justify-center border-t border-divider/15">
          <button
            type="button"
            disabled={isDayDisabled?.(today) ?? false}
            onClick={() => {
              setView(monthOf(today));
              pickDay(today);
            }}
            className="rounded-control px-3 py-1 text-sm hover:bg-primary-muted disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("campaigns.picker.today")}
          </button>
        </div>
      </div>
      <div className="flex w-[158px] flex-col border-l border-divider/15">
        <div className="flex h-11 items-center justify-center border-b border-divider/15 text-sm font-semibold" data-testid="picker-time">
          {time ?? "--:--"}
        </div>
        <div className="flex">
          <TimeColumn label={t("campaigns.picker.hour")} values={HOURS} chosen={time?.slice(0, 2) ?? null} onPick={(h) => pickTime(h, null)} />
          <TimeColumn label={t("campaigns.picker.minute")} values={MINUTES} chosen={time?.slice(3, 5) ?? null} onPick={(m) => pickTime(null, m)} />
        </div>
        <div className="mt-auto flex h-11 items-center justify-end border-t border-divider/15 px-3">
          <button type="button" onClick={onDone} className="h-[26px] rounded-control bg-on-primary px-2.5 text-sm text-white hover:opacity-90">
            {t("campaigns.picker.ok")}
          </button>
        </div>
      </div>
    </div>
  );
}

import { REPORT_TIME_ZONE } from "@/features/admin/report-dates";

/**
 * Campaign times are typed and shown in Asia/Ho_Chi_Minh and stored as instants (BR-007, D007).
 * A "local" value is the request format `YYYY-MM-DDTHH:mm` that Go reads in that zone; the list
 * and the form show it as "DD/MM/YYYY - HH:mm" (TIME_DISPLAY_FORMAT).
 */

const PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: REPORT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** The wall clock `YYYY-MM-DDTHH:mm` of an instant in Vietnam, whatever the browser's zone. */
export function localMinuteOf(iso: string): string {
  const p = Object.fromEntries(PARTS.formatToParts(new Date(iso)).map((part) => [part.type, part.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** "DD/MM/YYYY - HH:mm" of a local value. */
export const displayLocalMinute = (local: string) =>
  `${local.slice(8, 10)}/${local.slice(5, 7)}/${local.slice(0, 4)} - ${local.slice(11, 16)}`;

/** A stored instant as the list shows it, e.g. "23/12/2025 - 10:00" (FR-102). */
export const formatCampaignTime = (iso: string) => displayLocalMinute(localMinuteOf(iso));

const DISPLAYED = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*-?\s*(\d{1,2}):(\d{2})\s*$/;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/**
 * A typed "DD/MM/YYYY - HH:mm" (dash and leading zeros optional) as a local value, or null when it
 * is not a real calendar day and 24-hour time (FR-203). Go checks the same again (FR-602).
 */
export function parseDisplayedMinute(text: string): string | null {
  const match = DISPLAYED.exec(text);
  if (!match) return null;
  const [day, month, year, hour, minute] = match.slice(1).map(Number);
  if (year < 1 || month < 1 || month > 12 || hour > 23 || minute > 59) return null;
  const monthDays = month === 2 && isLeap(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > monthDays) return null;
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`;
}

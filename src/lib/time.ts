/**
 * All timestamps are stored in UTC and always displayed in Bhutan time.
 * Bhutan is UTC+6 all year (no daylight saving), which keeps date maths simple.
 */
export const BHUTAN_TZ = "Asia/Thimphu";
const OFFSET_MS = 6 * 60 * 60 * 1000;

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: BHUTAN_TZ,
  day: "numeric",
  month: "short",
  year: "numeric",
});
const timeFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: BHUTAN_TZ,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const weekdayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: BHUTAN_TZ, weekday: "short" });

/** "17 Dec 2026" */
export function formatDate(d: Date): string {
  return dateFmt.format(d);
}

/** "3:30 pm" */
export function formatTime(d: Date): string {
  return timeFmt.format(d).toLowerCase();
}

/** "Thu, 17 Dec 2026, 3:30 pm" */
export function formatDateTime(d: Date): string {
  return `${weekdayFmt.format(d)}, ${formatDate(d)}, ${formatTime(d)}`;
}

/** The Bhutan calendar date of an instant, as "YYYY-MM-DD". */
export function bhutanDateKey(d: Date): string {
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** UTC instants covering one Bhutan calendar day: [start, end). */
export function bhutanDayRange(dateKey: string): { start: Date; end: Date } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) throw new Error(`Invalid date: ${dateKey}`);
  const start = new Date(Date.parse(`${dateKey}T00:00:00Z`) - OFFSET_MS);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

/** Converts a Bhutan local date + time ("2026-12-18", "14:30") to a UTC Date. */
export function fromBhutanLocal(dateKey: string, hhmm: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) {
    throw new Error(`Invalid local date/time: ${dateKey} ${hhmm}`);
  }
  return new Date(Date.parse(`${dateKey}T${hhmm}:00Z`) - OFFSET_MS);
}

/** "HH:MM" in Bhutan time. */
export function bhutanTimeKey(d: Date): string {
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(11, 16);
}

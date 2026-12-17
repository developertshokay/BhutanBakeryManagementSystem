import { bhutanDateKey, bhutanTimeKey, fromBhutanLocal } from "@/lib/time";
import type { BakerySettings, Weekday } from "./types";

const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export const WEEKDAY_LABELS: Record<Weekday, string> = {
  mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday",
};
export const WEEK_ORDER: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export function weekdayOf(dateKey: string): Weekday {
  return WEEKDAYS[new Date(`${dateKey}T00:00:00Z`).getUTCDay()];
}

export function addDaysKey(dateKey: string, days: number) {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export function isOpenNow(s: BakerySettings, now = new Date()) {
  const h = s.hours[weekdayOf(bhutanDateKey(now))];
  const t = bhutanTimeKey(now);
  return !h.closed && t >= h.open && t < h.close;
}

/** Pickup/delivery slots (every 30 min) for a Bhutan date, respecting hours and lead time. */
export function slotsFor(s: BakerySettings, dateKey: string, leadHours: number, now = new Date()): string[] {
  const h = s.hours[weekdayOf(dateKey)];
  if (h.closed) return [];
  const earliest = now.getTime() + leadHours * 3_600_000;
  const out: string[] = [];
  let [hh, mm] = h.open.split(":").map(Number);
  mm = mm < 30 ? 30 : 0;
  if (mm === 0) hh += 1;
  while (`${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}` <= h.close) {
    const t = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    if (fromBhutanLocal(dateKey, t).getTime() >= earliest) out.push(t);
    mm += 30;
    if (mm === 60) {
      mm = 0;
      hh += 1;
    }
  }
  return out;
}

/** "14:30" -> "2:30 pm" */
export function prettyTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** Labels for date chips: Today / Tomorrow / Sat 20 Dec */
export function dayLabel(dateKey: string, todayKey: string) {
  if (dateKey === todayKey) return "Today";
  if (dateKey === addDaysKey(todayKey, 1)) return "Tomorrow";
  const d = new Date(`${dateKey}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

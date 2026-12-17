"use client";

import { useMemo } from "react";
import { bhutanDateKey } from "@/lib/time";
import { cn } from "@/lib/cn";
import type { BakerySettings } from "../types";
import { addDaysKey, dayLabel, prettyTime, slotsFor, weekdayOf } from "../hours";

/** Date chips + time slots, in Bhutan time. */
export function WhenPicker({
  settings,
  minDays = 0,
  leadHours,
  date,
  time,
  onChange,
  error,
}: {
  settings: BakerySettings;
  minDays?: number;
  leadHours: number;
  date: string;
  time: string;
  onChange: (date: string, time: string) => void;
  error?: string;
}) {
  const today = bhutanDateKey(new Date());
  const days = useMemo(() => Array.from({ length: 10 }, (_, i) => addDaysKey(today, i + minDays)), [today, minDays]);
  const slots = date ? slotsFor(settings, date, leadHours) : [];

  return (
    <div className="space-y-3">
      <div className="-mx-1 flex min-w-0 gap-2 overflow-x-auto px-1 pb-1">
        {days.map((d) => {
          const closed = settings.hours[weekdayOf(d)].closed || slotsFor(settings, d, leadHours).length === 0;
          return (
            <button
              type="button"
              key={d}
              disabled={closed}
              onClick={() => onChange(d, "")}
              className={cn(
                "shrink-0 rounded-xl border px-3.5 py-2 text-sm font-medium",
                d === date ? "border-brand bg-brand text-white" : "border-line bg-surface",
                closed && "cursor-not-allowed opacity-40",
              )}
            >
              {dayLabel(d, today)}
              {closed ? <span className="block text-xs font-normal">Unavailable</span> : null}
            </button>
          );
        })}
      </div>
      {date ? (
        slots.length ? (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {slots.map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => onChange(date, t)}
                className={cn(
                  "rounded-lg border py-2 text-sm",
                  t === time ? "border-brand bg-brand-soft font-semibold text-brand-dark" : "border-line bg-surface hover:border-ink/30",
                )}
              >
                {prettyTime(t)}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">No times left on this day.</p>
        )
      ) : (
        <p className="text-sm text-muted">Choose a day to see available times.</p>
      )}
      {error ? <p className="text-sm text-bad">{error}</p> : null}
    </div>
  );
}

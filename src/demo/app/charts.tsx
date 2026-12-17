"use client";

import { useState } from "react";
import { Table2, BarChart3 } from "lucide-react";
import { cn } from "@/lib/cn";

export type Point = { label: string; value: number; detail?: string };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

/**
 * Single-series column chart: thin columns (<=24px) with a 4px rounded top,
 * recessive grid, hover/focus tooltip, and a table view toggle.
 */
export function ColumnChart({
  data,
  format,
  title,
  height = 220,
}: {
  data: Point[];
  format: (v: number) => string;
  title: string;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const ticks = [0, 0.5, 1].map((t) => t * max);
  const labelEvery = Math.ceil(data.length / 6);

  return (
    <figure className="rounded-2xl border border-line bg-surface p-5">
      <div className="mb-4 flex items-center justify-between">
        <figcaption className="font-semibold">{title}</figcaption>
        <button
          onClick={() => setTable((t) => !t)}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted hover:bg-black/5"
          aria-pressed={table}
        >
          {table ? <BarChart3 className="size-3.5" /> : <Table2 className="size-3.5" />}
          {table ? "Chart" : "Table"}
        </button>
      </div>
      {table ? (
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-sm">
            <tbody className="divide-y divide-line">
              {data.map((d) => (
                <tr key={d.label}>
                  <td className="py-1.5 text-muted">{d.label}</td>
                  <td className="py-1.5 text-right tabular-nums">{format(d.value)}</td>
                  {data.some((x) => x.detail) ? <td className="py-1.5 pl-4 text-right text-muted">{d.detail}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-2">
          <div className="relative w-16 shrink-0 text-right text-[11px] text-muted" style={{ height }}>
            {ticks.map((t) => (
              <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - (t / max) * 100}%` }}>
                {format(t).replace("Nu. ", "").replace(".00", "")}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative" style={{ height }}>
              {ticks.map((t) => (
                <div key={t} className="absolute inset-x-0 border-t border-line" style={{ top: `${100 - (t / max) * 100}%` }} />
              ))}
              <div className="absolute inset-0 flex items-end gap-[2px]">
                {data.map((d, i) => (
                  <button
                    key={d.label}
                    className="group relative flex h-full flex-1 items-end justify-center outline-none"
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    aria-label={`${d.label}: ${format(d.value)}${d.detail ? `, ${d.detail}` : ""}`}
                  >
                    <span
                      className={cn("w-full max-w-6 rounded-t bg-brand transition-opacity", hover !== null && hover !== i && "opacity-40")}
                      style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? 2 : 0 }}
                    />
                    {hover === i ? (
                      <span className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-left text-xs text-white shadow-lg" style={{ bottom: `${(d.value / max) * 100}%` }}>
                        <span className="block text-white/70">{d.label}</span>
                        <span className="block font-semibold tabular-nums">{format(d.value)}</span>
                        {d.detail ? <span className="block text-white/70">{d.detail}</span> : null}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-1.5 flex h-4 gap-[2px] text-[10px] text-muted">
              {data.map((d, i) => (
                <span key={d.label} className="relative flex-1">
                  {i % labelEvery === 0 ? (
                    <span
                      className={cn(
                        "absolute top-0 whitespace-nowrap",
                        i === 0 ? "left-0" : i > data.length - 1 - labelEvery / 2 ? "right-0" : "left-1/2 -translate-x-1/2",
                      )}
                    >
                      {d.label}
                    </span>
                  ) : null}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </figure>
  );
}

/** Ranked horizontal bars with the value at the tip. */
export function BarList({ data, format, title }: { data: Point[]; format: (v: number) => string; title: string }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <figure className="rounded-2xl border border-line bg-surface p-5">
      <figcaption className="mb-4 font-semibold">{title}</figcaption>
      {data.length === 0 ? <p className="text-sm text-muted">No data for this period.</p> : null}
      <ul className="space-y-3">
        {data.map((d) => (
          <li key={d.label} title={d.detail ? `${d.label}: ${format(d.value)} · ${d.detail}` : undefined}>
            <div className="mb-1 flex justify-between gap-3 text-sm">
              <span className="truncate">{d.label}</span>
              <span className="shrink-0 tabular-nums text-muted">
                {format(d.value)}
                {d.detail ? <span className="ml-2 hidden sm:inline">{d.detail}</span> : null}
              </span>
            </div>
            <div className="h-2 rounded-full bg-stone-100">
              <div className="h-full rounded-full bg-brand" style={{ width: `${(d.value / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

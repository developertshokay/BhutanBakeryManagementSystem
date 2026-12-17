"use client";

import { useState } from "react";
import { Bike, CakeSlice, ChevronLeft, ChevronRight, ClipboardList, Store } from "lucide-react";
import { useDemo } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { OrderRow } from "@/demo/app/order-bits";
import { TaskItem } from "@/demo/app/task-bits";
import { addDaysKey } from "@/demo/hours";
import { EmptyState, PageHeader, Segmented } from "@/demo/ui";
import { bhutanDateKey } from "@/lib/time";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";

type Filter = "all" | "cakes" | "delivery";
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function CalendarPage() {
  return (
    <RequirePerm permission="orders.view">
      <Calendar />
    </RequirePerm>
  );
}

function Calendar() {
  const { state, me } = useDemo();
  const today = bhutanDateKey(new Date());
  const [month, setMonth] = useState(today.slice(0, 7)); // YYYY-MM
  const [selected, setSelected] = useState(today);
  const [filter, setFilter] = useState<Filter>("all");

  const orders = state.orders.filter(
    (o) =>
      !["cancelled", "rejected"].includes(o.status) &&
      (me.role !== "baker" || o.assignedTo === me.id) &&
      (filter === "all" || (filter === "cakes" ? !!o.cake : o.fulfilment === "delivery")),
  );
  const byDay = new Map<string, typeof orders>();
  for (const o of orders) {
    const k = bhutanDateKey(new Date(o.requiredAt));
    byDay.set(k, [...(byDay.get(k) ?? []), o]);
  }

  // Build a Monday-first grid for the month.
  const first = `${month}-01`;
  const firstDow = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const gridStart = addDaysKey(first, -firstDow);
  const days = Array.from({ length: 42 }, (_, i) => addDaysKey(gridStart, i));
  const monthLabel = new Date(`${first}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const shift = (n: number) => {
    const d = new Date(`${first}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + n);
    setMonth(d.toISOString().slice(0, 7));
  };

  const dayOrders = (byDay.get(selected) ?? []).sort((a, b) => a.requiredAt.localeCompare(b.requiredAt));
  const dayTasks = state.tasks.filter((t) => !t.orderId && bhutanDateKey(new Date(t.dueAt)) === selected && (me.role !== "baker" || t.assignedTo === me.id));

  return (
    <div>
      <PageHeader
        title="Calendar"
        description="Pickups, deliveries and custom cake deadlines at a glance."
        actions={
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All" },
              { value: "cakes", label: "Custom cakes" },
              { value: "delivery", label: "Deliveries" },
            ]}
          />
        }
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
        <section className="rounded-2xl border border-line bg-surface p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">{monthLabel}</h2>
            <div className="flex gap-1">
              <Button size="sm" variant="secondary" onClick={() => shift(-1)} aria-label="Previous month">
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setMonth(today.slice(0, 7));
                  setSelected(today);
                }}
              >
                Today
              </Button>
              <Button size="sm" variant="secondary" onClick={() => shift(1)} aria-label="Next month">
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-7 text-center text-xs font-medium text-muted">
            {DOW.map((d) => (
              <div key={d} className="py-2">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const list = byDay.get(d) ?? [];
              const cakes = list.filter((o) => o.cake).length;
              const inMonth = d.startsWith(month);
              return (
                <button
                  key={d}
                  onClick={() => setSelected(d)}
                  className={cn(
                    "flex min-h-16 flex-col items-start rounded-xl border p-1.5 text-left transition-colors sm:min-h-24 sm:p-2",
                    d === selected ? "border-brand bg-brand-soft" : "border-transparent hover:bg-canvas",
                    !inMonth && "opacity-40",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-6 place-items-center rounded-full text-xs sm:text-sm",
                      d === today ? "bg-brand font-semibold text-white" : "font-medium",
                    )}
                  >
                    {Number(d.slice(8))}
                  </span>
                  {list.length ? (
                    <span className="mt-auto w-full space-y-0.5">
                      <span className="block rounded-md bg-sky-100 px-1 text-[10px] font-medium text-sky-800 sm:text-xs">
                        {list.length} order{list.length > 1 ? "s" : ""}
                      </span>
                      {cakes ? (
                        <span className="hidden rounded-md bg-pink-100 px-1 text-xs font-medium text-pink-800 sm:block">
                          {cakes} custom cake{cakes > 1 ? "s" : ""}
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
            <span className="flex items-center gap-1"><Store className="size-3.5" /> Pickup</span>
            <span className="flex items-center gap-1"><Bike className="size-3.5" /> Delivery</span>
            <span className="flex items-center gap-1"><CakeSlice className="size-3.5" /> Custom cake</span>
          </div>
        </section>

        <section>
          <h2 className="mb-3 font-semibold">
            {new Date(`${selected}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}
          </h2>
          {dayOrders.length === 0 && dayTasks.length === 0 ? (
            <EmptyState title="Nothing scheduled" />
          ) : (
            <div className="space-y-4">
              {dayOrders.length ? (
                <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                  {dayOrders.map((o) => (
                    <OrderRow key={o.id} order={o} showAdvance={false} />
                  ))}
                </div>
              ) : null}
              {dayTasks.length ? (
                <div>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted">
                    <ClipboardList className="size-4" /> Other tasks
                  </h3>
                  <div className="space-y-2">
                    {dayTasks.map((t) => (
                      <TaskItem key={t.id} task={t} compact />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

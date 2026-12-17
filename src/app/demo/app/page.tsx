"use client";

import Link from "@/demo/nav-shim";
import { AlertTriangle, ArrowRight, CakeSlice, CheckCircle2, ClipboardList, PackageOpen, Plus, ReceiptText, Wallet } from "lucide-react";
import { useDemo, useNow } from "@/demo/store";
import { firstName, isActiveOrder, isSale, paymentSummary, staffName } from "@/demo/logic";
import { OrderRow } from "@/demo/app/order-bits";
import { TaskItem } from "@/demo/app/task-bits";
import { EmptyState, Stat } from "@/demo/ui";
import { formatNu } from "@/lib/money";
import { bhutanDateKey, bhutanDayRange } from "@/lib/time";
import { ButtonLink } from "@/components/ui/button";

export default function Today() {
  const { state, me } = useDemo();
  const now = useNow();
  const today = bhutanDateKey(new Date());
  const { start, end } = bhutanDayRange(today);
  const inToday = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= start.getTime() && t < end.getTime();
  };

  const greeting = (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Kuzuzangpo, {firstName(me.name)}</h1>
      <p className="mt-1 text-muted">Here&apos;s what&apos;s happening at {state.settings.name} today.</p>
    </div>
  );

  /* ---------- Baker view: production list ---------- */
  if (me.role === "baker") {
    const mine = state.tasks
      .filter((t) => t.assignedTo === me.id && (t.status !== "completed" || inToday(t.completedAt ?? t.dueAt)))
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    const open = mine.filter((t) => t.status !== "completed");
    return (
      <div>
        {greeting}
        <div className="mb-6 grid grid-cols-3 gap-3">
          <Stat label="To do" value={mine.filter((t) => t.status === "pending").length} />
          <Stat label="In progress" value={mine.filter((t) => t.status === "in_progress").length} />
          <Stat label="Done today" value={mine.filter((t) => t.status === "completed").length} />
        </div>
        <h2 className="mb-3 font-semibold">My production list</h2>
        {open.length === 0 ? (
          <EmptyState icon={<CheckCircle2 className="size-8" />} title="All done!" body="No open tasks assigned to you." />
        ) : (
          <div className="space-y-3">
            {mine.map((t) => (
              <TaskItem key={t.id} task={t} />
            ))}
          </div>
        )}
      </div>
    );
  }

  /* ---------- Owner / manager / cashier ---------- */
  const todaysOrders = state.orders.filter((o) => inToday(o.requiredAt) && !["cancelled", "rejected"].includes(o.status));
  const salesToday = state.payments
    .filter((p) => p.status === "verified" && p.verifiedAt && inToday(p.verifiedAt))
    .reduce((s, p) => s + (p.kind === "refund" ? -p.amount : p.amount), 0);
  const ordersValueToday = todaysOrders.filter(isSale).reduce((s, o) => s + o.total, 0);
  const pending = state.orders.filter((o) => o.status === "pending" && !(o.cake && o.cake.quoteStatus !== "accepted"));
  const cakeRequests = state.orders.filter((o) => o.cake?.quoteStatus === "requested" && o.status === "pending");
  const toVerify = state.payments.filter((p) => p.status === "submitted");
  const lowStock = state.ingredients.filter((i) => i.stock <= i.lowAt);
  const overdue = state.tasks.filter((t) => t.status !== "completed" && new Date(t.dueAt).getTime() < now);
  const outstanding = state.orders
    .filter((o) => isActiveOrder(o) && o.total > 0)
    .reduce((s, o) => s + paymentSummary(o, state.payments).balance, 0);

  const attention = [
    { n: pending.length, label: "orders waiting for confirmation", href: "/demo/app/orders?tab=pending", icon: ReceiptText },
    { n: cakeRequests.length, label: "custom cake requests need a quote", href: "/demo/app/custom-cakes", icon: CakeSlice },
    { n: toVerify.length, label: "payments to verify", href: "/demo/app/payments", icon: Wallet },
    { n: overdue.length, label: "overdue tasks", href: "/demo/app/tasks", icon: ClipboardList },
    { n: lowStock.length, label: "ingredients low on stock", href: "/demo/app/inventory", icon: PackageOpen },
  ].filter((a) => a.n > 0);

  const schedule = todaysOrders.sort((a, b) => a.requiredAt.localeCompare(b.requiredAt));
  const upcoming = state.orders
    .filter((o) => isActiveOrder(o) && new Date(o.requiredAt).getTime() >= end.getTime())
    .sort((a, b) => a.requiredAt.localeCompare(b.requiredAt))
    .slice(0, 5);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        {greeting}
        <ButtonLink href="/demo/app/orders/new" className="mb-6">
          <Plus className="size-4" /> New walk-in order
        </ButtonLink>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Payments received today" value={formatNu(salesToday)} sub="Verified only" />
        <Stat label="Orders due today" value={todaysOrders.length} sub={`${formatNu(ordersValueToday)} total value`} />
        <Stat label="Waiting for confirmation" value={pending.length} />
        <Stat label="Balances to collect" value={formatNu(outstanding)} sub="Open orders" />
      </div>

      {attention.length ? (
        <section className="mt-6 rounded-2xl border border-amber-200 bg-warn-soft/60 p-4">
          <h2 className="mb-2 flex items-center gap-2 font-semibold text-amber-900">
            <AlertTriangle className="size-5" /> Needs your attention
          </h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {attention.map((a) => (
              <li key={a.href}>
                <Link href={a.href} className="flex items-center gap-3 rounded-xl bg-surface px-3 py-2.5 hover:shadow-sm">
                  <a.icon className="size-5 text-amber-700" />
                  <span className="flex-1 text-sm">
                    <strong className="tabular-nums">{a.n}</strong> {a.label}
                  </span>
                  <ArrowRight className="size-4 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Today&apos;s pickups &amp; deliveries</h2>
            <Link href="/demo/app/orders" className="text-sm text-brand hover:underline">
              All orders
            </Link>
          </div>
          {schedule.length ? (
            <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {schedule.map((o) => (
                <OrderRow key={o.id} order={o} />
              ))}
            </div>
          ) : (
            <EmptyState title="No orders due today" />
          )}
        </section>

        <aside className="space-y-6">
          <section>
            <h2 className="mb-3 font-semibold">Coming up</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {upcoming.map((o) => (
                <li key={o.id}>
                  <Link href={`/demo/app/orders/${o.id}`} className="block px-4 py-3 hover:bg-canvas">
                    <p className="flex items-center gap-2 text-sm font-medium">
                      {o.cake ? <CakeSlice className="size-4 text-pink-600" /> : null}
                      {o.customerName}
                    </p>
                    <p className="text-xs text-muted">
                      {new Date(o.requiredAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Thimphu" })} ·{" "}
                      {o.orderNo} · {staffName(state, o.assignedTo)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Production today</h2>
              <Link href="/demo/app/tasks" className="text-sm text-brand hover:underline">
                Tasks
              </Link>
            </div>
            <div className="space-y-2">
              {state.tasks
                .filter((t) => t.status !== "completed" && (inToday(t.dueAt) || new Date(t.dueAt) < start))
                .slice(0, 4)
                .map((t) => (
                  <TaskItem key={t.id} task={t} compact />
                ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

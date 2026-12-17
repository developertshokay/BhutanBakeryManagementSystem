"use client";

import Link from "@/demo/nav-shim";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { useDemo, useNow } from "@/demo/store";
import { BarList, ColumnChart } from "@/demo/app/charts";
import { PageHeader, Stat } from "@/demo/ui";
import { formatNu } from "@/lib/money";

export default function AdminOverview() {
  const { state } = useDemo();
  const now = useNow();
  const { bakeries, plans, tickets, invoices } = state.platform;
  const price = (planId: string) => plans.find((p) => p.id === planId)?.priceMonthly ?? 0;
  const active = bakeries.filter((b) => b.status === "active");
  const mrr = active.reduce((s, b) => s + price(b.planId), 0);
  const soon = now + 14 * 86_400_000;
  const expiring = active.filter((b) => new Date(b.expiresAt).getTime() < soon);
  const pending = bakeries.filter((b) => b.status === "pending");
  const urgentTickets = tickets.filter((t) => t.status !== "resolved" && t.priority === "high");
  const overdue = invoices.filter((i) => i.status !== "paid");

  // signups per month (last 8 months)
  const months: { key: string; label: string }[] = [];
  for (let i = 7; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - i);
    months.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) });
  }
  const signups = months.map((m) => ({ label: m.label, value: bakeries.filter((b) => b.joinedAt.startsWith(m.key)).length }));
  const byDz = new Map<string, number>();
  bakeries.filter((b) => b.status !== "deactivated").forEach((b) => byDz.set(b.dzongkhag, (byDz.get(b.dzongkhag) ?? 0) + 1));
  const dz = [...byDz.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));
  const top = [...active].sort((a, b) => b.orders30d - a.orders30d).slice(0, 6).map((b) => ({ label: b.name, value: b.orders30d, detail: formatNu(b.revenue30d) }));

  const attention = [
    { n: pending.length, label: "bakeries waiting for activation", href: "/demo/admin/bakeries" },
    { n: expiring.length, label: "subscriptions expire within 14 days", href: "/demo/admin/subscriptions" },
    { n: overdue.length, label: "unpaid subscription invoices", href: "/demo/admin/subscriptions" },
    { n: urgentTickets.length, label: "high-priority support requests", href: "/demo/admin/support" },
  ].filter((a) => a.n);

  return (
    <div>
      <PageHeader title="Platform overview" description="All bakeries on the platform across Bhutan." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Registered bakeries" value={bakeries.length} sub={`${active.length} active · ${pending.length} pending`} />
        <Stat label="Monthly recurring revenue" value={formatNu(mrr)} sub="Active subscriptions" />
        <Stat label="Orders on platform (30 days)" value={active.reduce((s, b) => s + b.orders30d, 0).toLocaleString("en-IN")} />
        <Stat label="Value ordered (30 days)" value={formatNu(active.reduce((s, b) => s + b.revenue30d, 0))} sub="Through bakery pages" />
      </div>

      {attention.length ? (
        <section className="mt-6 rounded-2xl border border-amber-200 bg-warn-soft/60 p-4">
          <h2 className="mb-2 flex items-center gap-2 font-semibold text-amber-900">
            <AlertTriangle className="size-5" /> Needs attention
          </h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {attention.map((a) => (
              <li key={a.label}>
                <Link href={a.href} className="flex items-center justify-between rounded-xl bg-surface px-3 py-2.5 text-sm hover:shadow-sm">
                  <span>
                    <strong>{a.n}</strong> {a.label}
                  </span>
                  <ArrowRight className="size-4 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <ColumnChart title="New bakeries per month" data={signups} format={(v) => String(v)} height={180} />
        <BarList title="Bakeries by Dzongkhag" data={dz} format={(v) => String(v)} />
      </div>
      <div className="mt-6">
        <BarList title="Most active bakeries (orders, 30 days)" data={top} format={(v) => `${v} orders`} />
      </div>
    </div>
  );
}

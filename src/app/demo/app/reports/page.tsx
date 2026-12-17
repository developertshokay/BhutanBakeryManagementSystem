"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { useDemo } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { BarList, ColumnChart, type Point } from "@/demo/app/charts";
import { isActiveOrder, isSale, paymentSummary } from "@/demo/logic";
import { addDaysKey } from "@/demo/hours";
import { PageHeader, Segmented, Stat } from "@/demo/ui";
import { formatNu } from "@/lib/money";
import { bhutanDateKey } from "@/lib/time";
import { Button } from "@/components/ui/button";

type Range = "7d" | "30d" | "8w" | "months";

export default function ReportsPage() {
  return (
    <RequirePerm permission="reports.view">
      <Reports />
    </RequirePerm>
  );
}

const shortDate = (k: string) => new Date(`${k}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function Reports() {
  const { state } = useDemo();
  const [range, setRange] = useState<Range>("30d");
  const today = bhutanDateKey(new Date());

  const r = useMemo(() => {
    const days = range === "7d" ? 7 : range === "30d" ? 30 : range === "8w" ? 56 : 90;
    const fromKey = addDaysKey(today, -days + 1);
    const inRange = (iso: string) => {
      const k = bhutanDateKey(new Date(iso));
      return k >= fromKey && k <= today;
    };
    const orders = state.orders.filter((o) => inRange(o.requiredAt));
    const sales = orders.filter((o) => isSale(o) && o.status === "completed");

    // buckets
    const bucketOf = (k: string) =>
      range === "8w" ? addDaysKey(fromKey, Math.floor((Date.parse(k) - Date.parse(fromKey)) / (7 * 86_400_000)) * 7) : range === "months" ? k.slice(0, 7) : k;
    const keys: string[] = [];
    if (range === "months") {
      for (let i = 0; i < days; i++) {
        const m = addDaysKey(fromKey, i).slice(0, 7);
        if (!keys.includes(m)) keys.push(m);
      }
    } else {
      for (let i = 0; i < days; i += range === "8w" ? 7 : 1) keys.push(addDaysKey(fromKey, i));
    }
    const totals = new Map(keys.map((k) => [k, { v: 0, n: 0 }]));
    for (const o of sales) {
      const b = totals.get(bucketOf(bhutanDateKey(new Date(o.requiredAt))));
      if (b) {
        b.v += o.total;
        b.n += 1;
      }
    }
    const series: Point[] = keys.map((k) => ({
      label: range === "months" ? new Date(`${k}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }) : range === "8w" ? `Week of ${shortDate(k)}` : shortDate(k),
      value: totals.get(k)!.v,
      detail: `${totals.get(k)!.n} orders`,
    }));

    // best sellers
    const prod = new Map<string, { qty: number; rev: number }>();
    for (const o of sales)
      for (const it of o.items) {
        const name = it.productId ? it.name : "Custom cakes";
        const p = prod.get(name) ?? { qty: 0, rev: 0 };
        p.qty += it.qty;
        p.rev += it.unitPrice * it.qty;
        prod.set(name, p);
      }
    const best = [...prod.entries()].sort((a, b) => b[1].rev - a[1].rev).slice(0, 8).map(([label, v]) => ({ label, value: v.rev, detail: `${v.qty} sold` }));

    // payments
    const pays = state.payments.filter((p) => p.status === "verified" && inRange(p.verifiedAt ?? p.createdAt));
    const qr = pays.filter((p) => p.kind === "payment" && p.method === "qr_transfer").reduce((s, p) => s + p.amount, 0);
    const cash = pays.filter((p) => p.kind === "payment" && p.method === "cash").reduce((s, p) => s + p.amount, 0);
    const refunds = pays.filter((p) => p.kind === "refund").reduce((s, p) => s + p.amount, 0);

    // inventory usage
    const use = new Map<string, number>();
    state.stockMoves.filter((m) => m.type !== "purchase" && inRange(m.at)).forEach((m) => use.set(m.ingredientId, (use.get(m.ingredientId) ?? 0) - m.qty));
    const usage = [...use.entries()]
      .map(([id, qty]) => {
        const ing = state.ingredients.find((i) => i.id === id)!;
        return { label: ing.name, value: Math.round(qty * ing.costPerUnit), detail: `${Math.round(qty * 10) / 10} ${ing.unit}` };
      })
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    // staff
    const staff = state.staff
      .map((s) => {
        const ts = state.tasks.filter((t) => t.assignedTo === s.id && inRange(t.dueAt));
        const done = ts.filter((t) => t.status === "completed");
        const onTime = done.filter((t) => t.completedAt && t.completedAt <= t.dueAt).length;
        return { s, total: ts.length, done: done.length, onTime, overdue: ts.filter((t) => t.status !== "completed" && new Date(t.dueAt).getTime() < Date.now()).length };
      })
      .filter((x) => x.total);

    const revenue = sales.reduce((s, o) => s + o.total, 0);
    return {
      series,
      best,
      usage,
      staff,
      revenue,
      count: sales.length,
      avg: sales.length ? Math.round(revenue / sales.length) : 0,
      cancelled: orders.filter((o) => o.status === "cancelled" || o.status === "rejected").length,
      pending: state.orders.filter((o) => o.status === "pending").length,
      outstanding: state.orders.filter((o) => isActiveOrder(o) && o.total > 0).reduce((s, o) => s + paymentSummary(o, state.payments).balance, 0),
      qr,
      cash,
      refunds,
      cakes: sales.filter((o) => o.cake).length,
      delivery: sales.filter((o) => o.fulfilment === "delivery").length,
    };
  }, [state, range, today]);

  function exportCsv() {
    const rows = [["Period", "Sales (Nu.)", "Orders"], ...r.series.map((p) => [p.label, (p.value / 100).toFixed(2), p.detail?.split(" ")[0] ?? ""])];
    const blob = new Blob([rows.map((x) => x.join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `sales-${range}.csv`;
    a.click();
  }

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Sales count completed orders. Payments count only money your staff verified."
        actions={
          <>
            <Segmented
              value={range}
              onChange={setRange}
              options={[
                { value: "7d", label: "7 days" },
                { value: "30d", label: "30 days" },
                { value: "8w", label: "8 weeks" },
                { value: "months", label: "Monthly" },
              ]}
            />
            <Button variant="secondary" onClick={exportCsv}>
              <Download className="size-4" /> Export CSV
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sales" value={formatNu(r.revenue)} sub={`${r.count} completed orders`} />
        <Stat label="Average order" value={formatNu(r.avg)} />
        <Stat label="Custom cakes" value={r.cakes} sub={`${r.delivery} deliveries`} />
        <Stat label="Cancelled / rejected" value={r.cancelled} sub={`${r.pending} pending now`} />
      </div>

      <div className="mt-6">
        <ColumnChart title="Sales over time" data={r.series} format={formatNu} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BarList title="Best-selling products (by sales)" data={r.best} format={formatNu} />
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="mb-4 font-semibold">Payment summary</h2>
          <dl className="space-y-3 text-sm">
            {[
              ["QR / bank transfers (verified)", r.qr],
              ["Cash", r.cash],
              ["Refunds", -r.refunds],
            ].map(([k, v]) => (
              <div key={k as string} className="flex justify-between border-b border-line pb-2">
                <dt className="text-muted">{k}</dt>
                <dd className="tabular-nums font-medium">{formatNu(v as number)}</dd>
              </div>
            ))}
            <div className="flex justify-between pt-1 text-base">
              <dt className="font-semibold">Net received</dt>
              <dd className="tabular-nums font-semibold">{formatNu(r.qr + r.cash - r.refunds)}</dd>
            </div>
            <div className="flex justify-between rounded-xl bg-red-50 px-3 py-2">
              <dt className="text-red-800">Outstanding customer balances</dt>
              <dd className="tabular-nums font-semibold text-red-800">{formatNu(r.outstanding)}</dd>
            </div>
          </dl>
        </section>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BarList title="Ingredient usage (cost)" data={r.usage} format={formatNu} />
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="mb-4 font-semibold">Staff task performance</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-muted">
              <tr>
                <th className="pb-2 font-medium">Staff</th>
                <th className="pb-2 text-right font-medium">Tasks</th>
                <th className="pb-2 text-right font-medium">Done</th>
                <th className="pb-2 text-right font-medium">On time</th>
                <th className="pb-2 text-right font-medium">Overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {r.staff.map((x) => (
                <tr key={x.s.id}>
                  <td className="py-2">{x.s.name}</td>
                  <td className="py-2 text-right tabular-nums">{x.total}</td>
                  <td className="py-2 text-right tabular-nums">{x.done}</td>
                  <td className="py-2 text-right tabular-nums">{x.done ? `${Math.round((x.onTime / x.done) * 100)}%` : "—"}</td>
                  <td className={`py-2 text-right tabular-nums ${x.overdue ? "font-semibold text-bad" : ""}`}>{x.overdue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}

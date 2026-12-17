"use client";

import Link from "@/demo/nav-shim";
import { useState } from "react";
import { ChevronRight, Repeat, Search } from "lucide-react";
import { useDemo } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { customerStats } from "@/demo/app/customer-stats";
import { Avatar, PageHeader, Stat, Tag } from "@/demo/ui";
import { formatNu } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { formatBhutanPhone } from "@/lib/phone";
import { Input, Select } from "@/components/ui/form";

export default function CustomersPage() {
  return (
    <RequirePerm permission="customers.view">
      <Customers />
    </RequirePerm>
  );
}

function Customers() {
  const { state } = useDemo();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"spent" | "orders" | "recent" | "name">("spent");
  const stats = customerStats(state);
  const term = q.trim().toLowerCase();
  const rows = state.customers
    .filter((c) => c.phone !== "+97500000000")
    .map((c) => ({ c, s: stats.get(c.id) ?? { orders: 0, spent: 0, balance: 0, last: undefined } }))
    .filter(({ c }) => !term || c.name.toLowerCase().includes(term) || c.phone.includes(term.replace(/\s/g, "")))
    .sort((a, b) =>
      sort === "spent" ? b.s.spent - a.s.spent : sort === "orders" ? b.s.orders - a.s.orders : sort === "recent" ? (b.s.last ?? "").localeCompare(a.s.last ?? "") : a.c.name.localeCompare(b.c.name),
    );
  const repeat = rows.filter((r) => r.s.orders >= 2).length;

  return (
    <div>
      <PageHeader title="Customers" description="Everyone who has ordered from you, identified by phone number." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Customers" value={rows.length} />
        <Stat label="Repeat customers" value={repeat} sub={`${Math.round((repeat / Math.max(rows.length, 1)) * 100)}% come back`} />
        <Stat label="Average spend" value={formatNu(Math.round(rows.reduce((s, r) => s + r.s.spent, 0) / Math.max(rows.length, 1)))} />
        <Stat label="Owed by customers" value={formatNu(rows.reduce((s, r) => s + r.s.balance, 0))} />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or phone" className="pl-9" />
        </div>
        <Select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="w-auto">
          <option value="spent">Top spenders</option>
          <option value="orders">Most orders</option>
          <option value="recent">Most recent</option>
          <option value="name">Name A–Z</option>
        </Select>
      </div>
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {rows.map(({ c, s }) => (
          <Link key={c.id} href={`/demo/app/customers/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas">
            <Avatar name={c.name} className="size-10" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {c.name}
                {s.orders >= 5 ? <Tag tone="brand">Regular</Tag> : s.orders >= 2 ? (
                  <Tag tone="ok">
                    <Repeat className="size-3" /> Repeat
                  </Tag>
                ) : null}
              </p>
              <p className="text-sm text-muted">
                {formatBhutanPhone(c.phone)} {s.last ? `· last order ${formatDate(new Date(s.last))}` : ""}
              </p>
            </div>
            <div className="text-right">
              <p className="font-semibold tabular-nums">{formatNu(s.spent)}</p>
              <p className="text-xs text-muted">{s.orders} orders</p>
            </div>
            <ChevronRight className="size-4 text-muted" />
          </Link>
        ))}
      </div>
    </div>
  );
}

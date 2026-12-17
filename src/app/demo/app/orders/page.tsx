"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Plus, ReceiptText, Search } from "lucide-react";
import { useDemo } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { OrderRow } from "@/demo/app/order-bits";
import { EmptyState, PageHeader, Segmented } from "@/demo/ui";
import type { Order } from "@/demo/types";
import { can } from "@/lib/permissions";
import { bhutanDateKey, bhutanDayRange } from "@/lib/time";
import { ButtonLink } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";

type Tab = "active" | "pending" | "today" | "upcoming" | "completed" | "cancelled";

export default function OrdersPage() {
  return (
    <RequirePerm permission="orders.view">
      <Suspense>
        <Orders />
      </Suspense>
    </RequirePerm>
  );
}

function Orders() {
  const { state, me } = useDemo();
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab) || "active");
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [fulfil, setFulfil] = useState("all");

  const { start, end } = bhutanDayRange(bhutanDateKey(new Date()));
  const groups = useMemo(() => {
    const awaitingQuote = (o: Order) => o.cake && o.status === "pending" && o.cake.quoteStatus !== "accepted";
    const visible = state.orders.filter((o) => me.role !== "baker" || o.assignedTo === me.id);
    const g: Record<Tab, Order[]> = {
      active: visible.filter((o) => ["pending", "confirmed", "preparing", "ready"].includes(o.status) && !awaitingQuote(o)),
      pending: visible.filter((o) => o.status === "pending" && !awaitingQuote(o)),
      today: visible.filter((o) => new Date(o.requiredAt) >= start && new Date(o.requiredAt) < end),
      upcoming: visible.filter((o) => new Date(o.requiredAt) >= end && !["cancelled", "rejected"].includes(o.status)),
      completed: visible.filter((o) => o.status === "completed"),
      cancelled: visible.filter((o) => o.status === "cancelled" || o.status === "rejected"),
    };
    return g;
  }, [state.orders, me, start, end]);

  const term = q.trim().toLowerCase();
  const list = groups[tab]
    .filter((o) => type === "all" || o.type === type)
    .filter((o) => fulfil === "all" || o.fulfilment === fulfil)
    .filter(
      (o) =>
        !term ||
        o.orderNo.toLowerCase().includes(term) ||
        o.customerName.toLowerCase().includes(term) ||
        o.phone.includes(term.replace(/\s/g, "")),
    )
    .sort((a, b) =>
      tab === "completed" || tab === "cancelled" ? b.requiredAt.localeCompare(a.requiredAt) : a.requiredAt.localeCompare(b.requiredAt),
    )
    .slice(0, 100);

  return (
    <div>
      <PageHeader
        title="Orders"
        description="Tap an order to see details, take payment and update its status."
        actions={
          can(me.role, "orders.manage") ? (
            <ButtonLink href="/demo/app/orders/new">
              <Plus className="size-4" /> Walk-in order
            </ButtonLink>
          ) : null
        }
      />

      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-4"
        options={[
          { value: "active", label: "Active", count: groups.active.length },
          { value: "pending", label: "To confirm", count: groups.pending.length },
          { value: "today", label: "Due today", count: groups.today.length },
          { value: "upcoming", label: "Upcoming", count: groups.upcoming.length },
          { value: "completed", label: "Completed" },
          { value: "cancelled", label: "Cancelled" },
        ]}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search order no., name or phone" className="pl-9" />
        </div>
        <Select value={type} onChange={(e) => setType(e.target.value)} className="w-auto">
          <option value="all">All types</option>
          <option value="standard">Standard</option>
          <option value="custom_cake">Custom cakes</option>
        </Select>
        <Select value={fulfil} onChange={(e) => setFulfil(e.target.value)} className="w-auto">
          <option value="all">Pickup &amp; delivery</option>
          <option value="pickup">Pickup</option>
          <option value="delivery">Delivery</option>
        </Select>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={<ReceiptText className="size-8" />} title="No orders match" />
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {list.map((o) => (
            <OrderRow key={o.id} order={o} showAdvance={can(me.role, "orders.manage")} />
          ))}
        </div>
      )}
    </div>
  );
}

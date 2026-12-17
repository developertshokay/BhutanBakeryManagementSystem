"use client";

import Link from "@/demo/nav-shim";
import { Bike, CakeSlice, ChevronRight, Store } from "lucide-react";
import type { OrderStatus } from "@/lib/demo-enums";
import { formatNu } from "@/lib/money";
import { formatDateTime, formatTime, bhutanDateKey } from "@/lib/time";
import { cn } from "@/lib/cn";
import { useDemo, useNow } from "../store";
import { paymentSummary, staffName } from "../logic";
import { PaymentBadge, QuoteBadge, StatusBadge, toast } from "../ui";
import type { Order } from "../types";

/** The main "next step" button for an order. */
export function nextAction(o: Order): { to: OrderStatus; label: string } | null {
  if (o.cake && o.status === "pending" && o.cake.quoteStatus !== "accepted") return null;
  switch (o.status) {
    case "pending":
      return { to: "confirmed", label: "Confirm" };
    case "confirmed":
      return { to: "preparing", label: "Start preparing" };
    case "preparing":
      return { to: "ready", label: o.fulfilment === "pickup" ? "Mark ready" : "Out for delivery" };
    case "ready":
      return { to: "completed", label: o.fulfilment === "pickup" ? "Collected" : "Delivered" };
    default:
      return null;
  }
}

export function AdvanceButton({ order, className }: { order: Order; className?: string }) {
  const { setOrderStatus } = useDemo();
  const a = nextAction(order);
  if (!a) return null;
  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setOrderStatus(order.id, a.to);
        toast(`${order.orderNo}: ${a.label}`);
      }}
      className={cn("h-9 shrink-0 rounded-xl bg-brand px-3 text-sm font-medium text-white hover:bg-brand-dark", className)}
    >
      {a.label}
    </button>
  );
}

export function whenText(iso: string) {
  const d = new Date(iso);
  const today = bhutanDateKey(new Date());
  const key = bhutanDateKey(d);
  if (key === today) return `Today ${formatTime(d)}`;
  if (key === bhutanDateKey(new Date(Date.now() + 86_400_000))) return `Tomorrow ${formatTime(d)}`;
  return formatDateTime(d);
}

export function OrderRow({ order, showAdvance = true }: { order: Order; showAdvance?: boolean }) {
  const { state } = useDemo();
  const now = useNow();
  const pay = paymentSummary(order, state.payments);
  const late = !["completed", "cancelled", "rejected"].includes(order.status) && new Date(order.requiredAt).getTime() < now;
  return (
    <Link href={`/demo/app/orders/${order.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-canvas">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", order.cake ? "bg-pink-50 text-pink-700" : "bg-canvas text-muted")}>
        {order.cake ? <CakeSlice className="size-5" /> : order.fulfilment === "delivery" ? <Bike className="size-5" /> : <Store className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono text-sm font-semibold">{order.orderNo}</span>
          <span className="truncate text-sm">{order.customerName}</span>
        </div>
        <p className={cn("truncate text-xs", late ? "font-medium text-bad" : "text-muted")}>
          {late ? "Late · " : ""}
          {whenText(order.requiredAt)} · {order.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <StatusBadge status={order.status} />
          {order.cake && order.status === "pending" ? <QuoteBadge status={order.cake.quoteStatus} /> : null}
          {order.total > 0 ? <PaymentBadge status={pay.status} /> : null}
        </div>
      </div>
      <div className="hidden text-right sm:block">
        <p className="text-sm font-semibold tabular-nums">{order.total ? formatNu(order.total) : "—"}</p>
        <p className="text-xs text-muted">{staffName(state, order.assignedTo)}</p>
      </div>
      {showAdvance ? <AdvanceButton order={order} className="hidden md:inline-flex md:items-center" /> : null}
      <ChevronRight className="size-4 shrink-0 text-muted" />
    </Link>
  );
}

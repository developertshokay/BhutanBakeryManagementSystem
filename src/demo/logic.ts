import type { PaymentStatus } from "@/lib/demo-enums";
import type { DemoState, Order, Payment } from "./types";

/** Same rule as the database trigger: only VERIFIED payments count. */
export function paymentSummary(order: Order, payments: Payment[]) {
  const mine = payments.filter((p) => p.orderId === order.id);
  const paid = mine.filter((p) => p.status === "verified" && p.kind === "payment").reduce((s, p) => s + p.amount, 0);
  const refunded = mine.filter((p) => p.status === "verified" && p.kind === "refund").reduce((s, p) => s + p.amount, 0);
  const submitted = mine.some((p) => p.status === "submitted" && p.kind === "payment");
  const net = paid - refunded;
  let status: PaymentStatus = "unpaid";
  if (refunded > 0 && net <= 0) status = "refunded";
  else if (order.total > 0 && net >= order.total) status = "paid";
  else if (net > 0) status = "partially_paid";
  else if (submitted) status = "submitted";
  return { status, paid: net, balance: Math.max(order.total - net, 0), pending: mine.filter((p) => p.status === "submitted"), all: mine };
}

export function staffName(state: DemoState, id?: string) {
  if (!id) return "Unassigned";
  return state.staff.find((s) => s.id === id)?.name ?? "Unknown";
}

export function firstName(name: string) {
  return name.split(" ")[0];
}

export function initials(name: string) {
  return name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function isActiveOrder(o: Order) {
  return !["completed", "cancelled", "rejected"].includes(o.status);
}

export function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Orders that count as sales (not cancelled/rejected and not unquoted cake requests). */
export function isSale(o: Order) {
  return !["cancelled", "rejected"].includes(o.status) && o.total > 0;
}

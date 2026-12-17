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

/**
 * A new random id (UUID v4). The database uses these ids as-is for records created in the browser.
 * `crypto.randomUUID` only exists on https/localhost, so fall back to getRandomValues elsewhere.
 */
export function uid(_prefix?: string): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Orders that count as sales (not cancelled/rejected and not unquoted cake requests). */
export function isSale(o: Order) {
  return !["cancelled", "rejected"].includes(o.status) && o.total > 0;
}

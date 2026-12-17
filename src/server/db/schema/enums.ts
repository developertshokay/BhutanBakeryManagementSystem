import { pgEnum } from "drizzle-orm/pg-core";
import { DZONGKHAGS } from "../../../lib/constants";

export { DZONGKHAGS, type Dzongkhag } from "../../../lib/constants";

export const dzongkhagEnum = pgEnum("dzongkhag", DZONGKHAGS);

export const bakeryStatusEnum = pgEnum("bakery_status", [
  "pending", // registered, awaiting platform approval
  "active",
  "suspended", // temporarily blocked (e.g. unpaid subscription)
  "deactivated", // closed account
]);

export const ROLES = ["owner", "manager", "cashier", "baker"] as const;
export type Role = (typeof ROLES)[number];
export const roleEnum = pgEnum("staff_role", ROLES);

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "completed",
  "cancelled",
  "rejected",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const orderStatusEnum = pgEnum("order_status", ORDER_STATUSES);

export const PAYMENT_STATUSES = [
  "unpaid",
  "submitted", // customer says they paid; NOT yet verified by staff
  "partially_paid",
  "paid",
  "refunded",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const paymentStatusEnum = pgEnum("payment_status", PAYMENT_STATUSES);

export const orderTypeEnum = pgEnum("order_type", ["standard", "custom_cake"]);
export const fulfilmentEnum = pgEnum("fulfilment", ["pickup", "delivery"]);

export const QUOTE_STATUSES = [
  "requested", // customer submitted the request
  "quoted", // bakery sent a price
  "accepted", // customer accepted the quote
  "declined", // customer declined the quote
  "rejected", // bakery cannot make it
  "expired",
] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];
export const quoteStatusEnum = pgEnum("quote_status", QUOTE_STATUSES);

export const paymentMethodEnum = pgEnum("payment_method", ["qr_transfer", "cash"]);
export const paymentKindEnum = pgEnum("payment_kind", ["payment", "refund"]);
export const paymentRecordStatusEnum = pgEnum("payment_record_status", [
  "submitted",
  "verified",
  "rejected",
]);

export const taskStatusEnum = pgEnum("task_status", ["pending", "in_progress", "completed"]);
export const taskPriorityEnum = pgEnum("task_priority", ["low", "normal", "high", "urgent"]);
export const taskSourceEnum = pgEnum("task_source", ["manual", "order"]);

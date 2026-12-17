// Client-safe copies of the database enum types (no Drizzle import).
export type Role = "owner" | "manager" | "cashier" | "baker";
export type OrderStatus = "pending" | "confirmed" | "preparing" | "ready" | "completed" | "cancelled" | "rejected";
export type PaymentStatus = "unpaid" | "submitted" | "partially_paid" | "paid" | "refunded";
export type QuoteStatus = "requested" | "quoted" | "accepted" | "declined" | "rejected" | "expired";

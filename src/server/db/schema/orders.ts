import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  fulfilmentEnum,
  orderStatusEnum,
  orderTypeEnum,
  paymentKindEnum,
  paymentMethodEnum,
  paymentRecordStatusEnum,
  paymentStatusEnum,
  quoteStatusEnum,
  taskPriorityEnum,
  taskSourceEnum,
  taskStatusEnum,
} from "./enums";
import { bakeries, branches, timestamps, users } from "./platform";
import { productVariants, products } from "./catalog";

/* ------------------------------------------------------------------ */
/* Customers (per bakery, identified by phone; no login)                */
/* ------------------------------------------------------------------ */

export const customers = pgTable(
  "customers",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    name: text().notNull(),
    phone: text().notNull(),
    notes: text(),
    preferences: text(),
    ...timestamps,
  },
  (t) => [uniqueIndex("customers_bakery_phone_uq").on(t.bakeryId, t.phone)],
);

/* ------------------------------------------------------------------ */
/* Orders                                                               */
/* ------------------------------------------------------------------ */

export const orders = pgTable(
  "orders",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    branchId: uuid().references(() => branches.id, { onDelete: "set null" }),
    /** Human order number, unique per bakery, e.g. SWC-00042 */
    orderNo: text().notNull(),
    /** Unguessable token for the customer's private status link. */
    publicToken: text().notNull(),
    customerId: uuid()
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    /** Snapshot of contact details at the time of ordering. */
    customerName: text().notNull(),
    customerPhone: text().notNull(),
    type: orderTypeEnum().default("standard").notNull(),
    fulfilment: fulfilmentEnum().default("pickup").notNull(),
    deliveryAddress: text(),
    /** When the customer wants to collect / receive the order. */
    requiredAt: timestamp({ withTimezone: true }).notNull(),
    status: orderStatusEnum().default("pending").notNull(),
    /** All money in chhetrum (Nu. 1 = 100). */
    subtotal: integer().default(0).notNull(),
    deliveryFee: integer().default(0).notNull(),
    discount: integer().default(0).notNull(),
    total: integer().default(0).notNull(),
    /**
     * Net VERIFIED payments minus verified refunds.
     * Maintained ONLY by the database trigger `recompute_order_payment`;
     * the application role is not allowed to write this column.
     */
    amountPaid: integer().default(0).notNull(),
    /** Derived by the same trigger. Never set directly. */
    paymentStatus: paymentStatusEnum().default("unpaid").notNull(),
    assignedTo: uuid().references(() => users.id, { onDelete: "set null" }),
    /** Instructions from the customer. */
    instructions: text(),
    /** Staff-only notes. */
    internalNotes: text(),
    cancelReason: text(),
    /** Ingredients for this order have been taken out of stock (on completion). */
    stockDeducted: boolean().default(false).notNull(),
    confirmedAt: timestamp({ withTimezone: true }),
    completedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("orders_bakery_order_no_uq").on(t.bakeryId, t.orderNo),
    uniqueIndex("orders_public_token_uq").on(t.publicToken),
    index("orders_bakery_status_idx").on(t.bakeryId, t.status),
    index("orders_bakery_required_idx").on(t.bakeryId, t.requiredAt),
    index("orders_customer_idx").on(t.customerId),
    check(
      "orders_money_nonneg",
      sql`${t.subtotal} >= 0 AND ${t.deliveryFee} >= 0 AND ${t.discount} >= 0 AND ${t.total} >= 0`,
    ),
    check(
      "orders_delivery_address",
      sql`${t.fulfilment} = 'pickup' OR ${t.deliveryAddress} IS NOT NULL`,
    ),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid().references(() => products.id, { onDelete: "set null" }),
    variantId: uuid().references(() => productVariants.id, { onDelete: "set null" }),
    /** Snapshots, so later menu edits never change past orders. */
    name: text().notNull(),
    variantName: text(),
    unitPrice: integer().notNull(),
    quantity: integer().notNull(),
    lineTotal: integer().notNull(),
    notes: text(),
  },
  (t) => [
    index("order_items_order_idx").on(t.orderId),
    check("order_items_qty_pos", sql`${t.quantity} > 0`),
    check("order_items_line_total", sql`${t.lineTotal} = ${t.unitPrice} * ${t.quantity}`),
  ],
);

export const orderStatusHistory = pgTable(
  "order_status_history",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    fromStatus: orderStatusEnum(),
    toStatus: orderStatusEnum().notNull(),
    /** null = change made by the customer / system */
    changedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    note: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("order_status_history_order_idx").on(t.orderId)],
);

/* ------------------------------------------------------------------ */
/* Custom cakes                                                         */
/* ------------------------------------------------------------------ */

export const customCakeRequests = pgTable(
  "custom_cake_requests",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    cakeType: text().notNull(), // e.g. "Fresh cream", "Fondant"
    flavour: text().notNull(),
    size: text().notNull(), // e.g. "2 lb", "8 inch"
    tiers: integer().default(1).notNull(),
    theme: text(),
    messageOnCake: text(),
    isEggless: boolean().default(false).notNull(),
    specialRequirements: text(),
    /** Quote from the bakery, in chhetrum. */
    quoteAmount: integer(),
    /** Advance the customer must pay before the order is confirmed. */
    depositAmount: integer(),
    quoteNotes: text(),
    quoteStatus: quoteStatusEnum().default("requested").notNull(),
    quotedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    quotedAt: timestamp({ withTimezone: true }),
    respondedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("custom_cake_requests_order_uq").on(t.orderId),
    check("custom_cake_tiers", sql`${t.tiers} BETWEEN 1 AND 10`),
    check(
      "custom_cake_deposit_le_quote",
      sql`${t.depositAmount} IS NULL OR (${t.quoteAmount} IS NOT NULL AND ${t.depositAmount} BETWEEN 0 AND ${t.quoteAmount})`,
    ),
  ],
);

/** Images attached to an order: cake reference photos. */
export const orderImages = pgTable(
  "order_images",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    storageKey: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("order_images_order_idx").on(t.orderId)],
);

/* ------------------------------------------------------------------ */
/* Payments: manual verification only                                   */
/* ------------------------------------------------------------------ */

/** A bakery's bank QR codes (mBoB, mPAY, ...) shown to customers. */
export const paymentQrCodes = pgTable(
  "payment_qr_codes",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    label: text().notNull(), // e.g. "Bank of Bhutan (mBoB)"
    accountName: text(),
    accountNo: text(),
    /** Uploaded QR image. Optional: without it the account details are shown. */
    storageKey: text(),
    isActive: boolean().default(true).notNull(),
    sortOrder: integer().default(0).notNull(),
    ...timestamps,
  },
  (t) => [index("payment_qr_codes_bakery_idx").on(t.bakeryId)],
);

/**
 * Every payment claim or record. The order's `amountPaid` and `paymentStatus`
 * are derived from rows here with status = 'verified' ONLY.
 */
export const payments = pgTable(
  "payments",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    kind: paymentKindEnum().default("payment").notNull(),
    method: paymentMethodEnum().notNull(),
    /** Always positive, in chhetrum. Refunds are kind = 'refund'. */
    amount: integer().notNull(),
    /** JR number / transaction reference entered by the customer or staff. */
    referenceNo: text(),
    screenshotKey: text(),
    status: paymentRecordStatusEnum().default("submitted").notNull(),
    /** true when entered by the customer on the storefront */
    submittedByCustomer: boolean().default(false).notNull(),
    recordedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    verifiedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    verifiedAt: timestamp({ withTimezone: true }),
    rejectionReason: text(),
    note: text(),
    ...timestamps,
  },
  (t) => [
    index("payments_order_idx").on(t.orderId),
    index("payments_bakery_status_idx").on(t.bakeryId, t.status),
    check("payments_amount_pos", sql`${t.amount} > 0`),
    // A payment can only be 'verified' if a staff member verified it.
    check(
      "payments_verified_has_verifier",
      sql`${t.status} <> 'verified' OR (${t.verifiedBy} IS NOT NULL AND ${t.verifiedAt} IS NOT NULL)`,
    ),
  ],
);

/* ------------------------------------------------------------------ */
/* Tasks                                                                */
/* ------------------------------------------------------------------ */

export const tasks = pgTable(
  "tasks",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    branchId: uuid().references(() => branches.id, { onDelete: "set null" }),
    orderId: uuid().references(() => orders.id, { onDelete: "cascade" }),
    title: text().notNull(),
    notes: text(),
    assignedTo: uuid().references(() => users.id, { onDelete: "set null" }),
    dueAt: timestamp({ withTimezone: true }),
    priority: taskPriorityEnum().default("normal").notNull(),
    status: taskStatusEnum().default("pending").notNull(),
    source: taskSourceEnum().default("manual").notNull(),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    completedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("tasks_bakery_due_idx").on(t.bakeryId, t.dueAt),
    index("tasks_bakery_assignee_idx").on(t.bakeryId, t.assignedTo),
    index("tasks_order_idx").on(t.orderId),
  ],
);

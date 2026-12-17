import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { bakeryStatusEnum, dzongkhagEnum, roleEnum } from "./enums";

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
};
export { timestamps };

/* ------------------------------------------------------------------ */
/* People                                                               */
/* ------------------------------------------------------------------ */

/**
 * A person who can log in: platform admins and bakery staff.
 * (Customers do NOT have logins: they are tracked per bakery in `customers`.)
 * A user can belong to several bakeries through `memberships`.
 */
export const users = pgTable(
  "users",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    email: text(), // stored lower-case
    phone: text(), // stored normalised as +975XXXXXXXX
    isPlatformAdmin: boolean().default(false).notNull(),
    isActive: boolean().default(true).notNull(),
    lastLoginAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("users_email_uq").on(t.email),
    uniqueIndex("users_phone_uq").on(t.phone),
    check("users_has_login_id", sql`${t.email} IS NOT NULL OR ${t.phone} IS NOT NULL`),
  ],
);

/** Password hashes live apart from `users` so the restricted app role is never granted them. */
export const userCredentials = pgTable("user_credentials", {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  passwordHash: text().notNull(),
  mustChangePassword: boolean().default(false).notNull(),
  updatedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

/** Server-side sessions. Only a SHA-256 hash of the cookie token is stored. */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid().primaryKey().defaultRandom(),
    tokenHash: text().notNull(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    activeBakeryId: uuid().references(() => bakeries.id, { onDelete: "set null" }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    userAgent: text(),
    ip: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("sessions_token_hash_uq").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------------ */
/* Bakeries (tenants)                                                   */
/* ------------------------------------------------------------------ */

/** Subscription plans offered to bakeries. Reference data, edited by the platform team. */
export const plans = pgTable("plans", {
  id: text().primaryKey(),
  name: text().notNull(),
  /** In chhetrum per month. */
  priceMonthly: integer().notNull(),
  maxBranches: integer().notNull(),
  maxStaff: integer().notNull(),
  features: jsonb().$type<string[]>().default([]).notNull(),
  sortOrder: integer().default(0).notNull(),
});

export type OpeningHours = Record<
  "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun",
  { open: string; close: string; closed: boolean }
>;

export const bakeries = pgTable(
  "bakeries",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Used in the public URL: /{slug} */
    slug: text().notNull(),
    name: text().notNull(),
    tagline: text(),
    description: text(),
    logoKey: text(),
    coverKey: text(),
    brandColor: text().default("#b45309").notNull(),
    phone: text(),
    whatsapp: text(),
    email: text(),
    address: text(),
    dzongkhag: dzongkhagEnum(),
    openingHours: jsonb().$type<OpeningHours>(),
    /** Prefix for human order numbers, e.g. "SWC" -> SWC-00042 */
    orderPrefix: text().notNull(),
    pickupEnabled: boolean().default(true).notNull(),
    deliveryEnabled: boolean().default(false).notNull(),
    /** In chhetrum (Nu. 1 = 100). */
    deliveryFee: integer().default(0).notNull(),
    deliveryNotes: text(),
    /** Minimum hours between placing an order and pickup/delivery. */
    minLeadHours: integer().default(2).notNull(),
    /** Minimum days' notice for custom cake requests. */
    customCakeLeadDays: integer().default(2).notNull(),
    acceptsCustomCakes: boolean().default(true).notNull(),
    status: bakeryStatusEnum().default("pending").notNull(),
    /** Platform-controlled: bakeries cannot change these themselves. */
    planId: text()
      .default("plan-basic")
      .notNull()
      .references(() => plans.id),
    subscriptionExpiresAt: timestamp({ withTimezone: true })
      .default(sql`now() + interval '30 days'`)
      .notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("bakeries_slug_uq").on(t.slug),
    check("bakeries_slug_format", sql`${t.slug} ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$'`),
    check("bakeries_delivery_fee_nonneg", sql`${t.deliveryFee} >= 0`),
  ],
);

export const branches = pgTable(
  "branches",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    name: text().notNull(),
    address: text(),
    phone: text(),
    isMain: boolean().default(false).notNull(),
    isActive: boolean().default(true).notNull(),
    ...timestamps,
  },
  (t) => [index("branches_bakery_idx").on(t.bakeryId)],
);

/** A user's role inside one bakery. */
export const memberships = pgTable(
  "memberships",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: roleEnum().notNull(),
    branchId: uuid().references(() => branches.id, { onDelete: "set null" }),
    isActive: boolean().default(true).notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("memberships_bakery_user_uq").on(t.bakeryId, t.userId),
    index("memberships_user_idx").on(t.userId),
  ],
);

/** Per-bakery gap-free counters (order numbers). */
export const bakeryCounters = pgTable(
  "bakery_counters",
  {
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    name: text().notNull(),
    value: integer().default(0).notNull(),
  },
  (t) => [primaryKey({ columns: [t.bakeryId, t.name] })],
);

/** Who did what inside a bakery. Append-only. */
export const activityLog = pgTable(
  "activity_log",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    actorUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    action: text().notNull(),
    entityType: text(),
    entityId: uuid(),
    data: jsonb().$type<Record<string, unknown>>(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("activity_log_bakery_created_idx").on(t.bakeryId, t.createdAt)],
);

/** Platform-level audit trail (super admin actions, signups). */
export const platformAuditLog = pgTable("platform_audit_log", {
  id: uuid().primaryKey().defaultRandom(),
  actorUserId: uuid().references(() => users.id, { onDelete: "set null" }),
  action: text().notNull(),
  bakeryId: uuid().references(() => bakeries.id, { onDelete: "set null" }),
  data: jsonb().$type<Record<string, unknown>>(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

/* ------------------------------------------------------------------ */
/* Subscription billing and support (platform team <-> bakeries)        */
/* ------------------------------------------------------------------ */

export const subscriptionInvoices = pgTable(
  "subscription_invoices",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    planId: text()
      .notNull()
      .references(() => plans.id),
    months: integer().default(1).notNull(),
    /** In chhetrum. */
    amount: integer().notNull(),
    status: text().$type<"paid" | "due" | "overdue">().default("due").notNull(),
    /** JR number of the bakery's transfer. */
    referenceNo: text(),
    issuedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    paidAt: timestamp({ withTimezone: true }),
    recordedBy: uuid().references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    index("subscription_invoices_bakery_idx").on(t.bakeryId),
    check("subscription_invoices_amount_pos", sql`${t.amount} > 0`),
  ],
);

export type TicketReply = { by: string; at: string; body: string };

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    subject: text().notNull(),
    body: text().notNull(),
    status: text().$type<"open" | "in_progress" | "resolved">().default("open").notNull(),
    priority: text().$type<"low" | "normal" | "high">().default("normal").notNull(),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    replies: jsonb().$type<TicketReply[]>().default([]).notNull(),
    ...timestamps,
  },
  (t) => [index("support_tickets_bakery_idx").on(t.bakeryId)],
);

import { sql } from "drizzle-orm";
import { check, date, doublePrecision, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { bakeries, timestamps, users } from "./platform";
import { products } from "./catalog";
import { orders } from "./orders";

export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    name: text().notNull(),
    phone: text(),
    supplies: text(),
    ...timestamps,
  },
  (t) => [index("suppliers_bakery_idx").on(t.bakeryId)],
);

export const ingredients = pgTable(
  "ingredients",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    name: text().notNull(),
    /** kg, L, pcs, tin ... */
    unit: text().notNull(),
    stock: doublePrecision().default(0).notNull(),
    /** Alert when stock falls to this level. */
    lowAt: doublePrecision().default(0).notNull(),
    /** Chhetrum per unit, from the latest purchase. */
    costPerUnit: integer().default(0).notNull(),
    supplierId: uuid().references(() => suppliers.id, { onDelete: "set null" }),
    expiresOn: date({ mode: "string" }),
    ...timestamps,
  },
  (t) => [
    index("ingredients_bakery_idx").on(t.bakeryId),
    check("ingredients_stock_nonneg", sql`${t.stock} >= 0`),
  ],
);

/** How much of each ingredient one unit of a product uses. */
export const recipeItems = pgTable(
  "recipe_items",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    ingredientId: uuid()
      .notNull()
      .references(() => ingredients.id, { onDelete: "cascade" }),
    quantity: doublePrecision().notNull(),
  },
  (t) => [
    uniqueIndex("recipe_items_product_ingredient_uq").on(t.productId, t.ingredientId),
    check("recipe_items_qty_pos", sql`${t.quantity} > 0`),
  ],
);

/** Every change to stock. Append-only. Quantity is negative for usage and waste. */
export const stockMoves = pgTable(
  "stock_moves",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    ingredientId: uuid()
      .notNull()
      .references(() => ingredients.id, { onDelete: "cascade" }),
    type: text().$type<"purchase" | "usage" | "waste" | "adjust">().notNull(),
    quantity: doublePrecision().notNull(),
    /** Total cost of a purchase, in chhetrum. */
    cost: integer(),
    note: text(),
    orderId: uuid().references(() => orders.id, { onDelete: "set null" }),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("stock_moves_bakery_created_idx").on(t.bakeryId, t.createdAt)],
);

/** In-app notifications for a bakery's staff. */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    kind: text().$type<"order" | "cake" | "payment" | "task" | "stock">().notNull(),
    title: text().notNull(),
    body: text().default("").notNull(),
    href: text().notNull(),
    readAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("notifications_bakery_created_idx").on(t.bakeryId, t.createdAt)],
);

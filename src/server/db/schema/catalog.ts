import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { bakeries, timestamps } from "./platform";

export const categories = pgTable(
  "categories",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    name: text().notNull(),
    slug: text().notNull(),
    /** Placeholder artwork used when there is no photo: cake, pastry, bread, cookie, cupcake, custom */
    art: text().default("cake").notNull(),
    sortOrder: integer().default(0).notNull(),
    isActive: boolean().default(true).notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("categories_bakery_slug_uq").on(t.bakeryId, t.slug)],
);

export const products = pgTable(
  "products",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    categoryId: uuid().references(() => categories.id, { onDelete: "set null" }),
    name: text().notNull(),
    slug: text().notNull(),
    description: text(),
    /** Price in chhetrum (Nu. 1 = 100). Used when the product has no variants. */
    price: integer().notNull(),
    /** Temporarily unavailable (sold out today) but still listed. */
    isAvailable: boolean().default(true).notNull(),
    isDailySpecial: boolean().default(false).notNull(),
    /** Archived products are hidden everywhere but kept for order history. */
    isArchived: boolean().default(false).notNull(),
    /** Placeholder artwork (shape and colour hue) shown when there is no photo. */
    art: text().default("cake").notNull(),
    hue: integer().default(30).notNull(),
    sortOrder: integer().default(0).notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("products_bakery_slug_uq").on(t.bakeryId, t.slug),
    index("products_bakery_category_idx").on(t.bakeryId, t.categoryId),
    check("products_price_nonneg", sql`${t.price} >= 0`),
  ],
);

/** Sizes / variations, e.g. "1 lb", "2 lb", "Box of 6". Each has its own price. */
export const productVariants = pgTable(
  "product_variants",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: text().notNull(),
    price: integer().notNull(),
    isAvailable: boolean().default(true).notNull(),
    sortOrder: integer().default(0).notNull(),
    ...timestamps,
  },
  (t) => [
    index("product_variants_product_idx").on(t.productId),
    check("product_variants_price_nonneg", sql`${t.price} >= 0`),
  ],
);

export const productImages = pgTable(
  "product_images",
  {
    id: uuid().primaryKey().defaultRandom(),
    bakeryId: uuid()
      .notNull()
      .references(() => bakeries.id, { onDelete: "cascade" }),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    storageKey: text().notNull(),
    sortOrder: integer().default(0).notNull(),
    ...timestamps,
  },
  (t) => [index("product_images_product_idx").on(t.productId)],
);

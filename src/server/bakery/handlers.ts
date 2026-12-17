import "server-only";
import { and, eq, inArray, isNull, notInArray } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/server/db/tenant";
import {
  bakeries,
  categories,
  customCakeRequests,
  customers,
  ingredients,
  notifications,
  orderItems,
  orders,
  paymentQrCodes,
  payments,
  productImages,
  productVariants,
  products,
  recipeItems,
  stockMoves,
  suppliers,
  tasks,
} from "@/server/db/schema";
import type { Role } from "@/server/db/schema/enums";
import { ORDER_STATUSES } from "@/server/db/schema/enums";
import { can, type Permission } from "@/lib/permissions";
import { slugify } from "@/lib/slug";
import { toStorageKey } from "@/server/files";
import { DZONGKHAGS } from "@/lib/constants";
import { ActionError, changeOrderStatus, getOrder, insertOrder, priceLines } from "./ops";

export type StaffCtx = { bakeryId: string; userId: string; role: Role };

/* ---------------- shared schemas ---------------- */

const id = z.uuid();
const money = z.number().int().min(0).max(100_000_000); // chhetrum, up to Nu. 1,000,000
const positiveMoney = money.refine((n) => n > 0, "Amount must be more than zero");
const text = (max = 500) => z.string().trim().max(max);
const isoDate = z.iso.datetime({ offset: true });
const image = z.string().max(5_000_000);
const phone = z.string().regex(/^\+975\d{8}$/, "Invalid phone number");
const qty = z.number().positive().max(100_000);

const orderLine = z.object({
  productId: id.nullable(),
  name: text(200),
  variant: text(100).optional(),
  unitPrice: money,
  qty: z.number().int().min(1).max(1000),
});

const productSchema = z.object({
  id,
  name: text(120).min(1, "Enter a product name"),
  categoryId: z.union([id, z.literal("")]),
  description: text(1000),
  price: money,
  variants: z.array(z.object({ id: z.string().max(64), name: text(60).min(1), price: money })).max(20),
  available: z.boolean(),
  special: z.boolean(),
  archived: z.boolean(),
  art: z.enum(["cake", "pastry", "bread", "cookie", "custom", "cupcake"]),
  hue: z.number().int().min(0).max(360),
  images: z.array(image).max(6).optional(),
  recipe: z.array(z.object({ ingredientId: id, qty })).max(40),
});

const taskSchema = z.object({
  id: id.optional(),
  title: text(300).min(1),
  notes: text(2000).optional(),
  orderId: id.optional(),
  assignedTo: id.optional(),
  dueAt: isoDate.optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  status: z.enum(["pending", "in_progress", "completed"]).optional(),
});

const hours = z.object({ open: z.string().regex(/^\d\d:\d\d$/), close: z.string().regex(/^\d\d:\d\d$/), closed: z.boolean() });
const settingsSchema = z
  .object({
    name: text(120).min(2),
    tagline: text(200),
    about: text(2000),
    phone: z.union([phone, z.literal("")]),
    whatsapp: z.union([phone, z.literal("")]),
    email: z.union([z.email(), z.literal("")]),
    address: text(300),
    dzongkhag: z.union([z.enum(DZONGKHAGS), z.literal("")]),
    hours: z.object({ mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: hours }),
    pickup: z.boolean(),
    delivery: z.boolean(),
    deliveryFee: money,
    deliveryArea: text(300),
    minLeadHours: z.number().int().min(0).max(168),
    cakeLeadDays: z.number().int().min(0).max(60),
    acceptsCustomCakes: z.boolean(),
    brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    logo: image.optional(),
  })
  .partial();

/* ---------------- handler registry ---------------- */

type Handler<S extends z.ZodType> = {
  /** Who may run it. A function can decide from the input (e.g. bakers updating their own task). */
  allowed: Permission | ((ctx: StaffCtx, input: z.infer<S>, tx: Tx) => Promise<boolean> | boolean);
  args: S;
  run: (tx: Tx, ctx: StaffCtx, input: z.infer<S>, createdId?: string) => Promise<void>;
};

function h<S extends z.ZodType>(x: Handler<S>): Handler<S> {
  return x;
}

async function ownTask(tx: Tx, ctx: StaffCtx, taskId: string) {
  if (can(ctx.role, "tasks.manage")) return true;
  if (!can(ctx.role, "tasks.update_own")) return false;
  const [t] = await tx.select({ assignedTo: tasks.assignedTo }).from(tasks).where(eq(tasks.id, taskId));
  return !!t && (t.assignedTo === ctx.userId || t.assignedTo === null);
}

export const BAKERY_HANDLERS = {
  /* ---------------- orders ---------------- */
  setOrderStatus: h({
    args: z.tuple([id, z.enum(ORDER_STATUSES), text(500).optional()]),
    // Bakers may move orders along the kitchen steps; everything else needs order management.
    allowed: (ctx, [, to]) => can(ctx.role, "orders.manage") || ((to === "preparing" || to === "ready") && can(ctx.role, "orders.view")),
    run: async (tx, ctx, [orderId, to, note]) => {
      await changeOrderStatus(tx, ctx.bakeryId, orderId, to, ctx.userId, note);
    },
  }),

  assignOrder: h({
    args: z.tuple([id, z.union([id, z.literal("")])]),
    allowed: "orders.manage",
    run: async (tx, _ctx, [orderId, staffId]) => {
      await tx.update(orders).set({ assignedTo: staffId || null }).where(eq(orders.id, orderId));
      await tx.update(tasks).set({ assignedTo: staffId || null }).where(eq(tasks.orderId, orderId));
    },
  }),

  setInternalNotes: h({
    args: z.tuple([id, text(2000)]),
    allowed: "orders.manage",
    run: async (tx, _ctx, [orderId, notes]) => {
      await tx.update(orders).set({ internalNotes: notes || null }).where(eq(orders.id, orderId));
    },
  }),

  sendQuote: h({
    args: z.tuple([id, z.object({ amount: positiveMoney, deposit: money, notes: text(1000) })]),
    allowed: "orders.quote",
    run: async (tx, ctx, [orderId, q]) => {
      if (q.deposit > q.amount) throw new ActionError("The advance cannot be more than the price.");
      const o = await getOrder(tx, orderId);
      const [cake] = await tx.select().from(customCakeRequests).where(eq(customCakeRequests.orderId, orderId));
      if (!cake) throw new ActionError("This is not a custom cake order.");
      if (o.status !== "pending" || !["requested", "quoted"].includes(cake.quoteStatus)) throw new ActionError("This request can no longer be quoted.");
      await tx
        .update(customCakeRequests)
        .set({ quoteAmount: q.amount, depositAmount: q.deposit, quoteNotes: q.notes || null, quoteStatus: "quoted", quotedBy: ctx.userId, quotedAt: new Date() })
        .where(eq(customCakeRequests.orderId, orderId));
      await tx.delete(orderItems).where(eq(orderItems.orderId, orderId));
      await tx.insert(orderItems).values({
        bakeryId: ctx.bakeryId,
        orderId,
        name: `Custom cake: ${cake.theme || cake.flavour}`,
        unitPrice: q.amount,
        quantity: 1,
        lineTotal: q.amount,
      });
      await tx.update(orders).set({ subtotal: q.amount, total: q.amount + o.deliveryFee }).where(eq(orders.id, orderId));
    },
  }),

  createCounterOrder: h({
    args: z.tuple([
      z.object({
        name: text(120).min(1),
        phone,
        items: z.array(orderLine).min(1).max(50),
        requiredAt: isoDate,
        paidCash: z.boolean(),
      }),
    ]),
    allowed: (ctx, [input]) => can(ctx.role, "orders.manage") && (!input.paidCash || can(ctx.role, "payments.record")),
    run: async (tx, ctx, [input], createdId) => {
      const lines = await priceLines(
        tx,
        input.items.map((i) => ({ productId: i.productId, name: i.name, variant: i.variant, unitPrice: i.unitPrice, qty: i.qty })),
        { allowCustom: true, requireAvailable: false },
      );
      const o = await insertOrder(tx, ctx.bakeryId, {
        id: createdId ? id.parse(createdId) : undefined,
        publicToken: crypto.randomUUID(),
        customerName: input.name,
        customerPhone: input.phone,
        type: "standard",
        fulfilment: "pickup",
        requiredAt: new Date(input.requiredAt),
        deliveryFee: 0,
        lines,
      });
      await changeOrderStatus(tx, ctx.bakeryId, o.id, "confirmed", ctx.userId, "Walk-in order");
      if (input.paidCash && o.total > 0) {
        await tx.insert(payments).values({
          bakeryId: ctx.bakeryId, orderId: o.id, method: "cash", amount: o.total, status: "verified",
          recordedBy: ctx.userId, verifiedBy: ctx.userId, verifiedAt: new Date(),
        });
      }
    },
  }),

  /* ---------------- payments ---------------- */
  verifyPayment: h({
    args: z.tuple([id]),
    allowed: "payments.verify",
    run: async (tx, ctx, [paymentId]) => {
      const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId));
      if (!p || p.status !== "submitted") throw new ActionError("This payment was already handled.");
      await tx.update(payments).set({ status: "verified", verifiedBy: ctx.userId, verifiedAt: new Date() }).where(eq(payments.id, paymentId));
      // A verified advance on an accepted custom cake quote confirms the order.
      const o = await getOrder(tx, p.orderId);
      const [cake] = await tx.select().from(customCakeRequests).where(eq(customCakeRequests.orderId, o.id));
      if (cake && o.status === "pending" && cake.quoteStatus === "accepted") {
        await changeOrderStatus(tx, ctx.bakeryId, o.id, "confirmed", ctx.userId, "Deposit verified");
      }
    },
  }),

  rejectPayment: h({
    args: z.tuple([id, text(300).min(1, "Give a reason")]),
    allowed: "payments.verify",
    run: async (tx, _ctx, [paymentId, reason]) => {
      const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId));
      if (!p || p.status !== "submitted") throw new ActionError("This payment was already handled.");
      await tx.update(payments).set({ status: "rejected", rejectionReason: reason }).where(eq(payments.id, paymentId));
    },
  }),

  recordPayment: h({
    args: z.tuple([id, z.object({ amount: positiveMoney, method: z.enum(["cash", "qr_transfer"]), ref: text(60).optional(), note: text(300).optional() })]),
    allowed: "payments.record",
    run: async (tx, ctx, [orderId, p]) => {
      await getOrder(tx, orderId);
      await tx.insert(payments).values({
        bakeryId: ctx.bakeryId, orderId, method: p.method, amount: p.amount, referenceNo: p.ref || null, note: p.note || null,
        status: "verified", recordedBy: ctx.userId, verifiedBy: ctx.userId, verifiedAt: new Date(),
      });
    },
  }),

  refund: h({
    args: z.tuple([id, positiveMoney, text(300)]),
    allowed: "payments.refund",
    run: async (tx, ctx, [orderId, amount, note]) => {
      const o = await getOrder(tx, orderId);
      if (amount > o.amountPaid) throw new ActionError("You can't refund more than was paid.");
      await tx.insert(payments).values({
        bakeryId: ctx.bakeryId, orderId, kind: "refund", method: "cash", amount, note: note || null,
        status: "verified", recordedBy: ctx.userId, verifiedBy: ctx.userId, verifiedAt: new Date(),
      });
    },
  }),

  /* ---------------- tasks ---------------- */
  saveTask: h({
    args: z.tuple([taskSchema]),
    allowed: "tasks.manage",
    run: async (tx, ctx, [t], createdId) => {
      const values = {
        title: t.title,
        notes: t.notes ?? null,
        orderId: t.orderId ?? null,
        assignedTo: t.assignedTo ?? null,
        dueAt: t.dueAt ? new Date(t.dueAt) : new Date(),
        priority: t.priority ?? "normal",
      };
      const taskId = t.id ?? createdId;
      const [existing] = taskId ? await tx.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, taskId)) : [];
      if (existing) await tx.update(tasks).set(values).where(eq(tasks.id, existing.id));
      else await tx.insert(tasks).values({ ...(taskId ? { id: id.parse(taskId) } : {}), bakeryId: ctx.bakeryId, ...values, createdBy: ctx.userId });
    },
  }),

  setTaskStatus: h({
    args: z.tuple([id, z.enum(["pending", "in_progress", "completed"])]),
    allowed: (ctx, [taskId], tx) => ownTask(tx, ctx, taskId),
    run: async (tx, _ctx, [taskId, status]) => {
      await tx.update(tasks).set({ status, completedAt: status === "completed" ? new Date() : null }).where(eq(tasks.id, taskId));
    },
  }),

  deleteTask: h({
    args: z.tuple([id]),
    allowed: "tasks.manage",
    run: async (tx, _ctx, [taskId]) => {
      await tx.delete(tasks).where(eq(tasks.id, taskId));
    },
  }),

  /* ---------------- menu ---------------- */
  saveProduct: h({
    args: z.tuple([productSchema]),
    allowed: "products.manage",
    run: async (tx, ctx, [p]) => {
      const [existing] = await tx.select({ id: products.id, slug: products.slug }).from(products).where(eq(products.id, p.id));
      const values = {
        categoryId: p.categoryId || null,
        name: p.name,
        description: p.description || null,
        price: p.variants[0]?.price ?? p.price,
        isAvailable: p.available,
        isDailySpecial: p.special,
        isArchived: p.archived,
        art: p.art,
        hue: p.hue,
      };
      if (existing) {
        await tx.update(products).set(values).where(eq(products.id, p.id));
      } else {
        const base = slugify(p.name) || "item";
        const taken = new Set((await tx.select({ slug: products.slug }).from(products)).map((r) => r.slug));
        let slug = base;
        for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
        await tx.insert(products).values({ id: p.id, bakeryId: ctx.bakeryId, slug, ...values });
      }
      // Sizes: keep ids that still exist (past orders keep their snapshot either way).
      const current = await tx.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.productId, p.id));
      const keep = p.variants.filter((v) => current.some((c) => c.id === v.id));
      await tx.delete(productVariants).where(
        keep.length ? and(eq(productVariants.productId, p.id), notInArray(productVariants.id, keep.map((v) => v.id))) : eq(productVariants.productId, p.id),
      );
      for (const [i, v] of p.variants.entries()) {
        if (keep.some((k) => k.id === v.id)) await tx.update(productVariants).set({ name: v.name, price: v.price, sortOrder: i }).where(eq(productVariants.id, v.id));
        else await tx.insert(productVariants).values({ bakeryId: ctx.bakeryId, productId: p.id, name: v.name, price: v.price, sortOrder: i });
      }
      if (p.images) {
        const keys = [];
        for (const img of p.images) keys.push(await toStorageKey(img));
        await tx.delete(productImages).where(eq(productImages.productId, p.id));
        if (keys.length) await tx.insert(productImages).values(keys.map((storageKey, sortOrder) => ({ bakeryId: ctx.bakeryId, productId: p.id, storageKey, sortOrder })));
      }
      await tx.delete(recipeItems).where(eq(recipeItems.productId, p.id));
      const recipe = new Map(p.recipe.map((r) => [r.ingredientId, r.qty]));
      if (recipe.size) {
        await tx.insert(recipeItems).values([...recipe].map(([ingredientId, quantity]) => ({ bakeryId: ctx.bakeryId, productId: p.id, ingredientId, quantity })));
      }
    },
  }),

  patchProduct: h({
    args: z.tuple([id, z.object({ available: z.boolean(), special: z.boolean(), archived: z.boolean() }).partial()]),
    allowed: "products.manage",
    run: async (tx, _ctx, [productId, patch]) => {
      await tx
        .update(products)
        .set({ isAvailable: patch.available, isDailySpecial: patch.special, isArchived: patch.archived })
        .where(eq(products.id, productId));
    },
  }),

  addCategory: h({
    args: z.tuple([text(60).min(1)]),
    allowed: "products.manage",
    run: async (tx, ctx, [name], createdId) => {
      const base = slugify(name) || "category";
      const taken = new Set((await tx.select({ slug: categories.slug }).from(categories)).map((r) => r.slug));
      let slug = base;
      for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
      await tx.insert(categories).values({ ...(createdId ? { id: id.parse(createdId) } : {}), bakeryId: ctx.bakeryId, name, slug, sortOrder: taken.size });
    },
  }),

  renameCategory: h({
    args: z.tuple([id, text(60).min(1)]),
    allowed: "products.manage",
    run: async (tx, _ctx, [categoryId, name]) => {
      await tx.update(categories).set({ name }).where(eq(categories.id, categoryId));
    },
  }),

  /* ---------------- inventory ---------------- */
  addStock: h({
    args: z.tuple([id, z.object({ qty, cost: money, expiry: z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional(), note: text(300).optional() })]),
    allowed: "products.manage",
    run: async (tx, ctx, [ingredientId, input]) => {
      const [ing] = await tx.select().from(ingredients).where(eq(ingredients.id, ingredientId));
      if (!ing) throw new ActionError("Ingredient not found.");
      await tx
        .update(ingredients)
        .set({
          stock: Math.round((ing.stock + input.qty) * 100) / 100,
          ...(input.expiry ? { expiresOn: input.expiry.slice(0, 10) } : {}),
          ...(input.cost > 0 ? { costPerUnit: Math.round(input.cost / input.qty) } : {}),
        })
        .where(eq(ingredients.id, ingredientId));
      await tx.insert(stockMoves).values({ bakeryId: ctx.bakeryId, ingredientId, type: "purchase", quantity: input.qty, cost: input.cost || null, note: input.note || "Purchase", createdBy: ctx.userId });
    },
  }),

  consumeStock: h({
    args: z.tuple([id, z.object({ qty, type: z.enum(["usage", "waste", "adjust"]), note: text(300) })]),
    allowed: "products.manage",
    run: async (tx, ctx, [ingredientId, input]) => {
      const [ing] = await tx.select().from(ingredients).where(eq(ingredients.id, ingredientId));
      if (!ing) throw new ActionError("Ingredient not found.");
      await tx.update(ingredients).set({ stock: Math.max(0, Math.round((ing.stock - input.qty) * 100) / 100) }).where(eq(ingredients.id, ingredientId));
      await tx.insert(stockMoves).values({ bakeryId: ctx.bakeryId, ingredientId, type: input.type, quantity: -input.qty, note: input.note, createdBy: ctx.userId });
    },
  }),

  saveIngredient: h({
    args: z.tuple([
      z.object({
        id,
        name: text(120).min(1),
        unit: text(20).min(1),
        stock: z.number().min(0).max(1_000_000),
        lowAt: z.number().min(0).max(1_000_000),
        costPerUnit: money,
        supplierId: id.optional(),
        expiry: z.string().max(40).optional(),
      }),
    ]),
    allowed: "products.manage",
    run: async (tx, ctx, [i]) => {
      const values = {
        name: i.name, unit: i.unit, lowAt: i.lowAt, costPerUnit: i.costPerUnit, supplierId: i.supplierId ?? null,
        expiresOn: i.expiry ? i.expiry.slice(0, 10) : null,
      };
      const [existing] = await tx.select().from(ingredients).where(eq(ingredients.id, i.id));
      if (existing) {
        await tx.update(ingredients).set({ ...values, stock: i.stock }).where(eq(ingredients.id, i.id));
        if (existing.stock !== i.stock) {
          await tx.insert(stockMoves).values({ bakeryId: ctx.bakeryId, ingredientId: i.id, type: "adjust", quantity: i.stock - existing.stock, note: "Stock count corrected", createdBy: ctx.userId });
        }
      } else {
        await tx.insert(ingredients).values({ id: i.id, bakeryId: ctx.bakeryId, ...values, stock: i.stock });
        if (i.stock > 0) {
          await tx.insert(stockMoves).values({ bakeryId: ctx.bakeryId, ingredientId: i.id, type: "adjust", quantity: i.stock, note: "Opening stock", createdBy: ctx.userId });
        }
      }
    },
  }),

  saveSupplier: h({
    args: z.tuple([z.object({ id, name: text(120).min(1), phone: text(20), supplies: text(300) })]),
    allowed: "products.manage",
    run: async (tx, ctx, [s]) => {
      const values = { name: s.name, phone: s.phone || null, supplies: s.supplies || null };
      const [existing] = await tx.select({ id: suppliers.id }).from(suppliers).where(eq(suppliers.id, s.id));
      if (existing) await tx.update(suppliers).set(values).where(eq(suppliers.id, s.id));
      else await tx.insert(suppliers).values({ id: s.id, bakeryId: ctx.bakeryId, ...values });
    },
  }),

  /* ---------------- customers, settings ---------------- */
  patchCustomer: h({
    args: z.tuple([id, z.object({ name: text(120).min(1), notes: text(2000), preferences: text(500) }).partial()]),
    allowed: "customers.view",
    run: async (tx, _ctx, [customerId, patch]) => {
      await tx.update(customers).set(patch).where(eq(customers.id, customerId));
    },
  }),

  saveSettings: h({
    args: z.tuple([settingsSchema]),
    allowed: "bakery.settings",
    run: async (tx, ctx, [s]) => {
      await tx
        .update(bakeries)
        .set({
          name: s.name,
          tagline: s.tagline,
          description: s.about,
          phone: s.phone,
          whatsapp: s.whatsapp,
          email: s.email,
          address: s.address,
          dzongkhag: s.dzongkhag === "" ? null : s.dzongkhag,
          openingHours: s.hours,
          pickupEnabled: s.pickup,
          deliveryEnabled: s.delivery,
          deliveryFee: s.deliveryFee,
          deliveryNotes: s.deliveryArea,
          minLeadHours: s.minLeadHours,
          customCakeLeadDays: s.cakeLeadDays,
          acceptsCustomCakes: s.acceptsCustomCakes,
          brandColor: s.brandColor,
          ...(s.logo !== undefined ? { logoKey: s.logo ? await toStorageKey(s.logo) : null } : {}),
        })
        .where(eq(bakeries.id, ctx.bakeryId));
    },
  }),

  saveQr: h({
    args: z.tuple([z.object({ id, label: text(80).min(1), accountName: text(120), accountNo: text(60), active: z.boolean(), image: image.optional() })]),
    allowed: "bakery.payment_qr",
    run: async (tx, ctx, [q]) => {
      const values = {
        label: q.label,
        accountName: q.accountName || null,
        accountNo: q.accountNo || null,
        isActive: q.active,
        storageKey: q.image ? await toStorageKey(q.image) : null,
      };
      const [existing] = await tx.select({ id: paymentQrCodes.id }).from(paymentQrCodes).where(eq(paymentQrCodes.id, q.id));
      if (existing) await tx.update(paymentQrCodes).set(values).where(eq(paymentQrCodes.id, q.id));
      else await tx.insert(paymentQrCodes).values({ id: q.id, bakeryId: ctx.bakeryId, ...values });
    },
  }),

  removeQr: h({
    args: z.tuple([id]),
    allowed: "bakery.payment_qr",
    run: async (tx, _ctx, [qrId]) => {
      await tx.delete(paymentQrCodes).where(eq(paymentQrCodes.id, qrId));
    },
  }),

  markAllRead: h({
    args: z.tuple([]),
    allowed: () => true,
    run: async (tx) => {
      await tx.update(notifications).set({ readAt: new Date() }).where(isNull(notifications.readAt));
    },
  }),
} as const;

export type BakeryActionName = keyof typeof BAKERY_HANDLERS | "saveStaff";

/** Throws ActionError if `ids` are not all orders of this bakery (RLS already hides others; this gives a clear message). */
export async function assertOrders(tx: Tx, ids: string[]) {
  const rows = await tx.select({ id: orders.id }).from(orders).where(inArray(orders.id, ids));
  if (rows.length !== new Set(ids).size) throw new ActionError("Order not found.");
}

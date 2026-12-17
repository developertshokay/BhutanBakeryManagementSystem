import "server-only";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import type { Tx } from "@/server/db/tenant";
import {
  bakeries,
  bakeryCounters,
  branches,
  customCakeRequests,
  customers,
  ingredients,
  notifications,
  orderItems,
  orderStatusHistory,
  orders,
  productVariants,
  products,
  recipeItems,
  stockMoves,
  tasks,
} from "@/server/db/schema";
import type { OrderStatus } from "@/server/db/schema/enums";
import { z } from "zod";
import { formatOrderNo } from "@/lib/slug";
import { canTransition } from "@/lib/order-status";
import { FileError } from "@/server/files";

/** A problem the user can fix; its message is shown to them. */
export class ActionError extends Error {}

/** The message to show for a failed action. Unexpected errors are logged, never shown. */
export function errorMessage(err: unknown): string {
  if (err instanceof ActionError || err instanceof FileError) return err.message;
  if (err instanceof z.ZodError) return err.issues[0]?.message && err.issues[0].message.length < 80 ? err.issues[0].message : "Some details are not valid.";
  console.error("action failed", err);
  return "Something went wrong. Nothing was saved. Please try again.";
}



export type OrderLine = { productId: string | null; variantId?: string | null; name?: string; variant?: string; unitPrice?: number; qty: number };

export async function notify(
  tx: Tx,
  bakeryId: string,
  n: { kind: "order" | "cake" | "payment" | "task" | "stock"; title: string; body: string; href: string },
) {
  await tx.insert(notifications).values({ bakeryId, ...n });
}

export async function nextOrderNo(tx: Tx, bakeryId: string): Promise<string> {
  const [row] = await tx
    .insert(bakeryCounters)
    .values({ bakeryId, name: "order", value: 1 })
    .onConflictDoUpdate({ target: [bakeryCounters.bakeryId, bakeryCounters.name], set: { value: sql`${bakeryCounters.value} + 1` } })
    .returning({ value: bakeryCounters.value });
  const [b] = await tx.select({ prefix: bakeries.orderPrefix }).from(bakeries).where(eq(bakeries.id, bakeryId));
  return formatOrderNo(b.prefix, row.value);
}

export async function findOrCreateCustomer(tx: Tx, bakeryId: string, name: string, phone: string): Promise<string> {
  const [c] = await tx
    .insert(customers)
    .values({ bakeryId, name, phone })
    .onConflictDoUpdate({ target: [customers.bakeryId, customers.phone], set: { updatedAt: new Date() } })
    .returning({ id: customers.id });
  return c.id;
}

/**
 * Prices order lines from the menu. Client-sent prices are ignored for menu items;
 * only staff may add free-form lines (productId = null) with their own price.
 */
export async function priceLines(tx: Tx, lines: OrderLine[], opts: { allowCustom: boolean; requireAvailable: boolean }) {
  const productIds = [...new Set(lines.map((l) => l.productId).filter((x): x is string => !!x))];
  const prods = productIds.length ? await tx.select().from(products).where(inArray(products.id, productIds)) : [];
  const vars = productIds.length ? await tx.select().from(productVariants).where(inArray(productVariants.productId, productIds)) : [];
  return lines.map((l) => {
    if (!l.productId) {
      if (!opts.allowCustom || !l.name || l.unitPrice === undefined) throw new ActionError("Unknown item in order.");
      return { productId: null, variantId: null, name: l.name, variantName: l.variant ?? null, unitPrice: l.unitPrice, quantity: l.qty };
    }
    const p = prods.find((x) => x.id === l.productId);
    if (!p || p.isArchived) throw new ActionError("An item in the order is no longer on the menu.");
    if (opts.requireAvailable && !p.isAvailable) throw new ActionError(`${p.name} is sold out today.`);
    const pv = vars.filter((v) => v.productId === p.id);
    // Lines from the shop carry a variant id; lines from the dashboard carry the variant name.
    const v = l.variantId ? pv.find((x) => x.id === l.variantId) : l.variant ? pv.find((x) => x.name === l.variant) : undefined;
    if ((l.variantId || l.variant) && !v) throw new ActionError(`That size of ${p.name} is no longer available.`);
    if (!v && pv.length > 0) throw new ActionError(`Choose a size for ${p.name}.`);
    return { productId: p.id, variantId: v?.id ?? null, name: p.name, variantName: v?.name ?? null, unitPrice: v?.price ?? p.price, quantity: l.qty };
  });
}

export async function insertOrder(
  tx: Tx,
  bakeryId: string,
  o: {
    id?: string;
    publicToken: string;
    customerName: string;
    customerPhone: string;
    type: "standard" | "custom_cake";
    fulfilment: "pickup" | "delivery";
    deliveryAddress?: string | null;
    requiredAt: Date;
    instructions?: string | null;
    deliveryFee: number;
    lines: Awaited<ReturnType<typeof priceLines>>;
  },
) {
  const customerId = await findOrCreateCustomer(tx, bakeryId, o.customerName, o.customerPhone);
  const [main] = await tx.select({ id: branches.id }).from(branches).where(eq(branches.isMain, true)).limit(1);
  const subtotal = o.lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const [row] = await tx
    .insert(orders)
    .values({
      ...(o.id ? { id: o.id } : {}),
      bakeryId,
      branchId: main?.id ?? null,
      orderNo: await nextOrderNo(tx, bakeryId),
      publicToken: o.publicToken,
      customerId,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      type: o.type,
      fulfilment: o.fulfilment,
      deliveryAddress: o.fulfilment === "delivery" ? o.deliveryAddress : null,
      requiredAt: o.requiredAt,
      subtotal,
      deliveryFee: o.deliveryFee,
      total: subtotal + o.deliveryFee,
      instructions: o.instructions || null,
    })
    .returning();
  if (o.lines.length) {
    await tx.insert(orderItems).values(o.lines.map((l) => ({ bakeryId, orderId: row.id, ...l, lineTotal: l.unitPrice * l.quantity })));
  }
  await tx.insert(orderStatusHistory).values({ bakeryId, orderId: row.id, toStatus: "pending" });
  return row;
}

export async function getOrder(tx: Tx, orderId: string) {
  const [o] = await tx.select().from(orders).where(eq(orders.id, orderId));
  if (!o) throw new ActionError("Order not found.");
  return o;
}

/** Creates the production task for a confirmed order (once). */
export async function createOrderTask(tx: Tx, bakeryId: string, orderId: string, createdBy: string | null) {
  const [existing] = await tx.select({ id: tasks.id }).from(tasks).where(eq(tasks.orderId, orderId)).limit(1);
  if (existing) return;
  const o = await getOrder(tx, orderId);
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  const [cake] = await tx.select().from(customCakeRequests).where(eq(customCakeRequests.orderId, orderId));
  await tx.insert(tasks).values({
    bakeryId,
    branchId: o.branchId,
    orderId,
    title: cake
      ? `Custom cake: ${cake.theme || cake.flavour} (${o.orderNo})`
      : `Prepare ${o.orderNo}: ${items.map((i) => `${i.quantity}× ${i.name}${i.variantName ? ` ${i.variantName}` : ""}`).join(", ")}`,
    notes: cake
      ? `${cake.size}, ${cake.tiers} tier(s), ${cake.flavour}. Message: "${cake.messageOnCake ?? ""}". ${cake.isEggless ? "EGGLESS." : ""} ${cake.specialRequirements ?? ""}`.trim()
      : o.instructions,
    assignedTo: o.assignedTo,
    dueAt: new Date(o.requiredAt.getTime() - 3_600_000),
    priority: cake ? "high" : "normal",
    source: "order",
    createdBy,
  });
}

/** Takes the recipe ingredients of a completed order out of stock (once). */
export async function deductStock(tx: Tx, bakeryId: string, orderId: string, userId: string | null) {
  const o = await getOrder(tx, orderId);
  if (o.stockDeducted) return;
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  const productIds = items.map((i) => i.productId).filter((x): x is string => !!x);
  const recipes = productIds.length ? await tx.select().from(recipeItems).where(inArray(recipeItems.productId, productIds)) : [];
  const use = new Map<string, number>();
  for (const it of items) {
    // Larger sizes use proportionally more (same rule as the menu sizes: 2 lb / Box of 12 / 500 g = double, 3 lb = triple).
    const v = it.variantName ?? "";
    const factor = /2 lb|Box of 12|500 g/.test(v) ? 2 : /3 lb/.test(v) ? 3 : 1;
    for (const r of recipes.filter((x) => x.productId === it.productId)) {
      use.set(r.ingredientId, (use.get(r.ingredientId) ?? 0) + r.quantity * it.quantity * factor);
    }
  }
  for (const [ingredientId, raw] of use) {
    const qty = Math.round(raw * 100) / 100;
    const [ing] = await tx
      .update(ingredients)
      .set({ stock: sql`greatest(0, round((${ingredients.stock} - ${qty})::numeric, 2))::double precision` })
      .where(eq(ingredients.id, ingredientId))
      .returning();
    await tx.insert(stockMoves).values({ bakeryId, ingredientId, type: "usage", quantity: -qty, note: `Order ${o.orderNo}`, orderId, createdBy: userId });
    if (ing && ing.stock <= ing.lowAt) {
      await notify(tx, bakeryId, { kind: "stock", title: `Low stock: ${ing.name}`, body: `${ing.stock} ${ing.unit} left`, href: "/app/inventory" });
    }
  }
  await tx.update(orders).set({ stockDeducted: true }).where(eq(orders.id, orderId));
}

/** Moves an order to a new status, with every side effect (history, tasks, stock). */
export async function changeOrderStatus(
  tx: Tx,
  bakeryId: string,
  orderId: string,
  to: OrderStatus,
  by: string | null,
  note?: string,
) {
  const o = await getOrder(tx, orderId);
  if (!canTransition(o.status, to)) throw new ActionError(`This order is already ${o.status}.`);
  const now = new Date();
  await tx
    .update(orders)
    .set({
      status: to,
      ...(to === "cancelled" || to === "rejected" ? { cancelReason: note ?? null } : {}),
      ...(to === "confirmed" ? { confirmedAt: now } : {}),
      ...(to === "completed" ? { completedAt: now } : {}),
    })
    .where(eq(orders.id, orderId));
  await tx.insert(orderStatusHistory).values({ bakeryId, orderId, fromStatus: o.status, toStatus: to, changedBy: by, note: note ?? null });

  if (to === "cancelled" || to === "rejected") {
    if (to === "rejected") await tx.update(customCakeRequests).set({ quoteStatus: "rejected" }).where(eq(customCakeRequests.orderId, orderId));
    await tx.delete(tasks).where(and(eq(tasks.orderId, orderId), ne(tasks.status, "completed")));
  }
  if (to === "confirmed") await createOrderTask(tx, bakeryId, orderId, by);
  if (to === "preparing") {
    await tx.update(tasks).set({ status: "in_progress" }).where(and(eq(tasks.orderId, orderId), eq(tasks.status, "pending")));
  }
  if (to === "ready" || to === "completed") {
    await tx.update(tasks).set({ status: "completed", completedAt: now }).where(and(eq(tasks.orderId, orderId), ne(tasks.status, "completed")));
  }
  if (to === "completed") await deductStock(tx, bakeryId, orderId, by);
}

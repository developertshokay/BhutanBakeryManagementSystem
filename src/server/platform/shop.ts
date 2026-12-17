import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { systemDb } from "@/server/db/system";
import { withTenant, type Tx } from "@/server/db/tenant";
import { bakeries, branches, customCakeRequests, orderImages, orders, paymentQrCodes, payments, plans } from "@/server/db/schema";
import { fileUrl, toStorageKey } from "@/server/files";
import { hydrateOrders, loadMenu, paymentFromRow, planFromRow, settingsFromRow } from "@/server/bakery/state";
import { ActionError, changeOrderStatus, insertOrder, notify, priceLines } from "@/server/bakery/ops";
import type { DemoState } from "@/demo/types";

const HOUR = 3_600_000;
const token = z.uuid();
const phone = z.string().regex(/^\+975\d{8}$/, "Enter a valid Bhutan mobile number");
const text = (max: number) => z.string().trim().max(max);

export type ShopBakery = { id: string; status: string };

/** Finds a bakery by its public web address. Only the system connection can look across bakeries. */
export async function findShop(slug: string): Promise<ShopBakery | null> {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return null;
  const [b] = await systemDb().select({ id: bakeries.id, status: bakeries.status }).from(bakeries).where(eq(bakeries.slug, slug));
  return b ?? null;
}

export async function requireOpenShop(slug: string): Promise<ShopBakery> {
  const b = await findShop(slug);
  if (!b) throw new ActionError("This bakery page doesn't exist.");
  if (b.status !== "active") throw new ActionError("This bakery is not taking online orders right now.");
  return b;
}

/** What a customer's browser may see: the menu, and only the orders whose private tokens it holds. */
export async function loadShopState(bakeryId: string, tokens: string[]): Promise<DemoState> {
  const mine = tokens.filter((t) => token.safeParse(t).success).slice(0, 50);
  return withTenant(bakeryId, async (tx) => {
    const [b] = await tx.select().from(bakeries).limit(1);
    const menu = await loadMenu(tx, { withRecipes: false, includeArchived: false });
    const branchRows = await tx.select().from(branches).where(eq(branches.isActive, true)).orderBy(desc(branches.isMain));
    const qr = await tx.select().from(paymentQrCodes).where(eq(paymentQrCodes.isActive, true)).orderBy(asc(paymentQrCodes.sortOrder));
    const orderRows = mine.length ? await tx.select().from(orders).where(inArray(orders.publicToken, mine)) : [];
    const list = await hydrateOrders(tx, orderRows, (o) => o.publicToken);
    const tokenOf = new Map(orderRows.map((o) => [o.id, o.publicToken]));
    const payRows = orderRows.length
      ? await tx.select().from(payments).where(inArray(payments.orderId, orderRows.map((o) => o.id))).orderBy(asc(payments.createdAt))
      : [];
    const planRows = await tx.select().from(plans);
    return {
      version: 0,
      settings: settingsFromRow(b),
      branches: branchRows.map((r) => ({ id: r.id, name: r.name, address: r.address ?? "" })),
      categories: menu.categories,
      products: menu.products,
      staff: [],
      customers: [],
      // Strip staff-only details before they leave the server.
      orders: list.map((o) => ({
        ...o,
        customerId: "",
        assignedTo: undefined,
        internalNotes: undefined,
        history: o.history.map((h) => ({ ...h, by: null })),
      })),
      payments: payRows.map((p) => ({ ...paymentFromRow(p, tokenOf.get(p.orderId)!), verifiedBy: undefined, note: undefined })),
      tasks: [],
      suppliers: [],
      ingredients: [],
      stockMoves: [],
      qrCodes: qr.map((q) => ({ id: q.id, label: q.label, accountName: q.accountName ?? "", accountNo: q.accountNo ?? "", active: true, image: fileUrl(q.storageKey) })),
      notifications: [],
      // The browser can't know the next order number; -1 tells it to wait for the server.
      counter: -1,
      viewAs: "",
      cart: [],
      myOrders: [],
      platform: { bakeries: [], plans: planRows.map(planFromRow), invoices: [], tickets: [] },
    };
  });
}

/* ---------------- customer actions ---------------- */

const contact = {
  name: text(120).min(1, "Enter your name"),
  phone,
  fulfilment: z.enum(["pickup", "delivery"]),
  address: text(300).optional(),
  requiredAt: z.iso.datetime({ offset: true }),
  instructions: text(1000).optional(),
};

const cartLine = z.object({ productId: z.uuid(), variantId: z.string().max(64).optional(), qty: z.number().int().min(1).max(200) });

async function checkWhen(tx: Tx, input: { fulfilment: "pickup" | "delivery"; address?: string; requiredAt: string }, cake: boolean) {
  const [b] = await tx.select().from(bakeries).limit(1);
  const when = new Date(input.requiredAt).getTime();
  const now = Date.now();
  const earliest = cake ? now + Math.max(0, b.customCakeLeadDays - 1) * 24 * HOUR : now + b.minLeadHours * HOUR - 15 * 60_000;
  if (when < earliest) throw new ActionError(cake ? `Custom cakes need ${b.customCakeLeadDays} days' notice.` : "Please choose a later time.");
  if (when > now + 120 * 24 * HOUR) throw new ActionError("Please choose a date within the next 4 months.");
  if (input.fulfilment === "delivery") {
    if (!b.deliveryEnabled) throw new ActionError("This bakery doesn't deliver. Please choose pickup.");
    if (!input.address?.trim()) throw new ActionError("Enter a delivery address.");
  } else if (!b.pickupEnabled) {
    throw new ActionError("Please choose delivery.");
  }
  if (cake && !b.acceptsCustomCakes) throw new ActionError("This bakery isn't taking custom cake requests right now.");
  return b;
}

async function orderByToken(tx: Tx, t: string) {
  const [o] = await tx.select().from(orders).where(eq(orders.publicToken, token.parse(t)));
  if (!o) throw new ActionError("Order not found.");
  return o;
}

export const SHOP_HANDLERS = {
  placeOrder: {
    args: z.tuple([z.object(contact)]),
    run: async (tx: Tx, bakeryId: string, [input]: [z.infer<z.ZodObject<typeof contact>>], createdId: string, extra: unknown) => {
      const cart = z.array(cartLine).min(1, "Your cart is empty").max(50).parse((extra as { cart?: unknown })?.cart);
      const b = await checkWhen(tx, input, false);
      const lines = await priceLines(tx, cart.map((l) => ({ productId: l.productId, variantId: l.variantId, qty: l.qty })), { allowCustom: false, requireAvailable: true });
      const o = await insertOrder(tx, bakeryId, {
        publicToken: token.parse(createdId),
        customerName: input.name,
        customerPhone: input.phone,
        type: "standard",
        fulfilment: input.fulfilment,
        deliveryAddress: input.address,
        requiredAt: new Date(input.requiredAt),
        instructions: input.instructions,
        deliveryFee: input.fulfilment === "delivery" ? b.deliveryFee : 0,
        lines,
      });
      await notify(tx, bakeryId, { kind: "order", title: `New order ${o.orderNo}`, body: `${input.name} · ${lines.length} item(s)`, href: `/app/orders/${o.id}` });
    },
  },

  submitCakeRequest: {
    args: z.tuple([
      z.object({
        ...contact,
        cake: z.object({
          cakeType: text(60).min(1),
          flavour: text(80).min(1),
          size: text(40).min(1),
          tiers: z.number().int().min(1).max(10),
          theme: text(300),
          message: text(200),
          eggless: z.boolean(),
          special: text(1000),
          refImages: z.array(z.string().max(5_000_000)).max(4),
        }),
      }),
    ]),
    run: async (tx: Tx, bakeryId: string, [input]: [{ name: string; phone: string; fulfilment: "pickup" | "delivery"; address?: string; requiredAt: string; instructions?: string; cake: { cakeType: string; flavour: string; size: string; tiers: number; theme: string; message: string; eggless: boolean; special: string; refImages: string[] } }], createdId: string) => {
      await checkWhen(tx, input, true);
      const o = await insertOrder(tx, bakeryId, {
        publicToken: token.parse(createdId),
        customerName: input.name,
        customerPhone: input.phone,
        type: "custom_cake",
        fulfilment: input.fulfilment,
        deliveryAddress: input.address,
        requiredAt: new Date(input.requiredAt),
        instructions: input.instructions,
        deliveryFee: 0,
        lines: [{ productId: null, variantId: null, name: "Custom cake (awaiting quote)", variantName: null, unitPrice: 0, quantity: 1 }],
      });
      const c = input.cake;
      await tx.insert(customCakeRequests).values({
        bakeryId, orderId: o.id, cakeType: c.cakeType, flavour: c.flavour, size: c.size, tiers: c.tiers,
        theme: c.theme || null, messageOnCake: c.message || null, isEggless: c.eggless, specialRequirements: c.special || null,
      });
      for (const img of c.refImages) {
        if (!img.startsWith("data:")) continue; // only real uploads from the customer
        await tx.insert(orderImages).values({ bakeryId, orderId: o.id, storageKey: await toStorageKey(img) });
      }
      await notify(tx, bakeryId, { kind: "cake", title: "New custom cake request", body: `${input.name} — ${c.theme || c.flavour}`, href: "/app/custom-cakes" });
    },
  },

  respondToQuote: {
    args: z.tuple([token, z.boolean()]),
    run: async (tx: Tx, bakeryId: string, [t, accept]: [string, boolean]) => {
      const o = await orderByToken(tx, t);
      const [cake] = await tx.select().from(customCakeRequests).where(eq(customCakeRequests.orderId, o.id));
      if (!cake || cake.quoteStatus !== "quoted" || o.status !== "pending") throw new ActionError("This quote can no longer be answered.");
      await tx.update(customCakeRequests).set({ quoteStatus: accept ? "accepted" : "declined", respondedAt: new Date() }).where(eq(customCakeRequests.orderId, o.id));
      if (!accept) {
        await changeOrderStatus(tx, bakeryId, o.id, "cancelled", null, "Quote declined");
      }
      await notify(tx, bakeryId, {
        kind: "cake",
        title: accept ? `Quote accepted: ${o.orderNo}` : `Quote declined: ${o.orderNo}`,
        body: accept ? "Waiting for the deposit payment." : o.customerName,
        href: `/app/orders/${o.id}`,
      });
    },
  },

  submitPayment: {
    args: z.tuple([token, z.object({ amount: z.number().int().positive().max(100_000_000), ref: text(40).min(5, "Enter the JR / transaction number"), screenshot: z.string().max(5_000_000).optional() })]),
    run: async (tx: Tx, bakeryId: string, [t, p]: [string, { amount: number; ref: string; screenshot?: string }]) => {
      const o = await orderByToken(tx, t);
      if (o.status === "cancelled" || o.status === "rejected") throw new ActionError("This order was cancelled.");
      if (o.total === 0) throw new ActionError("Please wait for the bakery's quote before paying.");
      if (p.amount > o.total * 2) throw new ActionError("That amount is more than the order total.");
      // Always 'submitted': only staff can verify it. The database refuses anything else for an unverified payment.
      await tx.insert(payments).values({
        bakeryId, orderId: o.id, method: "qr_transfer", amount: p.amount, referenceNo: p.ref.toUpperCase(),
        screenshotKey: p.screenshot ? await toStorageKey(p.screenshot) : null, status: "submitted", submittedByCustomer: true,
      });
      await notify(tx, bakeryId, { kind: "payment", title: "Payment submitted", body: `${o.orderNo} · ${p.ref.toUpperCase()}`, href: "/app/payments" });
    },
  },
} as const;

/** Finds an order from its number and phone, returning its private token. */
export async function findOrderToken(bakeryId: string, orderNo: string, rawPhone: string): Promise<string | null> {
  const p = phone.safeParse(rawPhone);
  if (!p.success) return null;
  return withTenant(bakeryId, async (tx) => {
    const [o] = await tx
      .select({ token: orders.publicToken })
      .from(orders)
      .where(and(eq(orders.orderNo, orderNo.trim().toUpperCase()), eq(orders.customerPhone, p.data)));
    return o?.token ?? null;
  });
}

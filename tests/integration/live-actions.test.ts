import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { runInTenant, type Tx } from "@/server/db/tenant";
import {
  bakeries,
  categories,
  ingredients,
  memberships,
  notifications,
  orders,
  productVariants,
  products,
  recipeItems,
  stockMoves,
  tasks,
  users,
} from "@/server/db/schema";
import { BAKERY_HANDLERS, type StaffCtx } from "@/server/bakery/handlers";
import { SHOP_HANDLERS } from "@/server/platform/shop";
import { loadBakeryState } from "@/server/bakery/state";
import { expectDbError, makeBakery, resetDb, testDbs } from "./helpers";

const dbs = testDbs();
let A: Awaited<ReturnType<typeof makeBakery>>;
let B: Awaited<ReturnType<typeof makeBakery>>;
let owner: StaffCtx;
let cashier: StaffCtx;
let baker: StaffCtx;
let cakeId: string;
let twoLb: { id: string; price: number };
let flourId: string;

const inA = <T>(fn: (tx: Tx) => Promise<T>) => runInTenant(dbs.appDb, A.bakeryId, fn);
const inB = <T>(fn: (tx: Tx) => Promise<T>) => runInTenant(dbs.appDb, B.bakeryId, fn);
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

/** Runs a dashboard action the way the server does: validate, check permission, run. */
async function staff(ctx: StaffCtx, name: keyof typeof BAKERY_HANDLERS, args: unknown[], createdId?: string) {
  const h = BAKERY_HANDLERS[name] as unknown as {
    args: { parse: (v: unknown) => unknown };
    allowed: string | ((c: StaffCtx, i: unknown, tx: Tx) => boolean | Promise<boolean>);
    run: (tx: Tx, c: StaffCtx, i: unknown, id?: string) => Promise<void>;
  };
  const input = h.args.parse(args);
  return inA(async (tx) => {
    const { can } = await import("@/lib/permissions");
    const ok = typeof h.allowed === "string" ? can(ctx.role, h.allowed as never) : await h.allowed(ctx, input, tx);
    if (!ok) throw new Error("forbidden");
    await h.run(tx, ctx, input, createdId);
  });
}

async function shop(name: keyof typeof SHOP_HANDLERS, args: unknown[], token = randomUUID(), extra?: unknown) {
  const h = SHOP_HANDLERS[name] as unknown as {
    args: { parse: (v: unknown) => unknown };
    run: (tx: Tx, bakeryId: string, i: unknown, t: string, extra: unknown) => Promise<void>;
  };
  const input = h.args.parse(args);
  await inA((tx) => h.run(tx, A.bakeryId, input, token, extra));
  return token;
}

const orderByToken = (t: string) => inA(async (tx) => (await tx.select().from(orders).where(eq(orders.publicToken, t)))[0]);

async function addStaff(role: "cashier" | "baker", phone: string): Promise<StaffCtx> {
  const [u] = await dbs.systemDb.insert(users).values({ name: `${role} person`, phone }).returning();
  await dbs.systemDb.insert(memberships).values({ bakeryId: A.bakeryId, userId: u.id, role });
  return { bakeryId: A.bakeryId, userId: u.id, role };
}

beforeAll(async () => {
  await resetDb(dbs.systemDb);
  A = await makeBakery(dbs.systemDb, "Alpha Bakery");
  B = await makeBakery(dbs.systemDb, "Beta Bakery");
  owner = { bakeryId: A.bakeryId, userId: A.userId, role: "owner" };
  cashier = await addStaff("cashier", "+97517990001");
  baker = await addStaff("baker", "+97517990002");
  await inA(async (tx) => {
    const [cat] = await tx.insert(categories).values({ bakeryId: A.bakeryId, name: "Cakes", slug: "cakes" }).returning();
    const [p] = await tx.insert(products).values({ bakeryId: A.bakeryId, categoryId: cat.id, name: "Black Forest", slug: "black-forest", price: 90000 }).returning();
    cakeId = p.id;
    await tx.insert(productVariants).values({ bakeryId: A.bakeryId, productId: p.id, name: "1 lb", price: 90000 });
    const [v2] = await tx.insert(productVariants).values({ bakeryId: A.bakeryId, productId: p.id, name: "2 lb", price: 170000 }).returning();
    twoLb = { id: v2.id, price: v2.price };
    const [flour] = await tx.insert(ingredients).values({ bakeryId: A.bakeryId, name: "Flour", unit: "kg", stock: 10, lowAt: 2 }).returning();
    flourId = flour.id;
    await tx.insert(recipeItems).values({ bakeryId: A.bakeryId, productId: p.id, ingredientId: flour.id, quantity: 0.25 });
  });
});
afterAll(() => dbs.close());

const customer = { name: "Deki", phone: "+97517123456", fulfilment: "pickup" as const };

describe("customer ordering page", () => {
  it("prices orders from the menu, ignoring anything the browser sends", async () => {
    const t = await shop("placeOrder", [{ ...customer, requiredAt: inHours(5) }], randomUUID(), {
      cart: [{ productId: cakeId, variantId: twoLb.id, qty: 2, unitPrice: 1 }],
    });
    const o = await orderByToken(t);
    expect(o.total).toBe(2 * twoLb.price);
    expect(o.orderNo).toMatch(/^AB-\d{5}$/);
    expect(o.status).toBe("pending");
    const n = await inA((tx) => tx.select().from(notifications));
    expect(n.some((x) => x.title === `New order ${o.orderNo}`)).toBe(true);
  });

  it("refuses orders that don't give the bakery enough time", async () => {
    await expect(shop("placeOrder", [{ ...customer, requiredAt: inHours(0.5) }], randomUUID(), { cart: [{ productId: cakeId, variantId: twoLb.id, qty: 1 }] })).rejects.toThrow(
      /later time/,
    );
  });

  it("a JR number from the customer never marks the order paid; staff verification does", async () => {
    const t = await shop("placeOrder", [{ ...customer, requiredAt: inHours(5) }], randomUUID(), { cart: [{ productId: cakeId, variantId: twoLb.id, qty: 1 }] });
    await shop("submitPayment", [t, { amount: twoLb.price, ref: "JR12345678" }], t);
    let o = await orderByToken(t);
    expect(o.paymentStatus).toBe("submitted");
    expect(o.amountPaid).toBe(0);

    const state = await inA((tx) => loadBakeryState(tx, { userId: cashier.userId }));
    const p = state.payments.find((x) => x.orderId === o.id && x.status === "submitted")!;
    await staff(cashier, "verifyPayment", [p.id]);
    o = await orderByToken(t);
    expect(o.paymentStatus).toBe("paid");
    expect(o.amountPaid).toBe(twoLb.price);
  });

  it("custom cake: quote, accept, verified deposit confirms the order and creates a task", async () => {
    const t = await shop("submitCakeRequest", [
      {
        ...customer,
        requiredAt: inHours(24 * 4),
        cake: { cakeType: "Fondant", flavour: "Vanilla", size: "2 kg", tiers: 2, theme: "Castle", message: "Happy 6th", eggless: false, special: "", refImages: [] },
      },
    ]);
    let o = await orderByToken(t);
    await expect(shop("submitPayment", [t, { amount: 1000, ref: "JR99999999" }], t)).rejects.toThrow(/quote/);
    await staff(owner, "sendQuote", [o.id, { amount: 380000, deposit: 190000, notes: "" }]);
    await shop("respondToQuote", [t, true], t);
    await shop("submitPayment", [t, { amount: 190000, ref: "JR55555555" }], t);
    const state = await inA((tx) => loadBakeryState(tx, { userId: owner.userId }));
    await staff(owner, "verifyPayment", [state.payments.find((x) => x.orderId === o.id)!.id]);
    o = await orderByToken(t);
    expect(o.status).toBe("confirmed");
    expect(o.total).toBe(380000);
    expect(o.paymentStatus).toBe("partially_paid");
    const ts = await inA((tx) => tx.select().from(tasks).where(eq(tasks.orderId, o.id)));
    expect(ts).toHaveLength(1);
  });
});

describe("dashboard actions", () => {
  it("bakers can move orders through the kitchen but not confirm or verify payments", async () => {
    const t = await shop("placeOrder", [{ ...customer, requiredAt: inHours(5) }], randomUUID(), { cart: [{ productId: cakeId, variantId: twoLb.id, qty: 1 }] });
    const o = await orderByToken(t);
    await expect(staff(baker, "setOrderStatus", [o.id, "confirmed"])).rejects.toThrow("forbidden");
    await staff(cashier, "setOrderStatus", [o.id, "confirmed"]);
    await staff(baker, "setOrderStatus", [o.id, "preparing"]);
    await expect(staff(baker, "verifyPayment", [randomUUID()])).rejects.toThrow("forbidden");
  });

  it("refuses status changes that skip the order flow", async () => {
    const t = await shop("placeOrder", [{ ...customer, requiredAt: inHours(5) }], randomUUID(), { cart: [{ productId: cakeId, variantId: twoLb.id, qty: 1 }] });
    const o = await orderByToken(t);
    await expect(staff(owner, "setOrderStatus", [o.id, "completed"])).rejects.toThrow(/already pending/);
  });

  it("completing an order takes its recipe out of stock, once", async () => {
    const t = await shop("placeOrder", [{ ...customer, requiredAt: inHours(5) }], randomUUID(), { cart: [{ productId: cakeId, variantId: twoLb.id, qty: 2 }] });
    const o = await orderByToken(t);
    const before = (await inA((tx) => tx.select().from(ingredients).where(eq(ingredients.id, flourId))))[0].stock;
    for (const s of ["confirmed", "preparing", "ready", "completed"] as const) await staff(owner, "setOrderStatus", [o.id, s]);
    const after = (await inA((tx) => tx.select().from(ingredients).where(eq(ingredients.id, flourId))))[0].stock;
    // 2 lb counts double: 0.25 kg x 2 cakes x 2 = 1 kg
    expect(Math.round((before - after) * 100) / 100).toBe(1);
    const moves = await inA((tx) => tx.select().from(stockMoves).where(eq(stockMoves.orderId, o.id)));
    expect(moves).toHaveLength(1);
    const [task] = await inA((tx) => tx.select().from(tasks).where(eq(tasks.orderId, o.id)));
    expect(task.status).toBe("completed");
  });

  it("walk-in orders are confirmed straight away and a cash payment counts as paid", async () => {
    const id = randomUUID();
    await staff(cashier, "createCounterOrder", [
      { name: "Walk-in", phone: "+97517000099", items: [{ productId: cakeId, name: "x", variant: "2 lb", unitPrice: 1, qty: 1 }], requiredAt: inHours(1), paidCash: true },
    ], id);
    const [o] = await inA((tx) => tx.select().from(orders).where(eq(orders.id, id)));
    expect(o.status).toBe("confirmed");
    expect(o.total).toBe(twoLb.price);
    expect(o.paymentStatus).toBe("paid");
  });
});

describe("isolation of the new tables", () => {
  it("one bakery cannot see or write another bakery's inventory", async () => {
    expect(await inB((tx) => tx.select().from(ingredients))).toHaveLength(0);
    await expectDbError(
      inB((tx) => tx.insert(ingredients).values({ bakeryId: A.bakeryId, name: "Sneaky", unit: "kg" })),
      /row-level security/,
    );
  });

  it("a bakery cannot change its own subscription plan or expiry", async () => {
    await expectDbError(
      inA((tx) => tx.update(bakeries).set({ planId: "plan-pro" }).where(eq(bakeries.id, A.bakeryId))),
      /permission denied/,
    );
    await expectDbError(
      inA((tx) => tx.update(bakeries).set({ subscriptionExpiresAt: new Date(2100, 0, 1) }).where(eq(bakeries.id, A.bakeryId))),
      /permission denied/,
    );
  });

  it("the dashboard data only contains the bakery's own orders", async () => {
    const s = await inB((tx) => loadBakeryState(tx, { userId: B.userId }));
    expect(s.orders).toHaveLength(0);
    expect(s.settings.name).toBe("Beta Bakery");
  });
});

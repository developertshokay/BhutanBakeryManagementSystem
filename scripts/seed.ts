/**
 * Development seed: loads the same sample data as the /demo pages into PostgreSQL:
 * a platform admin, "Druk Sweets" with ~60 days of orders, payments, tasks, inventory and staff,
 * and 13 more bakeries for the Super Admin panel.
 *
 *   pnpm db:seed    seed an empty database (does nothing if Druk Sweets exists)
 *   pnpm db:reset   wipe ALL data and seed again
 *
 * NEVER run against production.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { createDb } from "../src/server/db/pools";
import {
  bakeries,
  bakeryCounters,
  branches,
  categories,
  customCakeRequests,
  customers,
  ingredients,
  memberships,
  notifications,
  orderImages,
  orderItems,
  orderStatusHistory,
  orders,
  paymentQrCodes,
  payments,
  productVariants,
  products,
  recipeItems,
  stockMoves,
  subscriptionInvoices,
  suppliers,
  supportTickets,
  tasks,
  userCredentials,
  users,
} from "../src/server/db/schema";
import { hashPassword } from "../src/server/auth/password";
import { createSeed } from "../src/demo/seed";
import { orderPrefixFromName, slugify } from "../src/lib/slug";
import type { Dzongkhag } from "../src/lib/constants";

const PASSWORD = process.env.SEED_PASSWORD ?? "bakery-demo-123";
const FRESH = process.argv.includes("--fresh");

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed in production");
  const { db, pool } = createDb(process.env.DATABASE_ADMIN_URL!, 2);

  if (FRESH) {
    // Everything hangs off users and bakeries; CASCADE empties the rest. Plans (reference data) stay.
    await db.execute(sql`TRUNCATE users, bakeries RESTART IDENTITY CASCADE`);
    console.log("• wiped all data");
  } else {
    const [exists] = await db.select({ id: bakeries.id }).from(bakeries).where(eq(bakeries.slug, "druk-sweets"));
    if (exists) {
      console.log("Druk Sweets already exists. Run `pnpm db:reset` to wipe and seed again.");
      await pool.end();
      return;
    }
  }

  const S = createSeed(new Date());
  const hash = await hashPassword(PASSWORD);
  const ids = new Map<string, string>();
  /** Demo ids ("p-bf", "o-12") -> database UUIDs. */
  const m = (k: string) => {
    if (!ids.has(k)) ids.set(k, randomUUID());
    return ids.get(k)!;
  };
  const mOpt = (k?: string | null) => (k ? m(k) : null);
  const d = (iso?: string) => (iso ? new Date(iso) : undefined);

  async function createUser(name: string, phone: string, isPlatformAdmin = false) {
    const [u] = await db.insert(users).values({ name, phone, isPlatformAdmin }).returning({ id: users.id });
    await db.insert(userCredentials).values({ userId: u.id, passwordHash: hash });
    return u.id;
  }

  await createUser("Platform Admin", "+97517000001", true);

  /* ---------------- all bakeries on the platform ---------------- */
  for (const pb of S.platform.bakeries) {
    const isMain = pb.id === "pb-1";
    const s = S.settings;
    await db.insert(bakeries).values({
      id: m(pb.id),
      slug: isMain ? s.slug : slugify(pb.name),
      name: pb.name,
      dzongkhag: pb.dzongkhag as Dzongkhag,
      orderPrefix: isMain ? "DS" : orderPrefixFromName(pb.name),
      status: pb.status,
      planId: pb.planId,
      subscriptionExpiresAt: new Date(pb.expiresAt),
      createdAt: new Date(pb.joinedAt),
      phone: isMain ? s.phone : pb.phone,
      ...(isMain
        ? {
            tagline: s.tagline, description: s.about, whatsapp: s.whatsapp, email: s.email, address: s.address,
            openingHours: s.hours, pickupEnabled: s.pickup, deliveryEnabled: s.delivery, deliveryFee: s.deliveryFee,
            deliveryNotes: s.deliveryArea, minLeadHours: s.minLeadHours, customCakeLeadDays: s.cakeLeadDays,
            acceptsCustomCakes: s.acceptsCustomCakes, brandColor: s.brandColor,
          }
        : { tagline: `Fresh bakes in ${pb.dzongkhag}` }),
    });
    if (!isMain) {
      const ownerId = await createUser(pb.owner, pb.phone);
      const [br] = await db.insert(branches).values({ bakeryId: m(pb.id), name: "Main branch", isMain: true }).returning({ id: branches.id });
      await db.insert(memberships).values({ bakeryId: m(pb.id), userId: ownerId, role: "owner", branchId: br.id });
    }
  }

  /* ---------------- Druk Sweets in full ---------------- */
  const B = m("pb-1");
  for (const [i, b] of S.branches.entries()) {
    await db.insert(branches).values({ id: m(b.id), bakeryId: B, name: b.name, address: b.address, isMain: i === 0 });
  }
  for (const st of S.staff) {
    const userId = await createUser(st.name, st.phone);
    ids.set(st.id, userId);
    await db.insert(memberships).values({ bakeryId: B, userId, role: st.role, isActive: st.active, branchId: m(st.branchId) });
  }
  const owner = m("s-pema");
  const canVerify = new Set(S.staff.filter((s) => s.role !== "baker").map((s) => s.id));

  await db.insert(categories).values(S.categories.map((c, i) => ({ id: m(c.id), bakeryId: B, name: c.name, slug: slugify(c.name), art: c.art, sortOrder: i })));
  await db.insert(suppliers).values(S.suppliers.map((s) => ({ id: m(s.id), bakeryId: B, name: s.name, phone: s.phone, supplies: s.supplies })));
  await db.insert(ingredients).values(
    S.ingredients.map((i) => ({
      id: m(i.id), bakeryId: B, name: i.name, unit: i.unit, stock: i.stock, lowAt: i.lowAt, costPerUnit: i.costPerUnit,
      supplierId: mOpt(i.supplierId), expiresOn: i.expiry ? i.expiry.slice(0, 10) : null,
    })),
  );
  const variantIds = new Map<string, string>(); // `${productId}|${variantName}` -> uuid
  for (const [i, p] of S.products.entries()) {
    await db.insert(products).values({
      id: m(p.id), bakeryId: B, categoryId: mOpt(p.categoryId), name: p.name, slug: slugify(p.name), description: p.description,
      price: p.variants[0]?.price ?? p.price, isAvailable: p.available, isDailySpecial: p.special, isArchived: p.archived,
      art: p.art, hue: p.hue, sortOrder: i,
    });
    for (const [vi, v] of p.variants.entries()) {
      variantIds.set(`${p.id}|${v.name}`, m(v.id));
      await db.insert(productVariants).values({ id: m(v.id), bakeryId: B, productId: m(p.id), name: v.name, price: v.price, sortOrder: vi });
    }
    if (p.recipe.length) {
      await db.insert(recipeItems).values(p.recipe.map((r) => ({ bakeryId: B, productId: m(p.id), ingredientId: m(r.ingredientId), quantity: r.qty })));
    }
  }
  await db.insert(customers).values(
    S.customers.map((c) => ({ id: m(c.id), bakeryId: B, name: c.name, phone: c.phone, notes: c.notes || null, preferences: c.preferences || null, createdAt: new Date(c.createdAt) })),
  );

  for (const o of S.orders) {
    const subtotal = o.items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
    const at = (st: string) => d(o.history.find((h) => h.status === st)?.at);
    await db.insert(orders).values({
      id: m(o.id), bakeryId: B, branchId: m(o.branchId), orderNo: o.orderNo, publicToken: randomUUID(), customerId: m(o.customerId),
      customerName: o.customerName, customerPhone: o.phone, type: o.type, fulfilment: o.fulfilment, deliveryAddress: o.address ?? null,
      requiredAt: new Date(o.requiredAt), status: o.status, subtotal, deliveryFee: o.deliveryFee, discount: o.discount, total: o.total,
      assignedTo: mOpt(o.assignedTo), instructions: o.instructions ?? null, internalNotes: o.internalNotes ?? null, cancelReason: o.cancelReason ?? null,
      stockDeducted: !!o.stockDeducted, confirmedAt: at("confirmed"), completedAt: at("completed"), createdAt: new Date(o.createdAt),
    });
    await db.insert(orderItems).values(
      o.items.map((i) => ({
        bakeryId: B, orderId: m(o.id), productId: mOpt(i.productId), variantId: i.productId && i.variant ? (variantIds.get(`${i.productId}|${i.variant}`) ?? null) : null,
        name: i.name, variantName: i.variant ?? null, unitPrice: i.unitPrice, quantity: i.qty, lineTotal: i.unitPrice * i.qty,
      })),
    );
    await db.insert(orderStatusHistory).values(
      o.history.map((h, i) => ({
        bakeryId: B, orderId: m(o.id), fromStatus: i ? o.history[i - 1].status : null, toStatus: h.status, changedBy: mOpt(h.by), note: h.note ?? null, createdAt: new Date(h.at),
      })),
    );
    if (o.cake) {
      const c = o.cake;
      await db.insert(customCakeRequests).values({
        bakeryId: B, orderId: m(o.id), cakeType: c.cakeType, flavour: c.flavour, size: c.size, tiers: c.tiers, theme: c.theme || null,
        messageOnCake: c.message || null, isEggless: c.eggless, specialRequirements: c.special || null, quoteAmount: c.quoteAmount ?? null,
        depositAmount: c.deposit ?? null, quoteNotes: c.quoteNotes ?? null, quoteStatus: c.quoteStatus, quotedBy: c.quotedAt ? owner : null, quotedAt: d(c.quotedAt),
      });
      if (c.refImages.length) await db.insert(orderImages).values(c.refImages.map((k) => ({ bakeryId: B, orderId: m(o.id), storageKey: k })));
    }
  }

  for (const p of S.payments) {
    // Only owners, managers and cashiers may verify (the database enforces this).
    const verifier = p.status === "verified" ? (p.verifiedBy && canVerify.has(p.verifiedBy) ? m(p.verifiedBy) : owner) : null;
    await db.insert(payments).values({
      id: m(p.id), bakeryId: B, orderId: m(p.orderId), kind: p.kind, method: p.method, amount: p.amount, referenceNo: p.ref ?? null,
      status: p.status, submittedByCustomer: p.byCustomer,
      recordedBy: p.byCustomer ? null : verifier, verifiedBy: verifier, verifiedAt: verifier ? new Date(p.verifiedAt ?? p.createdAt) : null,
      rejectionReason: p.rejectionReason ?? null, note: p.note ?? null, createdAt: new Date(p.createdAt),
    });
  }

  if (S.tasks.length) {
    await db.insert(tasks).values(
      S.tasks.map((t) => ({
        id: m(t.id), bakeryId: B, orderId: mOpt(t.orderId), title: t.title, notes: t.notes || null, assignedTo: mOpt(t.assignedTo),
        dueAt: new Date(t.dueAt), priority: t.priority, status: t.status, source: t.source, createdBy: owner,
        completedAt: d(t.completedAt), createdAt: new Date(t.createdAt),
      })),
    );
  }
  await db.insert(stockMoves).values(
    S.stockMoves.map((sm) => ({ bakeryId: B, ingredientId: m(sm.ingredientId), type: sm.type, quantity: sm.qty, cost: sm.cost ?? null, note: sm.note, createdBy: owner, createdAt: new Date(sm.at) })),
  );
  await db.insert(paymentQrCodes).values(
    S.qrCodes.map((q, i) => ({ bakeryId: B, label: q.label, accountName: q.accountName, accountNo: q.accountNo, isActive: q.active, sortOrder: i })),
  );
  await db.insert(notifications).values(
    S.notifications.map((n) => ({
      bakeryId: B, kind: n.kind, title: n.title, body: n.body, href: n.href.replace(/^\/demo\/app/, "/app"), createdAt: new Date(n.at), readAt: n.read ? new Date(n.at) : null,
    })),
  );
  await db.insert(bakeryCounters).values({ bakeryId: B, name: "order", value: S.counter });

  /* ---------------- billing and support ---------------- */
  await db.insert(subscriptionInvoices).values(
    S.platform.invoices.map((i) => ({
      bakeryId: m(i.bakeryId), planId: i.planId, months: i.months, amount: i.amount, status: i.status, referenceNo: i.ref ?? null,
      issuedAt: new Date(i.issuedAt), paidAt: d(i.paidAt),
    })),
  );
  await db.insert(supportTickets).values(
    S.platform.tickets.map((t) => ({
      bakeryId: m(t.bakeryId), subject: t.subject, body: t.body, status: t.status, priority: t.priority, replies: t.replies, createdAt: new Date(t.createdAt),
    })),
  );

  console.log(`✓ Seeded ${S.platform.bakeries.length} bakeries, ${S.orders.length} orders for Druk Sweets.
  Password for all accounts: ${PASSWORD}
  Super Admin ........ 17000001  -> http://localhost:3000/admin
  Owner (Druk Sweets)  17000002  -> http://localhost:3000/app
  Cashier ............ 17000003
  Baker .............. 17000004
  Ordering page ...... http://localhost:3000/druk-sweets`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

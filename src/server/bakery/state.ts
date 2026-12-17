import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNull, notInArray, or, sum } from "drizzle-orm";
import type { Tx } from "@/server/db/tenant";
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
  plans,
  productImages,
  productVariants,
  products,
  recipeItems,
  stockMoves,
  subscriptionInvoices,
  suppliers as supplierTable,
  supportTickets,
  tasks,
  users,
} from "@/server/db/schema";
import { fileUrl } from "@/server/files";
import type {
  Art,
  BakerySettings,
  DemoState,
  Order,
  Payment,
  PlatformBakery,
  Plan,
  Weekday,
} from "@/demo/types";

const DAY = 86_400_000;
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : undefined);
const or_ = <T,>(v: T | null | undefined) => (v === null ? undefined : v);

export const DEFAULT_HOURS: BakerySettings["hours"] = Object.fromEntries(
  (["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as Weekday[]).map((d) => [d, { open: "08:00", close: "20:00", closed: false }]),
) as BakerySettings["hours"];

export type BakeryRow = typeof bakeries.$inferSelect;

export function settingsFromRow(b: BakeryRow): BakerySettings {
  return {
    name: b.name,
    slug: b.slug,
    tagline: b.tagline ?? "",
    about: b.description ?? "",
    phone: b.phone ?? "",
    whatsapp: b.whatsapp ?? "",
    email: b.email ?? "",
    address: b.address ?? "",
    dzongkhag: b.dzongkhag ?? "",
    hours: b.openingHours ?? DEFAULT_HOURS,
    pickup: b.pickupEnabled,
    delivery: b.deliveryEnabled,
    deliveryFee: b.deliveryFee,
    deliveryArea: b.deliveryNotes ?? "",
    minLeadHours: b.minLeadHours,
    cakeLeadDays: b.customCakeLeadDays,
    acceptsCustomCakes: b.acceptsCustomCakes,
    brandColor: b.brandColor,
    logo: fileUrl(b.logoKey),
    orderPrefix: b.orderPrefix,
  };
}

export function planFromRow(p: typeof plans.$inferSelect): Plan {
  return { id: p.id, name: p.name, priceMonthly: p.priceMonthly, branches: p.maxBranches, staff: p.maxStaff, features: p.features };
}

/** Menu: categories and products (with variants, photos and recipes). */
export async function loadMenu(tx: Tx, opts: { withRecipes: boolean; includeArchived: boolean }) {
  const cats = await tx.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.sortOrder), asc(categories.name));
  const prods = await tx
    .select()
    .from(products)
    .where(opts.includeArchived ? undefined : eq(products.isArchived, false))
    .orderBy(asc(products.sortOrder), asc(products.name));
  const variants = await tx.select().from(productVariants).orderBy(asc(productVariants.sortOrder));
  const images = await tx.select().from(productImages).orderBy(asc(productImages.sortOrder));
  const recipes = opts.withRecipes ? await tx.select().from(recipeItems) : [];
  return {
    categories: cats.map((c) => ({ id: c.id, name: c.name, art: c.art as Art })),
    products: prods.map((p) => ({
      id: p.id,
      name: p.name,
      categoryId: p.categoryId ?? "",
      description: p.description ?? "",
      price: p.price,
      variants: variants.filter((v) => v.productId === p.id).map((v) => ({ id: v.id, name: v.name, price: v.price })),
      available: p.isAvailable,
      special: p.isDailySpecial,
      archived: p.isArchived,
      art: p.art as Art,
      hue: p.hue,
      images: images.filter((i) => i.productId === p.id).map((i) => fileUrl(i.storageKey)!),
      recipe: recipes.filter((r) => r.productId === p.id).map((r) => ({ ingredientId: r.ingredientId, qty: r.quantity })),
    })),
  };
}

/** Full orders (items, history, cake details, photos) for the given order rows. */
export async function hydrateOrders(tx: Tx, rows: (typeof orders.$inferSelect)[], idOf: (o: typeof orders.$inferSelect) => string = (o) => o.id): Promise<Order[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((o) => o.id);
  const items = await tx.select().from(orderItems).where(inArray(orderItems.orderId, ids));
  const history = await tx.select().from(orderStatusHistory).where(inArray(orderStatusHistory.orderId, ids)).orderBy(asc(orderStatusHistory.createdAt));
  const cakes = await tx.select().from(customCakeRequests).where(inArray(customCakeRequests.orderId, ids));
  const imgs = await tx.select().from(orderImages).where(inArray(orderImages.orderId, ids)).orderBy(asc(orderImages.createdAt));
  return rows.map((o) => {
    const cake = cakes.find((c) => c.orderId === o.id);
    return {
      id: idOf(o),
      orderNo: o.orderNo,
      type: o.type,
      customerId: o.customerId,
      customerName: o.customerName,
      phone: o.customerPhone,
      fulfilment: o.fulfilment,
      address: or_(o.deliveryAddress),
      requiredAt: o.requiredAt.toISOString(),
      createdAt: o.createdAt.toISOString(),
      status: o.status,
      items: items
        .filter((i) => i.orderId === o.id)
        .map((i) => ({ productId: i.productId, name: i.name, variant: or_(i.variantName), unitPrice: i.unitPrice, qty: i.quantity })),
      deliveryFee: o.deliveryFee,
      discount: o.discount,
      total: o.total,
      assignedTo: or_(o.assignedTo),
      instructions: or_(o.instructions),
      internalNotes: or_(o.internalNotes),
      cancelReason: or_(o.cancelReason),
      history: history
        .filter((h) => h.orderId === o.id)
        .map((h) => ({ status: h.toStatus, at: h.createdAt.toISOString(), by: h.changedBy, note: or_(h.note) })),
      cake: cake
        ? {
            cakeType: cake.cakeType,
            flavour: cake.flavour,
            size: cake.size,
            tiers: cake.tiers,
            theme: cake.theme ?? "",
            message: cake.messageOnCake ?? "",
            eggless: cake.isEggless,
            special: cake.specialRequirements ?? "",
            refImages: imgs.filter((i) => i.orderId === o.id).map((i) => fileUrl(i.storageKey)!),
            quoteAmount: or_(cake.quoteAmount),
            deposit: or_(cake.depositAmount),
            quoteNotes: or_(cake.quoteNotes),
            quoteStatus: cake.quoteStatus,
            quotedAt: iso(cake.quotedAt),
          }
        : undefined,
      branchId: o.branchId ?? "",
      stockDeducted: o.stockDeducted,
    };
  });
}

export function paymentFromRow(p: typeof payments.$inferSelect, orderId = p.orderId): Payment {
  return {
    id: p.id,
    orderId,
    kind: p.kind,
    method: p.method,
    amount: p.amount,
    ref: or_(p.referenceNo),
    screenshot: fileUrl(p.screenshotKey),
    status: p.status,
    byCustomer: p.submittedByCustomer,
    createdAt: p.createdAt.toISOString(),
    verifiedBy: or_(p.verifiedBy),
    verifiedAt: iso(p.verifiedAt),
    rejectionReason: or_(p.rejectionReason),
    note: or_(p.note),
  };
}

/** Order activity and staff count for a bakery's platform record. */
export async function bakeryActivity(tx: Tx, bakeryId: string, since: Date) {
  const [act] = await tx
    .select({ n: count(), value: sum(orders.total) })
    .from(orders)
    .where(and(eq(orders.bakeryId, bakeryId), gte(orders.createdAt, since), notInArray(orders.status, ["cancelled", "rejected"])));
  const [st] = await tx.select({ n: count() }).from(memberships).where(and(eq(memberships.bakeryId, bakeryId), eq(memberships.isActive, true)));
  return { orders30d: act.n, revenue30d: Number(act.value ?? 0), staff: st.n };
}

/**
 * Everything the bakery dashboard shows, for the bakery set on this tenant transaction.
 * Old finished orders (older than ~4 months) are left out to keep the payload small.
 */
export async function loadBakeryState(tx: Tx, me: { userId: string }, now = new Date()): Promise<DemoState> {
  const [b] = await tx.select().from(bakeries).limit(1);
  if (!b) throw new Error("bakery not visible in this transaction");

  const menu = await loadMenu(tx, { withRecipes: true, includeArchived: true });
  const branchRows = await tx.select().from(branches).where(eq(branches.isActive, true)).orderBy(desc(branches.isMain), asc(branches.name));
  const mainBranch = branchRows[0]?.id ?? "";

  const staffRows = await tx
    .select({ userId: users.id, name: users.name, phone: users.phone, userActive: users.isActive, role: memberships.role, active: memberships.isActive, branchId: memberships.branchId })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .orderBy(asc(memberships.createdAt));

  const since = new Date(now.getTime() - 120 * DAY);
  const orderRows = await tx
    .select()
    .from(orders)
    .where(or(gte(orders.requiredAt, since), inArray(orders.status, ["pending", "confirmed", "preparing", "ready"])))
    .orderBy(asc(orders.requiredAt));
  const orderList = await hydrateOrders(tx, orderRows);
  const ids = orderRows.map((o) => o.id);
  const paymentRows = ids.length ? await tx.select().from(payments).where(inArray(payments.orderId, ids)).orderBy(asc(payments.createdAt)) : [];

  const customerRows = await tx.select().from(customers).orderBy(asc(customers.createdAt));
  const taskRows = await tx
    .select()
    .from(tasks)
    .where(or(isNull(tasks.completedAt), gte(tasks.completedAt, since)))
    .orderBy(asc(tasks.dueAt));
  const supplierRows = await tx.select().from(supplierTable).orderBy(asc(supplierTable.name));
  const ingredientRows = await tx.select().from(ingredients).orderBy(asc(ingredients.name));
  const moveRows = await tx
    .select()
    .from(stockMoves)
    .where(gte(stockMoves.createdAt, new Date(now.getTime() - 90 * DAY)))
    .orderBy(desc(stockMoves.createdAt));
  const qrRows = await tx.select().from(paymentQrCodes).orderBy(asc(paymentQrCodes.sortOrder), asc(paymentQrCodes.createdAt));
  const notes = await tx.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(30);
  const [counter] = await tx.select({ value: bakeryCounters.value }).from(bakeryCounters).where(eq(bakeryCounters.name, "order"));

  const planRows = await tx.select().from(plans).orderBy(asc(plans.sortOrder));
  const invoiceRows = await tx.select().from(subscriptionInvoices).orderBy(desc(subscriptionInvoices.issuedAt));
  const ticketRows = await tx.select().from(supportTickets).orderBy(desc(supportTickets.createdAt));
  const owner = staffRows.find((s) => s.role === "owner");
  const activity = await bakeryActivity(tx, b.id, new Date(now.getTime() - 30 * DAY));
  const platformMe: PlatformBakery = {
    id: b.id,
    name: b.name,
    slug: b.slug,
    dzongkhag: b.dzongkhag ?? "",
    owner: owner?.name ?? "",
    phone: owner?.phone ?? b.phone ?? "",
    status: b.status,
    planId: b.planId,
    expiresAt: b.subscriptionExpiresAt.toISOString(),
    joinedAt: b.createdAt.toISOString(),
    ...activity,
  };

  return {
    version: 0,
    settings: settingsFromRow(b),
    branches: branchRows.map((r) => ({ id: r.id, name: r.name, address: r.address ?? "" })),
    categories: menu.categories,
    products: menu.products,
    staff: staffRows.map((s) => ({
      id: s.userId,
      name: s.name,
      phone: s.phone ?? "",
      role: s.role,
      active: s.active && s.userActive,
      branchId: s.branchId ?? mainBranch,
    })),
    customers: customerRows.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      notes: c.notes ?? "",
      preferences: c.preferences ?? "",
      createdAt: c.createdAt.toISOString(),
    })),
    orders: orderList,
    payments: paymentRows.map((p) => paymentFromRow(p)),
    tasks: taskRows.map((t) => ({
      id: t.id,
      title: t.title,
      notes: t.notes ?? "",
      orderId: or_(t.orderId),
      assignedTo: or_(t.assignedTo),
      dueAt: (t.dueAt ?? t.createdAt).toISOString(),
      priority: t.priority,
      status: t.status,
      source: t.source,
      createdAt: t.createdAt.toISOString(),
      completedAt: iso(t.completedAt),
    })),
    suppliers: supplierRows.map((s) => ({ id: s.id, name: s.name, phone: s.phone ?? "", supplies: s.supplies ?? "" })),
    ingredients: ingredientRows.map((i) => ({
      id: i.id,
      name: i.name,
      unit: i.unit,
      stock: i.stock,
      lowAt: i.lowAt,
      costPerUnit: i.costPerUnit,
      supplierId: or_(i.supplierId),
      expiry: i.expiresOn ? `${i.expiresOn}T06:00:00.000Z` : undefined,
    })),
    stockMoves: moveRows.map((m) => ({
      id: m.id,
      ingredientId: m.ingredientId,
      type: m.type,
      qty: m.quantity,
      at: m.createdAt.toISOString(),
      note: m.note ?? "",
      cost: or_(m.cost),
    })),
    qrCodes: qrRows.map((q) => ({
      id: q.id,
      label: q.label,
      accountName: q.accountName ?? "",
      accountNo: q.accountNo ?? "",
      active: q.isActive,
      image: fileUrl(q.storageKey),
    })),
    notifications: notes.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, href: n.href, at: n.createdAt.toISOString(), read: !!n.readAt })),
    counter: counter?.value ?? 0,
    viewAs: me.userId,
    cart: [],
    myOrders: [],
    platform: {
      bakeries: [platformMe],
      plans: planRows.map(planFromRow),
      invoices: invoiceRows.map((i) => ({
        id: i.id,
        bakeryId: i.bakeryId,
        planId: i.planId,
        amount: i.amount,
        months: i.months,
        status: i.status,
        ref: or_(i.referenceNo),
        issuedAt: i.issuedAt.toISOString(),
        paidAt: iso(i.paidAt),
      })),
      tickets: ticketRows.map((t) => ({
        id: t.id,
        bakeryId: t.bakeryId,
        subject: t.subject,
        body: t.body,
        status: t.status,
        priority: t.priority,
        createdAt: t.createdAt.toISOString(),
        replies: t.replies,
      })),
    },
  };
}


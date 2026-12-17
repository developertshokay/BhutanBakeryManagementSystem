import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, gte, notInArray, sql, sum } from "drizzle-orm";
import { z } from "zod";
import { systemDb } from "@/server/db/system";
import { bakeries, memberships, orders, plans, platformAuditLog, subscriptionInvoices, supportTickets, users } from "@/server/db/schema";
import { DZONGKHAGS } from "@/lib/constants";
import { isValidBakerySlug, slugify } from "@/lib/slug";
import { planFromRow } from "@/server/bakery/state";
import { ActionError } from "@/server/bakery/ops";
import { registerBakery } from "@/server/platform/signup";
import type { DemoState, PlatformBakery } from "@/demo/types";
import { setBakeryStatus } from "./bakeries";

const DAY = 86_400_000;

/** The Super Admin panel's data. Uses the system connection: it spans all bakeries. */
export async function loadPlatformState(now = new Date()): Promise<DemoState> {
  const db = systemDb();
  const since = new Date(now.getTime() - 30 * DAY);
  const rows = await db.select().from(bakeries).orderBy(desc(bakeries.createdAt));
  const owners = await db
    .select({ bakeryId: memberships.bakeryId, name: users.name, phone: users.phone })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.role, "owner"))
    .orderBy(asc(memberships.createdAt));
  const activity = await db
    .select({ bakeryId: orders.bakeryId, n: count(), value: sum(orders.total) })
    .from(orders)
    .where(and(gte(orders.createdAt, since), notInArray(orders.status, ["cancelled", "rejected"])))
    .groupBy(orders.bakeryId);
  const staff = await db
    .select({ bakeryId: memberships.bakeryId, n: count() })
    .from(memberships)
    .where(eq(memberships.isActive, true))
    .groupBy(memberships.bakeryId);
  const planRows = await db.select().from(plans).orderBy(asc(plans.sortOrder));
  const invoices = await db.select().from(subscriptionInvoices).orderBy(desc(subscriptionInvoices.issuedAt));
  const tickets = await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt));

  const list: PlatformBakery[] = rows.map((b) => {
    const owner = owners.find((o) => o.bakeryId === b.id);
    const act = activity.find((a) => a.bakeryId === b.id);
    return {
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
      orders30d: act?.n ?? 0,
      revenue30d: Number(act?.value ?? 0),
      staff: staff.find((s) => s.bakeryId === b.id)?.n ?? 0,
    };
  });

  return {
    ...emptyState(),
    platform: {
      bakeries: list,
      plans: planRows.map(planFromRow),
      invoices: invoices.map((i) => ({
        id: i.id,
        bakeryId: i.bakeryId,
        planId: i.planId,
        amount: i.amount,
        months: i.months,
        status: i.status,
        ref: i.referenceNo ?? undefined,
        issuedAt: i.issuedAt.toISOString(),
        paidAt: i.paidAt?.toISOString(),
      })),
      tickets: tickets.map((t) => ({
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

function emptyState(): DemoState {
  return {
    version: 0,
    settings: {
      name: "", slug: "", tagline: "", about: "", phone: "", whatsapp: "", email: "", address: "", dzongkhag: "",
      hours: Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, { open: "08:00", close: "20:00", closed: false }])) as DemoState["settings"]["hours"],
      pickup: true, delivery: false, deliveryFee: 0, deliveryArea: "", minLeadHours: 2, cakeLeadDays: 2, acceptsCustomCakes: true, brandColor: "#b45309",
    },
    branches: [], categories: [], products: [], staff: [], customers: [], orders: [], payments: [], tasks: [],
    suppliers: [], ingredients: [], stockMoves: [], qrCodes: [], notifications: [], counter: 0, viewAs: "", cart: [], myOrders: [],
    platform: { bakeries: [], plans: [], invoices: [], tickets: [] },
  };
}

async function audit(actorUserId: string, action: string, bakeryId: string | null, data: Record<string, unknown>) {
  await systemDb().insert(platformAuditLog).values({ actorUserId, action, bakeryId, data });
}

const id = z.uuid();
const planId = z.string().regex(/^plan-[a-z]+$/);
const ref = z.string().trim().min(5, "Enter the JR number").max(40);

type AdminHandler = { args: z.ZodType; run: (adminId: string, input: never) => Promise<string | void> };

export const ADMIN_HANDLERS: Record<string, AdminHandler> = {
  setBakeryStatus: {
    args: z.tuple([id, z.enum(["pending", "active", "suspended", "deactivated"])]),
    run: async (adminId, [bakeryId, status]: [string, "pending" | "active" | "suspended" | "deactivated"]) => {
      try {
        await setBakeryStatus(adminId, bakeryId, status);
      } catch (e) {
        throw new ActionError(e instanceof Error ? e.message : "Could not change status.");
      }
    },
  },

  registerBakery: {
    args: z.tuple([z.object({ name: z.string().trim().min(2).max(80), dzongkhag: z.enum(DZONGKHAGS), owner: z.string().trim().min(2).max(80), phone: z.string(), planId })]),
    run: async (adminId, [input]: [{ name: string; dzongkhag: (typeof DZONGKHAGS)[number]; owner: string; phone: string; planId: string }]) => {
      const db = systemDb();
      let slug = slugify(input.name);
      if (!isValidBakerySlug(slug)) slug = `${slug || "bakery"}-bt`.slice(0, 40);
      for (let n = 2; (await db.select({ id: bakeries.id }).from(bakeries).where(eq(bakeries.slug, slug))).length; n++) {
        slug = `${slugify(input.name).slice(0, 36)}-${n}`;
      }
      const password = `bk-${randomBytes(5).toString("hex")}`;
      const r = await registerBakery(db, { bakeryName: input.name, slug, dzongkhag: input.dzongkhag, ownerName: input.owner, phone: input.phone, email: "", password }).catch((e) => {
        throw new ActionError(e instanceof Error ? e.message : "Could not register the bakery.");
      });
      await db.update(bakeries).set({ status: "active", planId: input.planId }).where(eq(bakeries.id, r.bakeryId));
      await audit(adminId, "bakery.registered_by_admin", r.bakeryId, { slug, planId: input.planId });
      return `${input.name} is live at /${slug}. Owner login: ${input.phone} · temporary password: ${password}`;
    },
  },

  changePlan: {
    args: z.tuple([id, planId]),
    run: async (adminId, [bakeryId, plan]: [string, string]) => {
      await systemDb().update(bakeries).set({ planId: plan }).where(eq(bakeries.id, bakeryId));
      await audit(adminId, "bakery.plan_changed", bakeryId, { planId: plan });
    },
  },

  recordSubscriptionPayment: {
    args: z.tuple([id, z.number().int().min(1).max(24), ref]),
    run: async (adminId, [bakeryId, months, jr]: [string, number, string]) => {
      await systemDb().transaction(async (tx) => {
        const [b] = await tx.select().from(bakeries).where(eq(bakeries.id, bakeryId)).for("update");
        if (!b) throw new ActionError("Bakery not found.");
        const [plan] = await tx.select().from(plans).where(eq(plans.id, b.planId));
        const base = Math.max(Date.now(), b.subscriptionExpiresAt.getTime());
        await tx
          .update(bakeries)
          .set({ subscriptionExpiresAt: new Date(base + months * 30 * DAY), ...(b.status === "suspended" ? { status: "active" as const } : {}) })
          .where(eq(bakeries.id, bakeryId));
        await tx.insert(subscriptionInvoices).values({
          bakeryId, planId: b.planId, months, amount: plan.priceMonthly * months, status: "paid", referenceNo: jr.toUpperCase(), paidAt: new Date(), recordedBy: adminId,
        });
        await tx.insert(platformAuditLog).values({ actorUserId: adminId, bakeryId, action: "subscription.paid", data: { months, ref: jr } });
      });
    },
  },

  markInvoicePaid: {
    args: z.tuple([id, ref]),
    run: async (adminId, [invoiceId, jr]: [string, string]) => {
      const [inv] = await systemDb()
        .update(subscriptionInvoices)
        .set({ status: "paid", referenceNo: jr.toUpperCase(), paidAt: new Date(), recordedBy: adminId })
        .where(and(eq(subscriptionInvoices.id, invoiceId), sql`${subscriptionInvoices.status} <> 'paid'`))
        .returning();
      if (!inv) throw new ActionError("This invoice is already paid.");
      await audit(adminId, "invoice.paid", inv.bakeryId, { invoiceId, ref: jr });
    },
  },

  setTicketStatus: {
    args: z.tuple([id, z.enum(["open", "in_progress", "resolved"])]),
    run: async (_adminId, [ticketId, status]: [string, "open" | "in_progress" | "resolved"]) => {
      await systemDb().update(supportTickets).set({ status }).where(eq(supportTickets.id, ticketId));
    },
  },

  replyTicket: {
    args: z.tuple([id, z.string().trim().min(1).max(4000)]),
    run: async (_adminId, [ticketId, body]: [string, string]) => {
      const reply = { by: "Support", at: new Date().toISOString(), body };
      await systemDb()
        .update(supportTickets)
        .set({
          replies: sql`${supportTickets.replies} || ${JSON.stringify([reply])}::jsonb`,
          status: sql`CASE WHEN ${supportTickets.status} = 'open' THEN 'in_progress' ELSE ${supportTickets.status} END`,
        })
        .where(eq(supportTickets.id, ticketId));
    },
  },
};

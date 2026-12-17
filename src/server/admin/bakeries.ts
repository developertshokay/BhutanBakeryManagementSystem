import "server-only";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { systemDb } from "@/server/db/system";
import { bakeries, memberships, orders, platformAuditLog, users } from "@/server/db/schema";

export type BakeryStatus = (typeof bakeries.$inferSelect)["status"];

/** All bakeries with owner contact and order counts, newest first. */
export async function listBakeries() {
  const ownerUser = sql`(SELECT u.name || ' · ' || coalesce(u.phone, u.email)
      FROM ${memberships} m JOIN ${users} u ON u.id = m.user_id
      WHERE m.bakery_id = bakeries.id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1)`;
  const orderCount = sql<number>`(SELECT count(*) FROM ${orders} o WHERE o.bakery_id = bakeries.id)`;

  return systemDb()
    .select({
      id: bakeries.id,
      name: bakeries.name,
      slug: bakeries.slug,
      dzongkhag: bakeries.dzongkhag,
      status: bakeries.status,
      createdAt: bakeries.createdAt,
      owner: ownerUser.mapWith(String),
      orders: orderCount.mapWith(Number),
    })
    .from(bakeries)
    .orderBy(desc(bakeries.createdAt));
}

export async function platformCounts() {
  const rows = await systemDb()
    .select({ status: bakeries.status, n: count() })
    .from(bakeries)
    .groupBy(bakeries.status);
  const by = Object.fromEntries(rows.map((r) => [r.status, r.n])) as Partial<Record<BakeryStatus, number>>;
  return { total: rows.reduce((s, r) => s + r.n, 0), ...by };
}

const ALLOWED: Record<BakeryStatus, BakeryStatus[]> = {
  pending: ["active", "deactivated"],
  active: ["suspended", "deactivated"],
  suspended: ["active", "deactivated"],
  deactivated: ["active"],
};

export async function setBakeryStatus(actorUserId: string, bakeryId: string, status: BakeryStatus) {
  return systemDb().transaction(async (tx) => {
    const [b] = await tx.select({ status: bakeries.status }).from(bakeries).where(eq(bakeries.id, bakeryId)).for("update");
    if (!b) throw new Error("Bakery not found");
    if (!ALLOWED[b.status].includes(status)) throw new Error(`Cannot change ${b.status} to ${status}`);
    await tx.update(bakeries).set({ status }).where(and(eq(bakeries.id, bakeryId)));
    await tx.insert(platformAuditLog).values({
      actorUserId,
      bakeryId,
      action: "bakery.status_changed",
      data: { from: b.status, to: status },
    });
  });
}

export { ALLOWED as BAKERY_STATUS_TRANSITIONS };

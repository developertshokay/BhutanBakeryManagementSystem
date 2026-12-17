import "server-only";
import { and, count, eq, gte, inArray, lt, ne } from "drizzle-orm";
import { withTenant } from "@/server/db/tenant";
import { bakeries, memberships, orders, payments, paymentQrCodes, products, tasks } from "@/server/db/schema";
import { bhutanDateKey, bhutanDayRange } from "@/lib/time";

export type Overview = {
  todayOrders: number;
  pendingOrders: number;
  paymentsToVerify: number;
  tasksDueToday: number;
  setup: { profile: boolean; products: boolean; paymentQr: boolean; staff: boolean };
};

export async function getOverview(bakeryId: string, now = new Date()): Promise<Overview> {
  const { start, end } = bhutanDayRange(bhutanDateKey(now));

  return withTenant(bakeryId, async (tx) => {
    const one = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;

    // One transaction = one connection: run queries one after another.
    const todayOrders = await one(tx.select({ n: count() }).from(orders).where(and(gte(orders.requiredAt, start), lt(orders.requiredAt, end))));
    const pendingOrders = await one(tx.select({ n: count() }).from(orders).where(eq(orders.status, "pending")));
    const paymentsToVerify = await one(tx.select({ n: count() }).from(payments).where(eq(payments.status, "submitted")));
    const tasksDueToday = await one(
      tx
        .select({ n: count() })
        .from(tasks)
        .where(and(gte(tasks.dueAt, start), lt(tasks.dueAt, end), ne(tasks.status, "completed"))),
    );
    const productCount = await one(tx.select({ n: count() }).from(products).where(eq(products.isArchived, false)));
    const qrCount = await one(tx.select({ n: count() }).from(paymentQrCodes).where(eq(paymentQrCodes.isActive, true)));
    const staffCount = await one(
      tx
        .select({ n: count() })
        .from(memberships)
        .where(and(eq(memberships.isActive, true), inArray(memberships.role, ["manager", "cashier", "baker"]))),
    );
    const profile = await tx.select({ address: bakeries.address, hours: bakeries.openingHours }).from(bakeries).limit(1);

    return {
      todayOrders,
      pendingOrders,
      paymentsToVerify,
      tasksDueToday,
      setup: {
        profile: Boolean(profile[0]?.address && profile[0]?.hours),
        products: productCount > 0,
        paymentQr: qrCount > 0,
        staff: staffCount > 0,
      },
    };
  });
}

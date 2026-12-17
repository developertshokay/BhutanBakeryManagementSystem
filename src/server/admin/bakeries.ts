import "server-only";
import { and, eq } from "drizzle-orm";
import { systemDb } from "@/server/db/system";
import { bakeries, platformAuditLog } from "@/server/db/schema";

export type BakeryStatus = (typeof bakeries.$inferSelect)["status"];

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

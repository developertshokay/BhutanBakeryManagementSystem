import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { systemDb } from "@/server/db/system";
import { activityLog, branches, memberships, userCredentials, users } from "@/server/db/schema";
import { ROLES } from "@/server/db/schema/enums";
import { hashPassword } from "@/server/auth/password";
import { ActionError } from "@/server/bakery/ops";

export const staffInput = z.tuple([
  z.object({
    id: z.uuid(),
    name: z.string().trim().min(1, "Enter a name").max(120),
    phone: z.string().regex(/^\+975\d{8}$/, "Enter a valid Bhutan phone number"),
    role: z.enum(ROLES),
    active: z.boolean(),
    branchId: z.string().max(64),
  }),
  z.string().min(8).max(100).optional(),
]);

/**
 * Adds or updates a staff member of `bakeryId`. Needs the system connection because
 * new staff get a login (users + user_credentials), which the tenant role cannot touch.
 * Every query is explicitly scoped to `bakeryId`.
 */
export async function saveStaffMember(bakeryId: string, actorId: string, raw: unknown) {
  const [s, tempPassword] = staffInput.parse(raw);
  const db = systemDb();
  return db.transaction(async (tx) => {
    const wanted = z.uuid().safeParse(s.branchId);
    const [branch] = wanted.success
      ? await tx.select({ id: branches.id }).from(branches).where(and(eq(branches.bakeryId, bakeryId), eq(branches.id, wanted.data)))
      : [];
    const branchId = branch?.id ?? null;

    let [member] = await tx
      .select({ id: memberships.id, userId: memberships.userId, role: memberships.role })
      .from(memberships)
      .where(and(eq(memberships.bakeryId, bakeryId), eq(memberships.userId, s.id)));

    if (!member) {
      // New staff member: reuse their account if the phone already has one (e.g. works at two bakeries).
      const [existingUser] = await tx.select({ id: users.id }).from(users).where(eq(users.phone, s.phone));
      let userId = existingUser?.id;
      if (!userId) {
        if (!tempPassword) throw new ActionError("A temporary password is required for new staff.");
        const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.id, s.id));
        const [u] = await tx
          .insert(users)
          .values({ ...(taken ? {} : { id: s.id }), name: s.name, phone: s.phone })
          .returning({ id: users.id });
        userId = u.id;
        await tx.insert(userCredentials).values({ userId, passwordHash: await hashPassword(tempPassword), mustChangePassword: true });
      }
      [member] = await tx
        .select({ id: memberships.id, userId: memberships.userId, role: memberships.role })
        .from(memberships)
        .where(and(eq(memberships.bakeryId, bakeryId), eq(memberships.userId, userId)));
      if (member) throw new ActionError("This phone number is already on your staff list.");
      await tx.insert(memberships).values({ bakeryId, userId, role: s.role, isActive: s.active, branchId });
      await tx.insert(activityLog).values({ bakeryId, actorUserId: actorId, action: "staff.added", entityType: "user", entityId: userId, data: { role: s.role } });
      return;
    }

    if (member.userId === actorId && (s.role !== member.role || !s.active)) {
      throw new ActionError("You can't change your own role or deactivate yourself.");
    }
    if (member.role === "owner" && (s.role !== "owner" || !s.active)) {
      const [otherOwner] = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(and(eq(memberships.bakeryId, bakeryId), eq(memberships.role, "owner"), eq(memberships.isActive, true), ne(memberships.userId, member.userId)));
      if (!otherOwner) throw new ActionError("A bakery needs at least one active owner.");
    }
    await tx.update(memberships).set({ role: s.role, isActive: s.active, branchId }).where(eq(memberships.id, member.id));
    await tx.update(users).set({ name: s.name }).where(eq(users.id, member.userId));
    await tx.insert(activityLog).values({ bakeryId, actorUserId: actorId, action: "staff.updated", entityType: "user", entityId: member.userId, data: { role: s.role, active: s.active } });
  });
}

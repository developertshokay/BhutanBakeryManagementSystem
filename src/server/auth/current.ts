import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { systemDb } from "@/server/db/system";
import { bakeries, memberships } from "@/server/db/schema";
import type { Role } from "@/server/db/schema/enums";
import { can, type Permission } from "@/lib/permissions";
import { createSession, deleteSession, setActiveBakery, validateSession, type SessionUser } from "./sessions";

export const SESSION_COOKIE = "bk_session";

/* ---------------- cookies (Server Functions / Route Handlers only) ---------------- */

export async function startSession(userId: string, activeBakeryId?: string | null): Promise<void> {
  const h = await headers();
  const { token, expiresAt } = await createSession(systemDb(), {
    userId,
    activeBakeryId,
    userAgent: h.get("user-agent"),
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(systemDb(), token);
  jar.delete(SESSION_COOKIE);
}

/* ---------------- reading the current user (anywhere on the server) ---------------- */

/** The logged-in user, or null. Cached for the duration of one request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await io(); // session checks read the current time
  return validateSession(systemDb(), token);
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export type StaffContext = {
  user: SessionUser;
  role: Role;
  bakery: { id: string; name: string; slug: string; status: string; logoKey: string | null; brandColor: string };
  /** All bakeries this user works at (for the bakery switcher). */
  memberships: { bakeryId: string; bakeryName: string; role: Role }[];
};

/**
 * The current staff member and the bakery they are working in.
 * Redirects to /login if logged out, or to /app/no-bakery if they have no active membership.
 */
export const getStaffContext = cache(async (): Promise<StaffContext | null> => {
  const user = await getCurrentUser();
  if (!user) return null;

  const rows = await systemDb()
    .select({
      bakeryId: bakeries.id,
      bakeryName: bakeries.name,
      slug: bakeries.slug,
      status: bakeries.status,
      logoKey: bakeries.logoKey,
      brandColor: bakeries.brandColor,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(bakeries, eq(bakeries.id, memberships.bakeryId))
    .where(and(eq(memberships.userId, user.userId), eq(memberships.isActive, true)))
    .orderBy(asc(bakeries.name));

  // Deactivated bakeries lose dashboard access; suspended ones can still log in (to see why).
  const usable = rows.filter((r) => r.status !== "deactivated");
  if (usable.length === 0) return null;

  const current = usable.find((r) => r.bakeryId === user.activeBakeryId) ?? usable[0];
  if (current.bakeryId !== user.activeBakeryId) {
    await setActiveBakery(systemDb(), user.sessionId, current.bakeryId);
  }

  return {
    user,
    role: current.role,
    bakery: {
      id: current.bakeryId,
      name: current.bakeryName,
      slug: current.slug,
      status: current.status,
      logoKey: current.logoKey,
      brandColor: current.brandColor,
    },
    memberships: usable.map((r) => ({ bakeryId: r.bakeryId, bakeryName: r.bakeryName, role: r.role })),
  };
});

/** For dashboard pages and actions. Optionally checks a permission. */
export async function requireStaff(permission?: Permission): Promise<StaffContext> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const ctx = await getStaffContext();
  if (!ctx) redirect(user.isPlatformAdmin ? "/admin" : "/login?error=no-bakery");
  if (permission && !can(ctx.role, permission)) redirect("/app?denied=1");
  return ctx;
}

export async function requirePlatformAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.isPlatformAdmin) redirect("/app");
  return user;
}

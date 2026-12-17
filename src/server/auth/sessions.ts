import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import type { Db } from "@/server/db/pools";
import { sessions, users } from "@/server/db/schema";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
/** Sessions are extended when less than this remains. */
const RENEW_WHEN_LEFT_MS = 15 * 24 * 60 * 60 * 1000;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(
  db: Db,
  input: { userId: string; activeBakeryId?: string | null; userAgent?: string | null; ip?: string | null },
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(sessions).values({
    tokenHash: hashToken(token),
    userId: input.userId,
    activeBakeryId: input.activeBakeryId ?? null,
    expiresAt,
    userAgent: input.userAgent?.slice(0, 300) ?? null,
    ip: input.ip ?? null,
  });
  return { token, expiresAt };
}

export type SessionUser = {
  sessionId: string;
  userId: string;
  name: string;
  email: string | null;
  phone: string | null;
  isPlatformAdmin: boolean;
  activeBakeryId: string | null;
  expiresAt: Date;
};

/** Returns the session's user, or null if the token is unknown, expired, or the user is disabled. */
export async function validateSession(db: Db, token: string): Promise<SessionUser | null> {
  const [row] = await db
    .select({
      sessionId: sessions.id,
      userId: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      isPlatformAdmin: users.isPlatformAdmin,
      isActive: users.isActive,
      activeBakeryId: sessions.activeBakeryId,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);

  if (!row || !row.isActive) return null;

  if (row.expiresAt.getTime() - Date.now() < RENEW_WHEN_LEFT_MS) {
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await db.update(sessions).set({ expiresAt }).where(eq(sessions.id, row.sessionId));
    row.expiresAt = expiresAt;
  }
  const { isActive: _ignored, ...user } = row;
  return user;
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export async function deleteUserSessions(db: Db, userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export async function setActiveBakery(db: Db, sessionId: string, bakeryId: string): Promise<void> {
  await db.update(sessions).set({ activeBakeryId: bakeryId }).where(eq(sessions.id, sessionId));
}

export async function purgeExpiredSessions(db: Db): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}

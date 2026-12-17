import { eq } from "drizzle-orm";
import type { Db } from "@/server/db/pools";
import { userCredentials, users } from "@/server/db/schema";
import { normalizeBhutanPhone } from "@/lib/phone";
import { hashPassword, verifyPassword } from "./password";

/** Staff log in with either their email address or their phone number. */
export function parseLoginId(input: string): { email: string } | { phone: string } | null {
  const v = input.trim();
  if (v.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? { email: v.toLowerCase() } : null;
  const phone = normalizeBhutanPhone(v);
  return phone ? { phone } : null;
}

// A real hash, so that unknown users take as long to check as known ones.
let dummyHash: Promise<string> | null = null;

export async function checkCredentials(
  db: Db,
  loginId: string,
  password: string,
): Promise<{ userId: string; mustChangePassword: boolean } | null> {
  const id = parseLoginId(loginId);
  const [row] = id
    ? await db
        .select({ userId: users.id, isActive: users.isActive, hash: userCredentials.passwordHash, mustChange: userCredentials.mustChangePassword })
        .from(users)
        .innerJoin(userCredentials, eq(userCredentials.userId, users.id))
        .where("email" in id ? eq(users.email, id.email) : eq(users.phone, id.phone))
        .limit(1)
    : [];

  if (!row) {
    dummyHash ??= hashPassword("not-a-real-password");
    await verifyPassword(password, await dummyHash);
    return null;
  }
  const ok = await verifyPassword(password, row.hash);
  if (!ok || !row.isActive) return null;
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, row.userId));
  return { userId: row.userId, mustChangePassword: row.mustChange };
}

/* ------------------------------------------------------------------ */
/* Simple brute-force protection (per server instance).                 */
/* ------------------------------------------------------------------ */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const attempts = new Map<string, { count: number; resetAt: number }>();

export function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) return false;
  return entry.count >= MAX_ATTEMPTS;
}

export function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  else entry.count++;
  if (attempts.size > 10_000) {
    for (const [k, v] of attempts) if (v.resetAt < now) attempts.delete(k);
  }
}

export function clearAttempts(key: string): void {
  attempts.delete(key);
}

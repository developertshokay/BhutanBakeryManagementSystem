import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { checkCredentials } from "@/server/auth/login";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { createSession, hashToken, validateSession } from "@/server/auth/sessions";
import { bakeries, branches, memberships, sessions, users } from "@/server/db/schema";
import { registerBakery, SignupError } from "@/server/platform/signup";
import { makeBakery, resetDb, testDbs } from "./helpers";

const dbs = testDbs();
let A: Awaited<ReturnType<typeof makeBakery>>;

beforeAll(async () => {
  await resetDb(dbs.systemDb);
  A = await makeBakery(dbs.systemDb, "Alpha Bakery");
});
afterAll(() => dbs.close());

describe("passwords", () => {
  it("hashes and verifies", async () => {
    const h = await hashPassword("s3cret-pass");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("s3cret-pass", h)).toBe(true);
    expect(await verifyPassword("wrong-pass", h)).toBe(false);
  });
});

describe("bakery signup", () => {
  it("creates owner, pending bakery, main branch and owner membership", async () => {
    const [b] = await dbs.systemDb.select().from(bakeries).where(eq(bakeries.id, A.bakeryId));
    expect(b.status).toBe("pending");
    expect(b.orderPrefix).toBe("AB");
    const br = await dbs.systemDb.select().from(branches).where(eq(branches.bakeryId, A.bakeryId));
    expect(br).toHaveLength(1);
    const [m] = await dbs.systemDb.select().from(memberships).where(eq(memberships.bakeryId, A.bakeryId));
    expect(m.role).toBe("owner");
    expect(m.userId).toBe(A.userId);
  });

  it("rejects a taken web address or phone number", async () => {
    const [b] = await dbs.systemDb.select().from(bakeries).where(eq(bakeries.id, A.bakeryId));
    const base = {
      bakeryName: "Other", dzongkhag: "Paro" as const, ownerName: "Karma", email: "", password: "password123",
    };
    await expect(registerBakery(dbs.systemDb, { ...base, slug: b.slug, phone: "17999999" })).rejects.toBeInstanceOf(SignupError);
    const [u] = await dbs.systemDb.select().from(users).where(eq(users.id, A.userId));
    await expect(
      registerBakery(dbs.systemDb, { ...base, slug: "other-bakery", phone: u.phone! }),
    ).rejects.toThrow(/phone number already exists/);
  });

  it("validates input", async () => {
    await expect(
      registerBakery(dbs.systemDb, {
        bakeryName: "X", slug: "admin", dzongkhag: "Paro", ownerName: "K", phone: "123", email: "bad", password: "short",
      }),
    ).rejects.toThrow();
  });
});

describe("login and sessions", () => {
  it("logs in with phone number in any common format", async () => {
    const [u] = await dbs.systemDb.select().from(users).where(eq(users.id, A.userId));
    const national = u.phone!.replace("+975", "");
    expect(await checkCredentials(dbs.systemDb, national, "correct horse battery")).toMatchObject({ userId: A.userId });
    expect(await checkCredentials(dbs.systemDb, `+975 ${national}`, "correct horse battery")).toMatchObject({ userId: A.userId });
    expect(await checkCredentials(dbs.systemDb, national, "wrong password!!")).toBeNull();
    expect(await checkCredentials(dbs.systemDb, "17000000", "correct horse battery")).toBeNull();
  });

  it("stores only a hash of the session token and validates it", async () => {
    const { token } = await createSession(dbs.systemDb, { userId: A.userId, activeBakeryId: A.bakeryId });
    const stored = await dbs.systemDb.select().from(sessions).where(eq(sessions.tokenHash, hashToken(token)));
    expect(stored).toHaveLength(1);
    expect(stored[0].tokenHash).not.toBe(token);

    const s = await validateSession(dbs.systemDb, token);
    expect(s?.userId).toBe(A.userId);
    expect(s?.activeBakeryId).toBe(A.bakeryId);
    expect(await validateSession(dbs.systemDb, "made-up-token")).toBeNull();
  });

  it("rejects expired sessions and disabled users", async () => {
    const { token } = await createSession(dbs.systemDb, { userId: A.userId });
    await dbs.systemDb.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(sessions.tokenHash, hashToken(token)));
    expect(await validateSession(dbs.systemDb, token)).toBeNull();

    const { token: t2 } = await createSession(dbs.systemDb, { userId: A.userId });
    await dbs.systemDb.update(users).set({ isActive: false }).where(eq(users.id, A.userId));
    expect(await validateSession(dbs.systemDb, t2)).toBeNull();
    await dbs.systemDb.update(users).set({ isActive: true }).where(eq(users.id, A.userId));
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { runInTenant } from "@/server/db/tenant";
import { bakeries, products, sessions, userCredentials, users } from "@/server/db/schema";
import { expectDbError, makeBakery, resetDb, testDbs } from "./helpers";

const dbs = testDbs();
let A: Awaited<ReturnType<typeof makeBakery>>;
let B: Awaited<ReturnType<typeof makeBakery>>;

beforeAll(async () => {
  await resetDb(dbs.systemDb);
  A = await makeBakery(dbs.systemDb, "Alpha Bakery");
  B = await makeBakery(dbs.systemDb, "Beta Bakery");
  await runInTenant(dbs.appDb, A.bakeryId, (tx) =>
    tx.insert(products).values({ bakeryId: A.bakeryId, name: "Black Forest", slug: "black-forest", price: 120000 }),
  );
  await runInTenant(dbs.appDb, B.bakeryId, (tx) =>
    tx.insert(products).values({ bakeryId: B.bakeryId, name: "Croissant", slug: "croissant", price: 8000 }),
  );
});
afterAll(() => dbs.close());

describe("tenant isolation (Row-Level Security)", () => {
  it("a bakery only ever sees its own rows, even with no WHERE clause", async () => {
    const aRows = await runInTenant(dbs.appDb, A.bakeryId, (tx) => tx.select().from(products));
    expect(aRows.map((p) => p.name)).toEqual(["Black Forest"]);

    const bRows = await runInTenant(dbs.appDb, B.bakeryId, (tx) => tx.select().from(products));
    expect(bRows.map((p) => p.name)).toEqual(["Croissant"]);
  });

  it("a bakery cannot read another bakery's rows by id", async () => {
    const rows = await runInTenant(dbs.appDb, A.bakeryId, (tx) =>
      tx.select().from(products).where(eq(products.bakeryId, B.bakeryId)),
    );
    expect(rows).toHaveLength(0);
  });

  it("a bakery cannot write rows into another bakery", async () => {
    await expect(
      runInTenant(dbs.appDb, A.bakeryId, (tx) =>
        tx.insert(products).values({ bakeryId: B.bakeryId, name: "Sneaky", slug: "sneaky", price: 1 }),
      ),
    ).rejects.toThrow();
  });

  it("a bakery cannot update or delete another bakery's rows", async () => {
    const updated = await runInTenant(dbs.appDb, A.bakeryId, (tx) =>
      tx.update(products).set({ price: 1 }).where(eq(products.bakeryId, B.bakeryId)).returning(),
    );
    expect(updated).toHaveLength(0);
    const deleted = await runInTenant(dbs.appDb, A.bakeryId, (tx) => tx.delete(products).returning());
    expect(deleted.every((p) => p.bakeryId === A.bakeryId)).toBe(true);
  });

  it("without a tenant set, the restricted role sees nothing", async () => {
    const rows = await dbs.appDb.select().from(bakeries);
    expect(rows).toHaveLength(0);
  });

  it("a bakery sees only its own bakery record", async () => {
    const rows = await runInTenant(dbs.appDb, A.bakeryId, (tx) => tx.select({ id: bakeries.id }).from(bakeries));
    expect(rows).toEqual([{ id: A.bakeryId }]);
  });

  it("a bakery cannot change its own slug or platform status", async () => {
    await expectDbError(runInTenant(dbs.appDb, A.bakeryId, (tx) => tx.update(bakeries).set({ status: "active" })), /permission denied/);
    await expectDbError(runInTenant(dbs.appDb, A.bakeryId, (tx) => tx.update(bakeries).set({ slug: "hijack" })), /permission denied/);
    // ...but it can edit its profile
    await runInTenant(dbs.appDb, A.bakeryId, (tx) => tx.update(bakeries).set({ tagline: "Fresh daily" }));
  });

  it("the app role can never read passwords or sessions", async () => {
    await expectDbError(runInTenant(dbs.appDb, A.bakeryId, (tx) => tx.select().from(userCredentials)), /permission denied/);
    await expectDbError(runInTenant(dbs.appDb, A.bakeryId, (tx) => tx.select().from(sessions)), /permission denied/);
    await expectDbError(runInTenant(dbs.appDb, A.bakeryId, (tx) => tx.select({ admin: users.isPlatformAdmin }).from(users)), /permission denied/);
  });

  it("the tenant setting does not leak between pooled transactions", async () => {
    await runInTenant(dbs.appDb, A.bakeryId, async () => undefined);
    const r = await dbs.appDb.execute(sql`select current_setting('app.bakery_id', true) as v`);
    expect([null, ""]).toContain((r.rows[0] as { v: string | null }).v);
  });

  it("every table with a bakery_id column has RLS enabled", async () => {
    const r = await dbs.systemDb.execute(sql`
      SELECT c.relname, c.relrowsecurity
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN information_schema.columns col ON col.table_name = c.relname AND col.table_schema = n.nspname
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND col.column_name = 'bakery_id'
        AND c.relname <> 'platform_audit_log'`);
    const rows = r.rows as { relname: string; relrowsecurity: boolean }[];
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.filter((x) => !x.relrowsecurity).map((x) => x.relname)).toEqual([]);
  });
});

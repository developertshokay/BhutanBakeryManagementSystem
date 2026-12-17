import { sql } from "drizzle-orm";
import { createDb } from "@/server/db/pools";
import { registerBakery } from "@/server/platform/signup";

export function testDbs() {
  const system = createDb(process.env.TEST_DATABASE_ADMIN_URL!, 3);
  const app = createDb(process.env.TEST_DATABASE_URL!, 3);
  return {
    systemDb: system.db,
    appDb: app.db,
    async close() {
      await Promise.all([system.pool.end(), app.pool.end()]);
    },
  };
}

export async function resetDb(systemDb: ReturnType<typeof testDbs>["systemDb"]) {
  await systemDb.execute(sql`
    DO $$ DECLARE r record; BEGIN
      -- plans is reference data created by the migration; keep it.
      FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'plans' LOOP
        EXECUTE format('TRUNCATE TABLE %I CASCADE', r.tablename);
      END LOOP;
    END $$;`);
}

let n = 0;
/** Registers a bakery with a unique slug/phone. */
export async function makeBakery(systemDb: ReturnType<typeof testDbs>["systemDb"], name: string) {
  n++;
  return registerBakery(systemDb, {
    bakeryName: name,
    slug: `${name.toLowerCase().replace(/[^a-z]+/g, "-")}-${n}`,
    dzongkhag: "Thimphu",
    ownerName: `${name} Owner`,
    phone: `1770${String(n).padStart(4, "0")}`,
    email: "",
    password: "correct horse battery",
  });
}

/** Asserts a DB call fails, matching the underlying PostgreSQL error (Drizzle wraps it in `cause`). */
export async function expectDbError(promise: Promise<unknown>, pattern: RegExp) {
  try {
    await promise;
  } catch (err) {
    const e = err as Error & { cause?: Error };
    const message = `${e.message}\n${e.cause?.message ?? ""}`;
    if (!pattern.test(message)) throw new Error(`Expected error matching ${pattern}, got: ${message}`);
    return;
  }
  throw new Error(`Expected the call to fail with ${pattern}, but it succeeded`);
}

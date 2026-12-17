import "server-only";
import { sql } from "drizzle-orm";
import { getAppDb, type Db } from "./pools";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Runs `fn` in a transaction where PostgreSQL Row-Level Security restricts
 * every query to rows of `bakeryId`. This is the ONLY way bakery data is accessed.
 *
 * Even if a query forgets a `where bakery_id = ...`, the database will not return,
 * insert or update another bakery's rows.
 */
export async function runInTenant<T>(db: Db, bakeryId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID_RE.test(bakeryId)) throw new Error("runInTenant: invalid bakery id");
  return db.transaction(async (tx) => {
    // `true` = local to this transaction: the setting cannot leak to the next pooled use.
    await tx.execute(sql`select set_config('app.bakery_id', ${bakeryId}, true)`);
    return fn(tx);
  });
}

export function withTenant<T>(bakeryId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return runInTenant(getAppDb(), bakeryId, fn);
}

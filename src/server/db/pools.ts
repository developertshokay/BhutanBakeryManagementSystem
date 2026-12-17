import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, types } from "pg";
import * as schema from "./schema";

// Return BIGINT/COUNT(*) as JS numbers (our values stay far below 2^53).
types.setTypeParser(types.builtins.INT8, (v) => Number(v));

export type Schema = typeof schema;

export function createDb(connectionString: string, max = 10) {
  const pool = new Pool({ connectionString, max });
  const db = drizzle({ client: pool, schema, casing: "snake_case" });
  return { pool, db };
}

export type Db = ReturnType<typeof createDb>["db"];

// Re-use pools across hot reloads in development.
const g = globalThis as unknown as {
  __appDb?: ReturnType<typeof createDb>;
  __systemDb?: ReturnType<typeof createDb>;
};

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Environment variable ${name} is not set`);
  return v;
}

/** Restricted role, subject to Row-Level Security. Use ONLY through `withTenant`. */
export function getAppDb(): Db {
  g.__appDb ??= createDb(required("DATABASE_URL"));
  return g.__appDb.db;
}

/** Owner role: bypasses RLS. Use ONLY through `src/server/db/system.ts`. */
export function getSystemDb(): Db {
  g.__systemDb ??= createDb(required("DATABASE_ADMIN_URL"), 5);
  return g.__systemDb.db;
}

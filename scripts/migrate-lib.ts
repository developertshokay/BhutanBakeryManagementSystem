import { readFileSync } from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

/** Applies SQL migrations, then (re)applies db/security.sql and db/reference.sql. Must run as the table owner. */
export async function applyMigrations(url: string): Promise<void> {
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: path.join(process.cwd(), "db/migrations") });
    await pool.query(readFileSync(path.join(process.cwd(), "db/security.sql"), "utf8"));
    await pool.query(readFileSync(path.join(process.cwd(), "db/reference.sql"), "utf8"));
  } finally {
    await pool.end();
  }
}

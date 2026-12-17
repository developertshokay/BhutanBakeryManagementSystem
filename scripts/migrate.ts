/**
 * Applies SQL migrations, then (re)applies db/security.sql (RLS, grants, payment triggers).
 *   pnpm db:migrate          -> development database
 *   pnpm db:migrate:test     -> test database
 */
import "dotenv/config";
import { applyMigrations } from "./migrate-lib";

const isTest = process.argv.includes("--test");
const name = isTest ? "TEST_DATABASE_ADMIN_URL" : "DATABASE_ADMIN_URL";
const url = process.env[name];
if (!url) {
  console.error(`${name} is not set`);
  process.exit(1);
}
applyMigrations(url)
  .then(() => console.log("✓ migrations and security policies applied"))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

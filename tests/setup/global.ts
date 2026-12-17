import "dotenv/config";
import { applyMigrations } from "../../scripts/migrate-lib";

export default async function setup() {
  const url = process.env.TEST_DATABASE_ADMIN_URL;
  if (!url) throw new Error("TEST_DATABASE_ADMIN_URL is not set");
  await applyMigrations(url);
}

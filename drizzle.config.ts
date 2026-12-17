import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema/index.ts",
  out: "./db/migrations",
  casing: "snake_case",
  dbCredentials: {
    // Migrations run as the table owner, never as the restricted app role.
    url: process.env.DATABASE_ADMIN_URL!,
  },
  strict: true,
  verbose: true,
});

import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: [".env.local", ".env"] });

export default defineConfig({
  out: "./drizzle",
  schema: "./src/db/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    // Migrations need a direct connection. Neon's pooled URL goes through pgbouncer. The Vercel
    // integration calls the direct one POSTGRES_URL_NON_POOLING.
    url: (process.env.DATABASE_URL_UNPOOLED ??
      process.env.POSTGRES_URL_NON_POOLING ??
      process.env.DATABASE_URL)!,
  },
});

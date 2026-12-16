import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/** The test users from `bun run db:seed:test`, and where their saved sessions live. */
export const ADMIN = {
  role: "admin",
  email: process.env.TEST_ADMIN_EMAIL ?? "",
  password: process.env.TEST_ADMIN_PASSWORD ?? "",
  storageState: ".auth/admin.json",
  home: "/admin",
} as const;

export const CUSTOMER = {
  role: "customer",
  email: process.env.TEST_CUSTOMER_EMAIL ?? "",
  password: process.env.TEST_CUSTOMER_PASSWORD ?? "",
  storageState: ".auth/customer.json",
  home: "/portal",
} as const;

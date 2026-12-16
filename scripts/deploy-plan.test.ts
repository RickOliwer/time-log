import { describe, expect, it } from "vite-plus/test";

import { deployPlan, productionProblems } from "./deploy-plan.ts";

const GOOD = {
  VERCEL: "1",
  VERCEL_ENV: "production",
  DATABASE_URL: "postgresql://u:p@ep-calm-1-pooler.eu-central-1.aws.neon.tech/db",
  DATABASE_URL_UNPOOLED: "postgresql://u:p@ep-calm-1.eu-central-1.aws.neon.tech/db",
  BETTER_AUTH_SECRET: "a".repeat(32),
  BETTER_AUTH_URL: "https://timbank.example.se",
  SENDGRID_API_KEY: "SG.key",
};

describe("deployPlan", () => {
  it("only builds when not on Vercel, even with VERCEL_ENV=production", () => {
    expect(deployPlan({ ...GOOD, VERCEL: undefined }).kind).toBe("build-only");
    expect(deployPlan({}).kind).toBe("build-only");
  });

  it.each(["preview", "development", undefined])("only builds for a %s build on Vercel", (env) => {
    const plan = deployPlan({ ...GOOD, VERCEL_ENV: env });

    expect(plan.kind).toBe("build-only");
  });

  it("migrates a production build on Vercel when everything is in place", () => {
    expect(deployPlan(GOOD)).toEqual({ kind: "production", problems: [] });
  });

  it("checks production even when the build would otherwise only build", () => {
    const plan = deployPlan({ ...GOOD, SENDGRID_API_KEY: undefined });

    expect(plan).toEqual({ kind: "production", problems: ["SENDGRID_API_KEY is not set."] });
  });
});

describe("productionProblems", () => {
  it("is empty for a good production setup", () => {
    expect(productionProblems(GOOD)).toEqual([]);
  });

  it.each([
    ["DATABASE_URL", "DATABASE_URL is not set."],
    ["DATABASE_URL_UNPOOLED", "DATABASE_URL_UNPOOLED is not set."],
    ["BETTER_AUTH_SECRET", "BETTER_AUTH_SECRET is not set."],
    ["BETTER_AUTH_URL", "BETTER_AUTH_URL is not set."],
    ["SENDGRID_API_KEY", "SENDGRID_API_KEY is not set."],
  ])("names a missing %s", (name, message) => {
    const problems = productionProblems({ ...GOOD, [name]: undefined });

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(message);
  });

  it("treats a blank value as missing", () => {
    expect(productionProblems({ ...GOOD, SENDGRID_API_KEY: "  " })).toEqual([
      "SENDGRID_API_KEY is not set.",
    ]);
  });

  it("accepts the Neon integration's other name for the direct address", () => {
    expect(
      productionProblems({
        ...GOOD,
        DATABASE_URL_UNPOOLED: undefined,
        POSTGRES_URL_NON_POOLING: GOOD.DATABASE_URL_UNPOOLED,
      }),
    ).toEqual([]);
  });

  it("refuses the pooled address for migrations", () => {
    const problems = productionProblems({ ...GOOD, DATABASE_URL_UNPOOLED: GOOD.DATABASE_URL });

    expect(problems).toEqual([
      "DATABASE_URL_UNPOOLED is the pooled address. Migrations need the direct one (pooling off).",
    ]);
  });

  it("refuses a secret shorter than 32 characters, and allows exactly 32", () => {
    expect(productionProblems({ ...GOOD, BETTER_AUTH_SECRET: "a".repeat(31) })[0]).toContain(
      "shorter than 32 characters",
    );
    expect(productionProblems({ ...GOOD, BETTER_AUTH_SECRET: "a".repeat(32) })).toEqual([]);
  });

  it.each([
    ["http://timbank.example.se", "must start with https://"],
    ["https://localhost:3000", "points at localhost"],
    ["https://127.0.0.1", "points at localhost"],
    ["timbank.example.se", "is not an address"],
  ])("refuses BETTER_AUTH_URL %s", (value, message) => {
    expect(productionProblems({ ...GOOD, BETTER_AUTH_URL: value }).join(" ")).toContain(message);
  });

  it("refuses the local dev setup outright", () => {
    const problems = productionProblems({
      ...GOOD,
      BETTER_AUTH_URL: "http://localhost:3000",
      ALLOW_TEST_SEED: "true",
      TEST_ADMIN_PASSWORD: "secret",
    });

    expect(problems.join("\n")).toContain("must start with https://");
    expect(problems.join("\n")).toContain("points at localhost");
    expect(problems.join("\n")).toContain("ALLOW_TEST_SEED is set");
    expect(problems.join("\n")).toContain("TEST_ADMIN_PASSWORD is set");
  });

  it("never puts a value in a message, only the name", () => {
    const secretish = "postgresql://user:hunter2@ep-x-pooler.neon.tech/db";
    const problems = productionProblems({
      ...GOOD,
      DATABASE_URL_UNPOOLED: secretish,
      BETTER_AUTH_SECRET: "short-hunter2",
      TEST_ADMIN_PASSWORD: "hunter2",
    });

    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join("\n")).not.toContain("hunter2");
  });
});

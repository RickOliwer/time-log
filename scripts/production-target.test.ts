import { describe, expect, it } from "vite-plus/test";

import { baseHost, checkProductionTarget } from "./production-target.ts";

const dev = [
  "ep-dev-1.c-9.eu-central-1.aws.neon.tech",
  "ep-dev-1-pooler.c-9.eu-central-1.aws.neon.tech",
];
const prodDirect =
  "postgresql://owner:secret@ep-prod-2.c-9.eu-central-1.aws.neon.tech/db?sslmode=require";
const prodPooled = "postgresql://owner:secret@ep-prod-2-pooler.c-9.eu-central-1.aws.neon.tech/db";

describe("checkProductionTarget", () => {
  it("accepts a direct production string and returns its host", () => {
    expect(checkProductionTarget(prodDirect, dev, "direct")).toEqual({
      ok: true,
      host: "ep-prod-2.c-9.eu-central-1.aws.neon.tech",
    });
  });

  it("accepts a pooled string when any kind will do", () => {
    expect(checkProductionTarget(prodPooled, dev, "any").ok).toBe(true);
  });

  it("refuses a pooled string for a migration", () => {
    const result = checkProductionTarget(prodPooled, dev, "direct");

    expect(result).toMatchObject({ ok: false });
    expect(result.ok === false && result.message).toContain("pooled");
  });

  it.each([
    "postgresql://o:p@ep-dev-1.c-9.eu-central-1.aws.neon.tech/db",
    "postgresql://o:p@ep-dev-1-pooler.c-9.eu-central-1.aws.neon.tech/db",
  ])("refuses the dev database, pooled or not: %s", (url) => {
    const result = checkProductionTarget(url, dev, "any");

    expect(result.ok).toBe(false);
    expect(result.ok === false && result.message).toContain("dev database");
  });

  it.each(["", "not a url", "https://example.test", "psql 'postgresql://a:b@c/d'"])(
    "refuses something that is not a Postgres address: %j",
    (raw) => {
      expect(checkProductionTarget(raw, dev, "any").ok).toBe(false);
    },
  );

  it("refuses a string without a password", () => {
    expect(checkProductionTarget("postgresql://owner@ep-prod-2.neon.tech/db", dev, "any").ok).toBe(
      false,
    );
  });

  it("ignores spaces around the pasted string", () => {
    expect(checkProductionTarget(`  ${prodDirect}\n`, dev, "direct").ok).toBe(true);
  });

  it("never puts the password in its answer", () => {
    for (const raw of [prodDirect, prodPooled, "postgresql://o:secret@ep-dev-1.neon.tech/db"]) {
      expect(JSON.stringify(checkProductionTarget(raw, dev, "direct"))).not.toContain("secret");
    }
  });
});

describe("baseHost", () => {
  it("drops -pooler so both addresses of a database compare equal", () => {
    expect(baseHost("ep-a-1-pooler.neon.tech")).toBe("ep-a-1.neon.tech");
    expect(baseHost("ep-a-1.neon.tech")).toBe("ep-a-1.neon.tech");
  });
});

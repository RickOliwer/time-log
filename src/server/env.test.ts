import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { isReservedAddress } from "./email-delivery.ts";
import { invoiceEmail } from "./env.ts";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("invoiceEmail", () => {
  it("sends to faktura@capace.se in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("INVOICE_EMAIL", "");

    expect(invoiceEmail()).toBe("faktura@capace.se");
  });

  it.each(["development", "test"])(
    "never points at a real inbox in %s, so a dev server can't send there by mistake",
    (nodeEnv) => {
      vi.stubEnv("NODE_ENV", nodeEnv);
      vi.stubEnv("INVOICE_EMAIL", "");

      expect(isReservedAddress(invoiceEmail())).toBe(true);
    },
  );

  it("uses INVOICE_EMAIL when it is set, trimmed", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("INVOICE_EMAIL", "  ekonomi@capace.se ");

    expect(invoiceEmail()).toBe("ekonomi@capace.se");
  });
});

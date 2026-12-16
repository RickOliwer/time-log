import { describe, expect, it } from "vite-plus/test";

import { todayInSweden } from "./dates.ts";

describe("todayInSweden", () => {
  it("formats as YYYY-MM-DD", () => {
    expect(todayInSweden(new Date("2026-12-16T12:00:00Z"))).toBe("2026-12-16");
  });

  it("uses the Swedish calendar day: 23:30 UTC in winter is already tomorrow in Sweden", () => {
    expect(todayInSweden(new Date("2026-12-16T23:30:00Z"))).toBe("2026-12-17");
  });

  it("follows summer time: 22:30 UTC in July is already tomorrow in Sweden", () => {
    expect(todayInSweden(new Date("2026-07-15T22:30:00Z"))).toBe("2026-07-16");
  });

  it("does not move the day just before Swedish midnight", () => {
    expect(todayInSweden(new Date("2026-12-16T22:59:00Z"))).toBe("2026-12-16");
  });
});

import { describe, expect, it } from "vite-plus/test";

import { timeEntrySchema } from "./time-entry.ts";

const valid = { workDate: "2026-02-01", hours: "3", minutes: "10", description: "Felsökning" };

function messages(input: unknown): string[] {
  const result = timeEntrySchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe("timeEntrySchema", () => {
  it("turns hours and minutes into the minutes worked", () => {
    expect(timeEntrySchema.parse(valid)).toEqual({
      workDate: "2026-02-01",
      description: "Felsökning",
      minutesWorked: 190,
    });
  });

  it("treats an empty hours or minutes box as 0", () => {
    expect(timeEntrySchema.parse({ ...valid, hours: "", minutes: "45" }).minutesWorked).toBe(45);
    expect(timeEntrySchema.parse({ ...valid, hours: "2", minutes: "" }).minutesWorked).toBe(120);
  });

  it("never carries billed hours: the ledger decides those", () => {
    expect(timeEntrySchema.parse({ ...valid, billedHours: "99" })).not.toHaveProperty(
      "billedHours",
    );
  });

  it("trims the description", () => {
    expect(timeEntrySchema.parse({ ...valid, description: "  Möte  " }).description).toBe("Möte");
  });

  it("accepts a full day, and no more", () => {
    expect(timeEntrySchema.parse({ ...valid, hours: "24", minutes: "0" }).minutesWorked).toBe(1440);
    expect(messages({ ...valid, hours: "24", minutes: "1" })).toContain("Högst 24 timmar per post");
  });

  it.each([
    [{ hours: "", minutes: "" }, "Ange hur länge du arbetade"],
    [{ hours: "0", minutes: "0" }, "Ange hur länge du arbetade"],
    [{ hours: "1.5" }, "Ange hela timmar"],
    [{ hours: "-1" }, "Ange hela timmar"],
    [{ hours: "x" }, "Ange hela timmar"],
    [{ hours: "25" }, "Högst 24 timmar"],
    [{ minutes: "60" }, "Minuter kan vara 0–59"],
    [{ minutes: "5,5" }, "Ange hela minuter"],
    [{ description: "" }, "Beskriv arbetet"],
    [{ description: "   " }, "Beskriv arbetet"],
    [{ description: "x".repeat(501) }, "Beskrivningen får vara högst 500 tecken"],
    [{ workDate: "" }, "Ange ett giltigt datum"],
    [{ workDate: "2026-02-30" }, "Ange ett giltigt datum"],
  ])("refuses %j with a Swedish message", (change, message) => {
    expect(messages({ ...valid, ...change })).toContain(message);
  });
});

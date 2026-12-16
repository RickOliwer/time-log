import { describe, expect, it } from "vite-plus/test";

import { formatHours, formatSek } from "./format.ts";

/** Swedish number formatting uses a non-breaking space; compare with a plain one. */
const plain = (text: string) => text.replace(/\s/g, " ");

describe("formatHours", () => {
  it.each([
    [0, "0 h"],
    [1, "1 h"],
    [30, "30 h"],
    [1250, "1 250 h"],
    [-3, "\u22123 h"], // Swedish typography uses a real minus sign
  ])("formats %d as %s", (hours, expected) => {
    expect(plain(formatHours(hours))).toBe(expected);
  });
});

describe("formatSek", () => {
  it.each([
    [0, "0 kr"],
    [1250, "1 250 kr"],
    [37500, "37 500 kr"],
    [1234567, "1 234 567 kr"],
  ])("formats %d as %s", (amount, expected) => {
    expect(plain(formatSek(amount))).toBe(expected);
  });
});

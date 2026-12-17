import { describe, expect, it } from "vite-plus/test";

import { formatDuration, minutesFromParts, partsFromMinutes } from "./duration.ts";

describe("minutesFromParts", () => {
  it.each([
    ["3", "10", 190],
    ["1", "0", 60],
    ["0", "45", 45],
    ["", "30", 30],
    ["2", "", 120],
    ["", "", 0],
    ["24", "0", 1440],
    ["0", "59", 59],
    [" 2 ", " 5 ", 125],
  ])("%j hours and %j minutes make %d minutes", (hours, minutes, expected) => {
    expect(minutesFromParts(hours, minutes)).toBe(expected);
  });

  it.each([
    ["abc", "0"],
    ["1", "x"],
    ["1.5", "0"],
    ["-1", "0"],
    ["1", "60"],
    ["25", "0"],
    ["1", "1e1"],
  ])("gives no answer for %j hours and %j minutes", (hours, minutes) => {
    expect(minutesFromParts(hours, minutes)).toBeNull();
  });
});

describe("formatDuration", () => {
  it.each([
    [190, "3 h 10 min"],
    [60, "1 h"],
    [61, "1 h 1 min"],
    [45, "45 min"],
    [1, "1 min"],
    [1440, "24 h"],
    [600, "10 h"],
    [1565, "26 h 5 min"],
    // Nothing left of a timbank reads as hours: "0 h av 10 h".
    [0, "0 h"],
  ])("formats %d minutes as %s", (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });
});

describe("partsFromMinutes", () => {
  it("splits minutes into the two boxes, and back again", () => {
    expect(partsFromMinutes(190)).toEqual({ hours: "3", minutes: "10" });
    expect(partsFromMinutes(45)).toEqual({ hours: "0", minutes: "45" });
    for (const total of [1, 59, 60, 61, 190, 1440]) {
      const { hours, minutes } = partsFromMinutes(total);
      expect(minutesFromParts(hours, minutes)).toBe(total);
    }
  });
});

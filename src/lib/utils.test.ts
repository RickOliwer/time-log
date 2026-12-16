import { describe, expect, it } from "vite-plus/test";

import { cn } from "./utils.ts";

describe("cn", () => {
  it("merges conflicting tailwind classes, keeping the last", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });

  it("drops falsy values", () => {
    const hidden = false as boolean;
    expect(cn("a", hidden && "b", undefined, "c")).toBe("a c");
  });
});

import { describe, expect, it } from "vite-plus/test";

import { csvCell, toCsv } from "./csv.ts";

describe("csvCell", () => {
  it("leaves plain text and numbers as they are, åäö included", () => {
    expect(csvCell("Felsökning")).toBe("Felsökning");
    expect(csvCell(1250)).toBe("1250");
    expect(csvCell(0)).toBe("0");
  });

  it("quotes text with a semicolon, a quote or a line break, and doubles the quotes", () => {
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell('sa "hej"')).toBe('"sa ""hej"""');
    expect(csvCell("rad ett\nrad två")).toBe('"rad ett\nrad två"');
    expect(csvCell("rad ett\r\nrad två")).toBe('"rad ett\r\nrad två"');
  });

  it("does not quote a comma, which is not the separator here", () => {
    expect(csvCell("a, b")).toBe("a, b");
  });

  it.each(["=SUM(A1)", "+1", "-1", "@cmd", "\tx", '=HYPERLINK("http://x")'])(
    "keeps %j from being read as a formula",
    (text) => {
      expect(csvCell(text).replace(/^"/, "").startsWith("'")).toBe(true);
    },
  );

  it("does not touch a negative number, only text", () => {
    expect(csvCell(-5)).toBe("-5");
  });

  it("neutralises a formula and quotes it too when it needs quotes", () => {
    expect(csvCell("=A1;B1")).toBe(`"'=A1;B1"`);
  });
});

describe("toCsv", () => {
  it("joins fields with semicolons and rows with CRLF, ending with a row break", () => {
    expect(
      toCsv([
        ["Datum", "Timmar"],
        ["2026-02-01", 4],
      ]),
    ).toBe("Datum;Timmar\r\n2026-02-01;4\r\n");
  });

  it("is just a row break for no rows at all", () => {
    expect(toCsv([])).toBe("\r\n");
  });
});

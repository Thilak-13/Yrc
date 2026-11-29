import { describe, expect, it } from "vitest";
import { escapeCsvCell, toCsv } from "./csv";

describe("escapeCsvCell", () => {
  it("leaves plain values alone", () => {
    expect(escapeCsvCell("Pulse Coders")).toBe("Pulse Coders");
    expect(escapeCsvCell(268922)).toBe("268922");
    expect(escapeCsvCell(null)).toBe("");
    expect(escapeCsvCell(undefined)).toBe("");
    expect(escapeCsvCell(true)).toBe("yes");
    expect(escapeCsvCell(false)).toBe("no");
  });

  it("neutralises formula injection", () => {
    expect(escapeCsvCell('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(escapeCsvCell("+91 98765")).toBe("'+91 98765");
    expect(escapeCsvCell("-2+3")).toBe("'-2+3");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCsvCell("\tcmd")).toBe("'\tcmd");
    expect(escapeCsvCell("\rcmd")).toBe(`"'\rcmd"`);
  });

  it("does not treat negative numbers as formulas", () => expect(escapeCsvCell(-5)).toBe("-5"));

  it("quotes commas, quotes, newlines and edge whitespace", () => {
    expect(escapeCsvCell("Easwari, Chennai")).toBe(`"Easwari, Chennai"`);
    expect(escapeCsvCell(`say "hi"`)).toBe(`"say ""hi"""`);
    expect(escapeCsvCell("line1\nline2")).toBe(`"line1\nline2"`);
    expect(escapeCsvCell(" padded ")).toBe(`" padded "`);
  });

  it("writes dates as ISO strings", () => expect(escapeCsvCell(new Date("2027-01-29T03:30:00Z"))).toBe("2027-01-29T03:30:00.000Z"));
});

describe("toCsv", () => {
  it("adds a BOM, header row and CRLF line endings", () => {
    expect(
      toCsv(
        ["a", "b"],
        [
          ["x", 1],
          ["=1", null],
        ],
      ),
    ).toBe("﻿a,b\r\nx,1\r\n'=1,\r\n");
  });
});

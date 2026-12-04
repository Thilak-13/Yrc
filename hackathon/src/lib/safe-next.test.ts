import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("sign-in return path", () => {
  it("preserves local routes and query parameters", () => {
    expect(safeNext("/join/DEMOTEAM?from=invite#join")).toBe("/join/DEMOTEAM?from=invite#join");
    expect(safeNext(["/scanner", "//outside.test"])).toBe("/scanner");
  });
  it("refuses external, backslash and whitespace redirects", () => {
    for (const value of [undefined, "https://outside.test", "//outside.test", "/\\outside.test", "/\n/outside.test", "javascript:alert(1)"]) expect(safeNext(value)).toBe("/onboarding");
  });
});

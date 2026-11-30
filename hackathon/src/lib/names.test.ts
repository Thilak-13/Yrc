import { describe, expect, it } from "vitest";
import { firstName } from "./names";

describe("firstName", () => {
  it("skips honorifics and falls back sensibly", () => {
    expect(firstName("Dr. Meera Nair")).toBe("Meera");
    expect(firstName("Prof Rahul Menon")).toBe("Rahul");
    expect(firstName("  Sana   Iyer ")).toBe("Sana");
    expect(firstName("Dr.")).toBe("Dr.");
    expect(firstName("sana.iyer@college.in")).toBe("sana.iyer");
  });
});

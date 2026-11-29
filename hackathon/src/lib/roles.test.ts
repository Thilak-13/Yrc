import { describe, expect, it } from "vitest";
import { homeForRole, isBootstrapAdmin, normaliseRole } from "./roles";

describe("normaliseRole", () => {
  it("keeps known roles", () => expect(normaliseRole("JUDGE")).toBe("JUDGE"));
  it("falls back to PARTICIPANT for missing or unknown values", () => {
    expect(normaliseRole(undefined)).toBe("PARTICIPANT");
    expect(normaliseRole("SUPERUSER")).toBe("PARTICIPANT");
  });
});

describe("homeForRole", () => {
  it.each([
    ["ADMIN", "/admin"],
    ["JUDGE", "/judge"],
    ["MENTOR", "/judge"],
    ["VOLUNTEER", "/scanner"],
    ["PARTICIPANT", "/dashboard"],
  ] as const)("%s -> %s", (role, path) => expect(homeForRole(role)).toBe(path));
});

describe("isBootstrapAdmin", () => {
  const list = " Admin@Example.com, second@yrc.in ,";
  it("matches case-insensitively and ignores whitespace", () => {
    expect(isBootstrapAdmin("admin@example.com", list)).toBe(true);
    expect(isBootstrapAdmin("  SECOND@yrc.in ", list)).toBe(true);
  });
  it("rejects other emails and empty lists", () => {
    expect(isBootstrapAdmin("someone@else.com", list)).toBe(false);
    expect(isBootstrapAdmin("admin@example.com", "")).toBe(false);
    expect(isBootstrapAdmin("", list)).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { issuePassToken, passTokenHash, verifyPassToken } from "./token";

const KEY = "k".repeat(64);
const ID = "3f2b8c1e-9a4d-4e6f-8b2a-1c0d9e8f7a6b";

describe("pass tokens", () => {
  it("round-trips a member id", () => {
    const t = issuePassToken(ID, KEY);
    expect(t).toMatch(/^YRC1\.[0-9a-f]{32}\.[A-Za-z0-9_-]{22}$/);
    expect(verifyPassToken(t, KEY)).toBe(ID);
  });
  it("is deterministic per member", () => expect(issuePassToken(ID, KEY)).toBe(issuePassToken(ID, KEY)));
  it("rejects forged, altered or malformed tokens", () => {
    const t = issuePassToken(ID, KEY);
    expect(verifyPassToken(t, "x".repeat(64))).toBeNull();
    expect(verifyPassToken(t.replace(/.$/, (c) => (c === "A" ? "B" : "A")), KEY)).toBeNull();
    expect(verifyPassToken(t.replace("3f2b", "3f2c"), KEY)).toBeNull();
    for (const bad of ["", "YRC1", "YRC2.abc.def", "not a token", `${t}.extra`]) expect(verifyPassToken(bad, KEY)).toBeNull();
  });
  it("hashes tokens to 64 hex chars", () => expect(passTokenHash(issuePassToken(ID, KEY))).toMatch(/^[0-9a-f]{64}$/));
  it("refuses to run without a strong secret", () => {
    const prev = process.env.QR_SIGNING_SECRET;
    process.env.QR_SIGNING_SECRET = "short";
    expect(() => issuePassToken(ID)).toThrow(/QR_SIGNING_SECRET/);
    process.env.QR_SIGNING_SECRET = prev;
  });
});

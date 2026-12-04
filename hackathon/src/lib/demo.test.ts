import { describe, expect, it } from "vitest";
import { isLocalDemo } from "./demo";

describe("local demo isolation", () => {
  const env = { NODE_ENV: "development", LOCAL_DEMO_MODE: "true", NEXT_PUBLIC_APP_URL: "http://localhost:3100", DATABASE_URL: "postgresql://localhost/hackathon_demo" } as NodeJS.ProcessEnv;
  it("requires explicit development mode and local demo database", () => {
    expect(isLocalDemo(env)).toBe(true);
    for (const change of [{ NODE_ENV: "production" }, { LOCAL_DEMO_MODE: "false" }, { NEXT_PUBLIC_APP_URL: "https://hackathon.yrceec.org.in" }, { DATABASE_URL: "postgresql://localhost/hackathon" }, { DATABASE_URL: "postgresql://remote/hackathon_demo" }]) {
      expect(isLocalDemo({ ...env, ...change })).toBe(false);
    }
  });
});

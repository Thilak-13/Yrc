import { describe, expect, it } from "vitest";
import { checkRepo, parseGitHubRepo, repoUrl } from "./github";

const freezeAt = new Date("2027-01-30T01:30:00Z");
const reply = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });
const commit = (date: string) => [{ sha: "abc1234def", commit: { committer: { date } } }];

describe("parseGitHubRepo", () => {
  it("accepts repository links in the shapes people paste", () => {
    for (const url of [
      "https://github.com/yrc-eec/lifeline",
      "https://github.com/yrc-eec/lifeline/",
      "https://github.com/yrc-eec/lifeline.git",
      "http://www.github.com/yrc-eec/lifeline/tree/main/src",
      "  https://github.com/yrc-eec/lifeline  ",
    ]) {
      expect(parseGitHubRepo(url), url).toEqual({ owner: "yrc-eec", repo: "lifeline" });
    }
    expect(repoUrl({ owner: "yrc-eec", repo: "lifeline" })).toBe("https://github.com/yrc-eec/lifeline");
  });

  it("rejects anything that isn't a github.com repository", () => {
    for (const url of ["github.com/a/b", "https://gitlab.com/a/b", "https://github.com/onlyowner", "https://github.com/-bad/repo", "javascript:alert(1)", "https://github.com/a/.."]) {
      expect(parseGitHubRepo(url), url).toBeNull();
    }
  });
});

describe("checkRepo", () => {
  const ref = { owner: "yrc-eec", repo: "lifeline" };

  it("only confirms the repository while the round is open", async () => {
    const r = await checkRepo(ref, { freezeAt, now: new Date("2027-01-29T20:00:00Z"), fetchImpl: reply(200, commit("2027-01-29T19:00:00Z")) });
    expect(r.status).toBe("FOUND");
  });

  it("after the freeze, records the head commit and flags one dated later", async () => {
    const after = new Date("2027-01-30T01:35:00Z");
    const ok = await checkRepo(ref, { freezeAt, now: after, fetchImpl: reply(200, commit("2027-01-30T01:29:00Z")) });
    expect(ok).toEqual({ status: "VERIFIED", sha: "abc1234def", committedAt: new Date("2027-01-30T01:29:00Z") });
    const late = await checkRepo(ref, { freezeAt, now: after, fetchImpl: reply(200, commit("2027-01-30T01:31:00Z")) });
    expect(late.status).toBe("LATE_COMMITS");
  });

  it("treats private, missing and empty repositories as not found, and outages as retryable", async () => {
    const now = new Date("2027-01-30T02:00:00Z");
    expect((await checkRepo(ref, { freezeAt, now, fetchImpl: reply(404, {}) })).status).toBe("NOT_FOUND");
    expect((await checkRepo(ref, { freezeAt, now, fetchImpl: reply(409, {}) })).status).toBe("NOT_FOUND");
    expect((await checkRepo(ref, { freezeAt, now, fetchImpl: reply(403, { message: "rate limited" }) })).status).toBe("UNREACHABLE");
    expect((await checkRepo(ref, { freezeAt, now, fetchImpl: async () => Promise.reject(new Error("offline")) })).status).toBe("UNREACHABLE");
  });

  it("sends the token when one is configured", async () => {
    let auth: string | undefined;
    await checkRepo(ref, {
      freezeAt,
      now: freezeAt,
      token: "t0ken",
      fetchImpl: async (_u, init) => {
        auth = (init?.headers as Record<string, string>).Authorization;
        return new Response(JSON.stringify(commit("2027-01-30T01:00:00Z")), { status: 200 });
      },
    });
    expect(auth).toBe("Bearer t0ken");
  });
});

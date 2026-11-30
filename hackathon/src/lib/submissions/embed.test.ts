import { describe, expect, it } from "vitest";
import { youtubeId } from "./embed";

describe("youtubeId", () => {
  it("finds the id in the common link shapes", () => {
    for (const url of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s",
      "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://youtu.be/dQw4w9WgXcQ?si=abc",
      "https://www.youtube.com/shorts/dQw4w9WgXcQ",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    ]) {
      expect(youtubeId(url), url).toBe("dQw4w9WgXcQ");
    }
  });

  it("ignores other sites, malformed ids and nonsense", () => {
    for (const url of ["https://vimeo.com/123", "https://youtube.com/watch?v=short", "https://evil.com/watch?v=dQw4w9WgXcQ", "not a url", null]) {
      expect(youtubeId(url), String(url)).toBeNull();
    }
  });
});

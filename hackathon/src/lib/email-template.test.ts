import { describe, expect, it } from "vitest";
import { esc, renderEmail } from "./email-template";

describe("email template", () => {
  it("escapes user-provided text so a team name can't inject HTML", () => {
    const { html } = renderEmail({ preheader: "p", heading: "Team <b>Hax</b>", paragraphs: ['Lead "Arun" & <script>alert(1)</script>'] });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>Hax</b>");
    expect(html).toContain("Team &lt;b&gt;Hax&lt;/b&gt;");
    expect(html).toContain("&lt;script&gt;");
    expect(esc(`'"&<>`)).toBe("&#39;&quot;&amp;&lt;&gt;");
  });

  it("includes the call to action in both HTML and plain text", () => {
    const { html, text } = renderEmail({ preheader: "p", heading: "H", paragraphs: ["One", "Two"], cta: { label: "Open pass", url: "https://x.in/dashboard/pass" }, footnote: "F" });
    expect(html).toContain('href="https://x.in/dashboard/pass"');
    expect(text).toBe("H\n\nOne\nTwo\n\nOpen pass: https://x.in/dashboard/pass\n\nF");
  });
});

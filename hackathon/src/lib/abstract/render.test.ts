import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderAbstract } from "./render";
import { abstractFinalSchema, abstractLength, ABSTRACT_MAX, ABSTRACT_MIN } from "./validation";

const html = (s: string) => renderToStaticMarkup(createElement(Fragment, null, ...renderAbstract(s)));

describe("renderAbstract", () => {
  it("escapes HTML and scripts instead of rendering them", () => {
    const out = html('<script>alert("x")</script> <img src=x onerror=alert(1)> <b>hi</b>');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
    expect(out).not.toContain("<b>");
    expect(out).toContain("&lt;script&gt;");
    expect(out).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("does not turn markdown links or raw URLs into anchors", () => {
    const out = html("[click](javascript:alert(1)) https://example.com");
    expect(out).not.toContain("<a");
    expect(out).toContain("[click](javascript:alert(1))");
  });

  it("renders bold and italic, escaping their contents", () => {
    expect(html("A **bold** and *italic* word")).toBe("<p class=\"my-3 leading-relaxed\">A <strong>bold</strong> and <em>italic</em> word</p>");
    expect(html("**<i>x</i>**")).toContain("<strong>&lt;i&gt;x&lt;/i&gt;</strong>");
  });

  it("leaves unmatched markers as literal text", () => {
    expect(html("2 * 3 = 6 and **unclosed")).toContain("2 * 3 = 6 and **unclosed");
    expect(html("a * b * c")).not.toContain("<em>");
    expect(html("*x* and **y**")).toContain("<em>x</em> and <strong>y</strong>");
  });

  it("renders bullet lists, paragraphs and line breaks", () => {
    const out = html("Intro line one\nline two\n\n- first\n- **second**\n\nOutro");
    expect(out).toContain("Intro line one<br/>line two");
    expect(out).toContain('<ul class="my-3 list-disc space-y-1 pl-6"><li>first</li><li><strong>second</strong></li></ul>');
    expect(out).toContain(">Outro</p>");
    expect((out.match(/<p /g) ?? []).length).toBe(2);
  });

  it("splits a block that mixes text and bullets", () => {
    const out = html("Our goals:\n- one\n- two\nThat's all.");
    expect(out).toMatch(/<p[^>]*>Our goals:<\/p><ul[^>]*><li>one<\/li><li>two<\/li><\/ul><p[^>]*>That&#x27;s all.<\/p>/);
  });

  it("returns nothing for empty input", () => {
    expect(renderAbstract("   \n  ")).toEqual([]);
  });
});

describe("abstract validation", () => {
  it("counts trimmed characters and normalises line endings", () => {
    expect(abstractLength("  ab\r\ncd  ")).toBe(5);
  });
  it("requires 300–3000 characters to submit", () => {
    expect(abstractFinalSchema.safeParse("x".repeat(ABSTRACT_MIN - 1)).success).toBe(false);
    expect(abstractFinalSchema.safeParse(`  ${"x".repeat(ABSTRACT_MIN)}  `).success).toBe(true);
    expect(abstractFinalSchema.safeParse("x".repeat(ABSTRACT_MAX + 1)).success).toBe(false);
  });
});

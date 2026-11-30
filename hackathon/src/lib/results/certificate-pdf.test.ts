import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { certificateBody, drawable, renderCertificatePdf } from "./certificate-pdf";
import { newCertCode, CERT_CODE_PATTERN, linkedInAddUrl } from "./certificates";

const event = { name: "YRC Hackathon 2027", venue: "Easwari Engineering College, Chennai", startsAt: new Date("2027-01-29T03:30:00Z"), endsAt: new Date("2027-01-30T03:30:00Z") };
const base = { id: "c1", certCode: "YRC27-K7Q2-M9XA", recipientName: "Sana Iyer", category: "PARTICIPATION" as const, awardTitle: null, teamName: "Lifeline Labs", teamCode: "YRC27-002", issuedAt: new Date("2027-01-30T10:00:00Z"), revokedAt: null };

describe("certificates", () => {
  it("says the right thing for each kind", () => {
    expect(certificateBody(base, event)).toBe(
      "took part in YRC Hackathon 2027, a 24-hour hackathon held on 29–30 January 2027 at Easwari Engineering College, Chennai, with team Lifeline Labs (YRC27-002).",
    );
    expect(certificateBody({ ...base, category: "WINNER", awardTitle: "First runner-up" }, event)).toMatch(/^was awarded “First runner-up” at YRC Hackathon 2027/);
    expect(certificateBody({ ...base, category: "JUDGE", teamName: null, teamCode: null }, event)).toMatch(/^served on the judging panel/);
  });

  it("renders a PDF, even for names the standard fonts can't draw", async () => {
    for (const name of ["Sana Iyer", "Zoë Fernández", "தமிழ் Selvi", "A very long name that goes on and on beyond what fits on a single line"]) {
      const pdf = await renderCertificatePdf({ ...base, recipientName: name }, event, "https://hack.example.in/verify/YRC27-K7Q2-M9XA");
      expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
      expect(pdf.length).toBeGreaterThan(10_000);
    }
  });

  it("keeps accents the font can draw and drops scripts it can't", async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.TimesRoman);
    expect(drawable(font, "Zoë Fernández")).toBe("Zoë Fernández");
    expect(drawable(font, "Łukasz Ōta")).toBe("Lukasz Ota");
    expect(drawable(font, "தமிழ் Selvi")).toBe("Selvi");
  });

  it("makes readable, unambiguous codes and LinkedIn links", () => {
    const codes = new Set(Array.from({ length: 500 }, newCertCode));
    expect(codes.size).toBe(500);
    for (const c of codes) expect(c).toMatch(CERT_CODE_PATTERN);
    expect([...codes].join("")).not.toMatch(/[01IOL]/);
    const link = new URL(linkedInAddUrl(base, "https://hack.example.in"));
    expect(link.searchParams.get("certId")).toBe("YRC27-K7Q2-M9XA");
    expect(link.searchParams.get("certUrl")).toBe("https://hack.example.in/verify/YRC27-K7Q2-M9XA");
    expect(link.searchParams.get("name")).toBe("YRC Hackathon 2027 · Participant");
  });
});

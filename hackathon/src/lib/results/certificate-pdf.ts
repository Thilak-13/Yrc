/**
 * Certificate PDF (A4 landscape), drawn with pdf-lib so it needs no browser. The QR code and the
 * printed code both lead to /verify/<code>, where anyone can confirm it's genuine.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb, setCharacterSpacing, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { formatEventDates, formatISTDate } from "@/lib/event-format";
import { CATEGORY_TITLE, type CertificateView } from "./certificates";

const MAROON = rgb(0x6a / 255, 0x08 / 255, 0x15 / 255);
const INK = rgb(0x1a / 255, 0x01 / 255, 0x04 / 255);
const GOLD = rgb(0xb8 / 255, 0x95 / 255, 0x2f / 255);
const MUTED = rgb(0x6b / 255, 0x5a / 255, 0x5d / 255);
const CREAM = rgb(0xfb / 255, 0xf8 / 255, 0xf3 / 255);

let logo: Promise<Buffer> | null = null;
// The emblem with a transparent background (yrc-logo.png has a grey square behind it).
const logoBytes = () => (logo ??= readFile(join(process.cwd(), "public/yrc-emblem.png")));

type EventFacts = { name: string; venue: string; startsAt: Date; endsAt: Date };

/** What the certificate says, by category. */
export function certificateBody(c: Pick<CertificateView, "category" | "awardTitle" | "teamName" | "teamCode">, e: EventFacts): string {
  const when = formatEventDates(e.startsAt, e.endsAt);
  const at = `${e.name}, a 24-hour hackathon held on ${when} at ${e.venue}`;
  const team = c.teamName ? `, with team ${c.teamName}${c.teamCode ? ` (${c.teamCode})` : ""}` : "";
  switch (c.category) {
    case "WINNER":
      return c.awardTitle ? `was awarded \u201c${c.awardTitle}\u201d at ${at}${team}.` : `won an award at ${at}${team}.`;
    case "FINALIST":
      return `was a finalist at ${at}${team}.`;
    case "JUDGE":
      return `served on the judging panel of ${at}, reviewing and scoring the teams' work.`;
    case "MENTOR":
      return `mentored participating teams at ${at}.`;
    default:
      return `took part in ${at}${team}.`;
  }
}

/**
 * Standard PDF fonts cover Latin-1 only: keep characters they can draw (é, ë, ñ…), fall back to
 * the plain letter for other accented ones, and drop what they can't draw at all.
 */
// Letters with no Unicode decomposition to a plain one, so NFKD can't help.
const PLAIN: Record<string, string> = { Ł: "L", ł: "l", Đ: "D", đ: "d", Ħ: "H", ħ: "h", ı: "i", Ŀ: "L", ŀ: "l", Ŧ: "T", ŧ: "t", ĸ: "k" };

export function drawable(font: Pick<PDFFont, "getCharacterSet">, text: string): string {
  const ok = new Set(font.getCharacterSet());
  const fits = (ch: string) => ok.has(ch.codePointAt(0)!);
  return [...text.normalize("NFC")]
    .map((ch) => (fits(ch) ? ch : (PLAIN[ch] ?? [...ch.normalize("NFKD")].filter(fits).join(""))))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function centred(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = INK, spacing = 0) {
  const width = font.widthOfTextAtSize(text, size) + spacing * Math.max(0, text.length - 1);
  if (spacing) page.pushOperators(setCharacterSpacing(spacing));
  page.drawText(text, { x: (page.getWidth() - width) / 2, y, size, font, color });
  if (spacing) page.pushOperators(setCharacterSpacing(0));
}

export async function renderCertificatePdf(c: CertificateView, event: EventFacts, verifyUrl: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${CATEGORY_TITLE[c.category]} · ${c.recipientName}`);
  doc.setAuthor("Youth Red Cross, Easwari Engineering College");
  doc.setSubject(`${event.name} certificate ${c.certCode}`);
  const page = doc.addPage([841.89, 595.28]);
  const W = page.getWidth();
  const H = page.getHeight();
  const [serif, serifBold, serifItalic, serifBoldItalic, sans, sansBold, mono] = await Promise.all([
    doc.embedFont(StandardFonts.TimesRoman),
    doc.embedFont(StandardFonts.TimesRomanBold),
    doc.embedFont(StandardFonts.TimesRomanItalic),
    doc.embedFont(StandardFonts.TimesRomanBoldItalic),
    doc.embedFont(StandardFonts.Helvetica),
    doc.embedFont(StandardFonts.HelveticaBold),
    doc.embedFont(StandardFonts.CourierBold),
  ]);

  // Paper, frames and corner ornaments.
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: CREAM });
  page.drawRectangle({ x: 20, y: 20, width: W - 40, height: H - 40, borderColor: MAROON, borderWidth: 3 });
  page.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderColor: GOLD, borderWidth: 0.8 });
  for (const [x, y, dx, dy] of [
    [30, 30, 1, 1],
    [W - 30, 30, -1, 1],
    [30, H - 30, 1, -1],
    [W - 30, H - 30, -1, -1],
  ]) {
    page.drawLine({ start: { x: x + dx * 8, y: y + dy * 8 }, end: { x: x + dx * 44, y: y + dy * 8 }, thickness: 2, color: GOLD });
    page.drawLine({ start: { x: x + dx * 8, y: y + dy * 8 }, end: { x: x + dx * 8, y: y + dy * 44 }, thickness: 2, color: GOLD });
  }

  // Header.
  const png = await doc.embedPng(await logoBytes());
  const logoH = 60;
  const logoW = (png.width / png.height) * logoH;
  page.drawImage(png, { x: W / 2 - logoW / 2, y: H - 114, width: logoW, height: logoH });
  centred(page, "YOUTH RED CROSS  ·  EASWARI ENGINEERING COLLEGE", H - 132, sansBold, 9, MAROON, 2);
  centred(page, drawable(serifBold, CATEGORY_TITLE[c.category]), H - 180, serifBold, 34, INK);
  page.drawLine({ start: { x: W / 2 - 36, y: H - 194 }, end: { x: W / 2 + 36, y: H - 194 }, thickness: 1.5, color: GOLD });
  centred(page, "This is to certify that", H - 228, serifItalic, 15, MUTED);

  // Recipient, shrunk to fit long names.
  const name = drawable(serifBoldItalic, c.recipientName) || "Participant";
  let size = 40;
  while (size > 22 && serifBoldItalic.widthOfTextAtSize(name, size) > 620) size -= 1;
  centred(page, name, H - 278, serifBoldItalic, size, MAROON);
  page.drawLine({ start: { x: W / 2 - 240, y: H - 292 }, end: { x: W / 2 + 240, y: H - 292 }, thickness: 0.8, color: GOLD });

  // Citation.
  const body = drawable(serif, certificateBody(c, event));
  wrap(body, serif, 15, 600).forEach((line, i) => centred(page, line, H - 328 - i * 22, serif, 15, INK));

  // Footer: issuer, seal, verification.
  const issued = `Issued ${formatISTDate(c.issuedAt)}`;
  page.drawText(issued, { x: 70, y: 112, size: 10, font: sansBold, color: INK });
  page.drawText("Youth Red Cross Unit", { x: 70, y: 97, size: 9, font: sans, color: MUTED });
  page.drawText("Easwari Engineering College, Chennai", { x: 70, y: 84, size: 9, font: sans, color: MUTED });

  page.drawCircle({ x: W / 2, y: 100, size: 38, borderColor: MAROON, borderWidth: 1.6, color: CREAM });
  page.drawCircle({ x: W / 2, y: 100, size: 31, borderColor: GOLD, borderWidth: 0.8 });
  centred(page, "YRC", 100, serifBold, 18, MAROON);
  centred(page, "HACKATHON 2027", 88, sansBold, 4.6, MAROON, 0.5);

  const qr = await QRCode.toBuffer(verifyUrl, { type: "png", errorCorrectionLevel: "M", margin: 1, width: 300, color: { dark: "#1a0104", light: "#fbf8f3" } });
  const qrImage = await doc.embedPng(qr);
  page.drawImage(qrImage, { x: W - 142, y: 62, width: 72, height: 72 });
  const right = (text: string, y: number, font: PDFFont, s: number, color = MUTED) => page.drawText(text, { x: W - 152 - font.widthOfTextAtSize(text, s), y, size: s, font, color });
  right("Verify this certificate", 118, sansBold, 8.5, INK);
  right(c.certCode, 104, mono, 10, MAROON);
  right(drawable(sans, verifyUrl.replace(/^https?:\/\//, "")), 91, sans, 7.5);

  return doc.save();
}

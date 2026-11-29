import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { InvoiceData } from "./invoice-data";

const MAROON = rgb(0.416, 0.031, 0.082);
const GOLD = rgb(0.922, 0.847, 0.431);
const GREY = rgb(0.4, 0.35, 0.36);

// Standard PDF fonts have no ₹ glyph, so amounts are printed as "INR 1,180.00".
const inr = (paise: number) =>
  "INR " + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const IST = (d: Date) =>
  d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST";

/** Renders a payment receipt for college reimbursement. Rendered on demand from the database. */
export async function renderInvoicePdf(data: InvoiceData): Promise<Uint8Array> {
  const { order, team, track, items, leader } = data;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Receipt ${order.invoiceNumber}`);
  pdf.setAuthor("YRC Hackathon 2027 — Youth Red Cross, Easwari Engineering College");
  const page = pdf.addPage([595.28, 841.89]); // A4
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const { width } = page.getSize();
  const M = 50;
  let y = 790;

  const text = (s: string, x: number, size = 10, f = font, color = rgb(0.13, 0.01, 0.02)) => page.drawText(s, { x, y, size, font: f, color });
  const right = (s: string, xRight: number, size = 10, f = font) => text(s, xRight - f.widthOfTextAtSize(s, size), size, f);

  page.drawRectangle({ x: 0, y: 815, width, height: 27, color: MAROON });
  page.drawRectangle({ x: 0, y: 811, width, height: 4, color: GOLD });
  text("YRC Hackathon 2027", M, 22, bold, MAROON);
  right("PAYMENT RECEIPT", width - M, 12, bold);
  y -= 16;
  text("Hosted by the Youth Red Cross, Easwari Engineering College, Ramapuram, Chennai", M, 9, font, GREY);
  y -= 34;

  const meta: [string, string][] = [
    ["Receipt no.", order.invoiceNumber ?? "—"],
    ["Paid on", order.paidAt ? IST(order.paidAt) : "—"],
    ["Razorpay payment ID", order.razorpayPaymentId ?? "—"],
    ["Team", `${team.name} (${team.teamCode})`],
    ["Track", track.name],
    ["Paid by", leader ? `${leader.fullName} · ${leader.email}` : "—"],
    ["Institution", leader?.institution ?? "—"],
  ];
  for (const [k, v] of meta) {
    text(k, M, 10, bold);
    text(v, M + 140, 10);
    y -= 16;
  }

  y -= 14;
  page.drawRectangle({ x: M, y: y - 6, width: width - 2 * M, height: 22, color: rgb(0.96, 0.94, 0.88) });
  text("Item", M + 8, 10, bold);
  right("Qty", M + 340, 10, bold);
  right("Unit price", M + 420, 10, bold);
  right("Amount", width - M - 8, 10, bold);
  y -= 26;
  for (const it of items) {
    const desc = it.description.length > 60 ? it.description.slice(0, 57) + "…" : it.description;
    text(desc, M + 8, 10);
    right(String(it.quantity), M + 340);
    right(inr(it.unitPricePaise), M + 420);
    right(inr(it.lineTotalPaise), width - M - 8);
    y -= 18;
  }
  y -= 6;
  page.drawLine({ start: { x: M, y: y + 8 }, end: { x: width - M, y: y + 8 }, thickness: 0.7, color: GREY });
  const totals: [string, number, boolean][] = [
    ["Subtotal", order.subtotalPaise, false],
    [`GST (${track.gstPercent}%)`, order.gstPaise, false],
    ["Total paid", order.totalPaise, true],
  ];
  for (const [k, v, strong] of totals) {
    y -= 6;
    right(k, M + 370, strong ? 12 : 10, strong ? bold : font); // leaves room for the widest amount
    right(inr(v), width - M - 8, strong ? 12 : 10, strong ? bold : font);
    y -= 14;
  }

  y = 90;
  text("This is a computer-generated receipt for a payment made via Razorpay.", M, 8, font, GREY);
  y -= 12;
  text("Questions: yrc@eec.srmrmp.edu.in", M, 8, font, GREY);
  return pdf.save();
}

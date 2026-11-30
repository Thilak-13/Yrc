import { NextResponse } from "next/server";
import { getEventSettings } from "@/lib/event-settings";
import { renderCertificatePdf } from "@/lib/results/certificate-pdf";
import { getCertificateByCode } from "@/lib/results/certificates";

/** Public: a certificate is meant to be shared, and its code is unguessable. */
export async function GET(req: Request, ctx: RouteContext<"/api/certificates/[code]">) {
  const { code } = await ctx.params;
  const cert = await getCertificateByCode(code);
  if (!cert || cert.revokedAt) return NextResponse.json({ error: "not found" }, { status: 404 });
  const settings = await getEventSettings();
  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
  const pdf = await renderCertificatePdf(cert, settings, `${origin}/verify/${cert.certCode}`);
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="YRC-Hackathon-2027-certificate-${cert.certCode}.pdf"`,
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}

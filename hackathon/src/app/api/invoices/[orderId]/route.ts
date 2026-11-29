import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { teamMembers } from "@/db/schema";
import { auth } from "@/lib/auth";
import { getInvoiceData } from "@/lib/billing/invoice-data";
import { renderInvoicePdf } from "@/lib/billing/invoice-pdf";
import { normaliseRole } from "@/lib/roles";

export async function GET(req: Request, ctx: RouteContext<"/api/invoices/[orderId]">) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return NextResponse.json({ error: "sign in required" }, { status: 401 });

  const { orderId } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const data = await getInvoiceData(orderId);
  if (!data || data.order.status !== "PAID") return NextResponse.json({ error: "not found" }, { status: 404 });

  const isAdmin = normaliseRole(session.user.role) === "ADMIN";
  if (!isAdmin) {
    const [member] = await db
      .select({ id: teamMembers.id })
      .from(teamMembers)
      .where(and(eq(teamMembers.teamId, data.team.id), eq(teamMembers.userId, session.user.id)));
    // Same 404 as a missing order, so receipts can't be probed by id.
    if (!member) return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const pdf = await renderInvoicePdf(data);
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${data.order.invoiceNumber}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}

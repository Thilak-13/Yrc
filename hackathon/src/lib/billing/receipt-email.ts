import { renderEmail } from "@/lib/email-template";
import { sendMail } from "@/lib/mailer";
import { getInvoiceData } from "./invoice-data";
import { formatINR } from "./pricing";

const appUrl = () => process.env.NEXT_PUBLIC_APP_URL ?? "";

/** The team lead's payment receipt. Queue it with queueReceiptEmail() in src/lib/notifications.ts. */
export async function sendReceiptEmail(orderId: string) {
  const data = await getInvoiceData(orderId);
  if (!data?.leader || data.order.status !== "PAID") return;
  const total = formatINR(data.order.totalPaise);
  const { html, text } = renderEmail({
    preheader: `Paid ${total} · receipt ${data.order.invoiceNumber}`,
    heading: "You're registered for YRC Hackathon 2027!",
    paragraphs: [
      `Team ${data.team.name} (${data.team.teamCode}) is confirmed on the ${data.track.name} track.`,
      `Amount paid: ${total}. Receipt number ${data.order.invoiceNumber}.`,
      "Next: choose your problem statement and submit your idea abstract from your dashboard before Round 1 closes.",
    ],
    cta: { label: "Download your receipt (PDF)", url: `${appUrl()}/api/invoices/${orderId}` },
    footnote: "Your teammates have been emailed too. Each of you has your own QR pass on the dashboard.",
  });
  await sendMail({ to: data.leader.email, subject: `Registration confirmed — ${data.team.name} (${data.team.teamCode})`, text, html });
}

import { sendMail } from "@/lib/mailer";
import { getQueue, QUEUES, type EmailJob } from "@/lib/queue";
import { getInvoiceData } from "./invoice-data";
import { formatINR } from "./pricing";

export async function queueReceiptEmail(orderId: string) {
  const job: EmailJob = { kind: "receipt", orderId };
  const q = getQueue(QUEUES.email);
  if (q) await q.add("receipt", job, { jobId: `receipt-${orderId}` });
  else await sendReceiptEmail(orderId);
}

export async function sendReceiptEmail(orderId: string) {
  const data = await getInvoiceData(orderId);
  if (!data?.leader || data.order.status !== "PAID") return;
  const url = `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/api/invoices/${orderId}`;
  const total = formatINR(data.order.totalPaise);
  await sendMail({
    to: data.leader.email,
    subject: `Registration confirmed — ${data.team.name} (${data.team.teamCode})`,
    text: `Your team ${data.team.name} (${data.team.teamCode}) is registered for YRC Hackathon 2027. Paid: ${total}. Receipt ${data.order.invoiceNumber}: ${url}`,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 520px; margin: 0 auto;">
        <div style="height: 6px; background: linear-gradient(90deg,#8b0c1e,#6a0815,#ebd86e); border-radius: 3px;"></div>
        <h2 style="color:#6a0815;">You're registered for YRC Hackathon 2027!</h2>
        <p>Team <strong>${data.team.name}</strong> (<code>${data.team.teamCode}</code>) — ${data.track.name}</p>
        <p>Amount paid: <strong>${total}</strong><br/>Receipt no. ${data.order.invoiceNumber}</p>
        <p><a href="${url}" style="color:#8b0c1e;font-weight:700;">Download your receipt (PDF)</a></p>
        <p style="color:#666;font-size:13px;">See you on 29–30 January 2027 at Easwari Engineering College.</p>
      </div>`,
  });
}

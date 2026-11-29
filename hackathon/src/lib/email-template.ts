/** Escapes user-provided text (team names, people's names) before it goes into email HTML. */
export function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export type EmailContent = {
  /** Short preview line shown by inbox apps. Plain text. */
  preheader: string;
  heading: string;
  /** Paragraphs as plain text; they are escaped here. */
  paragraphs: string[];
  cta?: { label: string; url: string };
  footnote?: string;
};

/** One branded, inline-styled layout for every email the platform sends. Inputs are plain text. */
export function renderEmail(c: EmailContent): { html: string; text: string } {
  const p = c.paragraphs.map((t) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#3d2a2c;">${esc(t)}</p>`).join("");
  const cta = c.cta
    ? `<p style="margin:24px 0 8px;"><a href="${esc(c.cta.url)}" style="display:inline-block;background:#6a0815;color:#fffaf0;text-decoration:none;font-weight:700;font-size:15px;padding:12px 22px;border-radius:12px;">${esc(c.cta.label)}</a></p>
       <p style="margin:0;font-size:12px;color:#8a7b7c;">Or open: <a href="${esc(c.cta.url)}" style="color:#8b0c1e;">${esc(c.cta.url)}</a></p>`
    : "";
  const foot = c.footnote ? `<p style="margin:22px 0 0;font-size:12px;line-height:1.5;color:#8a7b7c;">${esc(c.footnote)}</p>` : "";
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f6efe6;">
<span style="display:none;max-height:0;overflow:hidden;">${esc(c.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6efe6;padding:28px 12px;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 12px 32px -16px rgba(106,8,21,.25);">
<tr><td style="height:6px;background:linear-gradient(90deg,#8b0c1e,#6a0815,#ebd86e);"></td></tr>
<tr><td style="padding:28px 32px 8px;">
<p style="margin:0;font-size:11px;font-weight:800;letter-spacing:.25em;text-transform:uppercase;color:#8b0c1e;">YRC Hackathon 2027</p>
<h1 style="margin:10px 0 18px;font-size:24px;line-height:1.25;color:#1a0104;">${esc(c.heading)}</h1>
${p}${cta}${foot}
</td></tr>
<tr><td style="padding:20px 32px 26px;border-top:1px solid #f0e6da;font-size:12px;color:#8a7b7c;">
Hosted by the Youth Red Cross, Easwari Engineering College · Ramapuram, Chennai<br/>Questions? <a href="mailto:yrc@eec.srmrmp.edu.in" style="color:#8b0c1e;">yrc@eec.srmrmp.edu.in</a>
</td></tr>
</table></td></tr></table></body></html>`;
  const text = [c.heading, "", ...c.paragraphs, ...(c.cta ? ["", `${c.cta.label}: ${c.cta.url}`] : []), ...(c.footnote ? ["", c.footnote] : [])].join("\n");
  return { html, text };
}

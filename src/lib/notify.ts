// Email to the team: an alert for each new lead, and the Monday digest.
// Sent through Resend (https://resend.com) when RESEND_API_KEY is set; otherwise nothing is sent.
// Who gets them: ALERT_EMAILS (comma-separated), or everyone on TEAM_EMAILS.
import { companyName } from "./company";
import { sourceLabel, type Lead } from "./crm";

const RESEND_BASE = () => process.env.RESEND_API_BASE ?? "https://api.resend.com";

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY);

export function alertRecipients(): string[] {
  const raw = process.env.ALERT_EMAILS || process.env.TEAM_EMAILS || process.env.AGENCY_EMAILS || "";
  return [...new Set(raw.split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@")))];
}

/** Base URL of the portal for links in emails. */
export const appUrl = () => (process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")).replace(/\/$/, "");

export async function sendEmail(msg: { subject: string; html: string; text: string; to?: string[] }) {
  const key = process.env.RESEND_API_KEY;
  const to = msg.to ?? alertRecipients();
  if (!key) return { sent: false, reason: "RESEND_API_KEY is not set." };
  if (!to.length) return { sent: false, reason: "No one to send to. Set ALERT_EMAILS or TEAM_EMAILS." };
  const from = process.env.ALERT_FROM || "befound ads <onboarding@resend.dev>";
  const r = await fetch(`${RESEND_BASE()}/emails`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from, to, subject: msg.subject, html: msg.html, text: msg.text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) {
    const j = (await r.json().catch(() => ({}))) as { message?: string };
    return { sent: false, reason: j.message ?? `Email service error ${r.status}` };
  }
  return { sent: true as const };
}

// ---------- building blocks ----------

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function button(href: string, label: string, primary = false) {
  return `<a href="${esc(href)}" style="display:inline-block;margin:4px 6px 4px 0;padding:10px 18px;border-radius:999px;font-weight:600;font-size:14px;text-decoration:none;${
    primary ? "background:#1e1e1e;color:#ffffff" : "border:1px solid #1e1e1e;color:#1e1e1e"
  }">${esc(label)}</a>`;
}

export function layout(title: string, inner: string) {
  return `<!doctype html><html><body style="margin:0;background:#f6f6f6;font-family:Outfit,Helvetica,Arial,sans-serif;color:#1e1e1e">
<div style="max-width:560px;margin:0 auto;padding:24px">
<div style="font-size:20px;font-weight:700;margin-bottom:16px">befound <span style="background:#1e1e1e;color:#fff;border-radius:6px;padding:1px 6px;font-size:12px">ads</span></div>
<div style="background:#fff;border:1px solid #e6e6e6;border-radius:16px;padding:24px">
<h1 style="margin:0 0 12px;font-size:24px;text-transform:lowercase">${esc(title)}</h1>
${inner}
</div>
<p style="color:#6b6b6b;font-size:12px;margin-top:16px">${esc(companyName())} · internal tool</p>
</div></body></html>`;
}

/** WhatsApp link with a short, ready-to-send first reply. */
export function whatsappLink(phone: string, name: string) {
  const first = name.split(" ")[0];
  const greet = first && !/lead/i.test(first) ? `Hi ${first}` : "Hi";
  const text = `${greet}, thanks for getting in touch with ${companyName()}. When is a good time for a quick call about what you need?`;
  return `https://wa.me/${phone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(text)}`;
}

// ---------- new lead alert ----------

export async function notifyNewLead(lead: Lead) {
  if (!emailConfigured()) return { sent: false, reason: "RESEND_API_KEY is not set." };
  const url = `${appUrl()}/app/${lead.workspace_id}/leads/${lead.id}`;
  const rows: [string, string | null][] = [
    ["Phone", lead.phone],
    ["Email", lead.email],
    ["From", sourceLabel(lead.source)],
    ["Campaign", lead.campaign],
    ["Ad", lead.ad],
  ];
  const table = rows
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td style="color:#6b6b6b;padding:4px 12px 4px 0;font-size:14px">${k}</td><td style="font-size:14px">${esc(v!)}</td></tr>`)
    .join("");
  const actions = [
    lead.phone ? button(whatsappLink(lead.phone, lead.name), "WhatsApp them", true) : "",
    lead.phone ? button(`tel:${lead.phone}`, "Call") : "",
    lead.email ? button(`mailto:${lead.email}`, "Email") : "",
    button(url, "Open in portal", !lead.phone),
  ].join("");
  const msg = lead.message ? `<p style="white-space:pre-line;background:#f6f6f6;border-radius:12px;padding:12px;font-size:14px">${esc(lead.message.slice(0, 1200))}</p>` : "";
  const html = layout(`new lead: ${lead.name}`, `<p style="margin:0 0 12px;color:#6b6b6b">Reply within the hour: leads go cold fast.</p><table>${table}</table>${msg}<div style="margin-top:16px">${actions}</div>`);
  const text = [`New lead: ${lead.name}`, ...rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), lead.message ?? "", `Open: ${url}`].join("\n");
  return sendEmail({ subject: `New lead: ${lead.name} (${sourceLabel(lead.source)})`, html, text });
}

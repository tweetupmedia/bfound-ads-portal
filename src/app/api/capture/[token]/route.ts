import { one } from "@/lib/db";
import { createLead, isSource } from "@/lib/crm";

// Public lead capture endpoint for website forms, Zapier, Make, etc.
// POST JSON or a regular HTML form to /api/capture/<workspace ingest token>.

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

const pick = (d: Record<string, unknown>, ...keys: string[]) => {
  for (const k of keys) {
    const v = d[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number") return String(v);
  }
  return "";
};

export async function POST(req: Request, ctx: RouteContext<"/api/capture/[token]">) {
  const { token } = await ctx.params;
  const ws = await one<{ id: string }>(`SELECT id FROM bf_workspaces WHERE ingest_token = $1`, [token]);
  if (!ws) return Response.json({ error: "Unknown capture link" }, { status: 404, headers: CORS });

  const type = req.headers.get("content-type") ?? "";
  let d: Record<string, unknown> = {};
  try {
    if (type.includes("application/json")) d = (await req.json()) as Record<string, unknown>;
    else d = Object.fromEntries((await req.formData()).entries());
  } catch {
    return Response.json({ error: "Could not read the submission" }, { status: 400, headers: CORS });
  }
  if (pick(d, "_gotcha", "website_url_hp")) return Response.json({ ok: true }, { headers: CORS }); // spam honeypot

  const name =
    pick(d, "name", "full_name", "fullName") ||
    [pick(d, "first_name", "firstName"), pick(d, "last_name", "lastName")].filter(Boolean).join(" ");
  const email = pick(d, "email", "Email", "email_address");
  const phone = pick(d, "phone", "Phone", "phone_number", "mobile", "whatsapp");
  if (!name && !email && !phone) return Response.json({ error: "Send at least a name, email or phone" }, { status: 422, headers: CORS });
  const source = pick(d, "source");
  const extras = Object.entries(d)
    .filter(([k, v]) => typeof v === "string" && v && !/^(name|full_name|fullName|first_name|firstName|last_name|lastName|email|phone|message|source|campaign|utm_campaign|ad|utm_content|value|_redirect|_gotcha)$/.test(k))
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
  const message = [pick(d, "message", "Message", "comments"), extras].filter(Boolean).join("\n\n");

  const lead = await createLead(
    ws.id,
    {
      name: name || email || phone,
      email,
      phone,
      source: source && isSource(source) ? source : "website_form",
      campaign: pick(d, "campaign", "utm_campaign"),
      ad: pick(d, "ad", "utm_content"),
      value: Number(pick(d, "value")) || null,
      message,
    },
    null,
  );

  const redirect = pick(d, "_redirect");
  if (redirect && /^https?:\/\//.test(redirect) && !type.includes("application/json")) {
    return Response.redirect(redirect, 303);
  }
  return Response.json({ ok: true, id: lead.id }, { status: 201, headers: CORS });
}

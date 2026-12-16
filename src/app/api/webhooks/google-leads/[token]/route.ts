import { one } from "@/lib/db";
import { handleGoogleLead, type GoogleLeadPayload } from "@/lib/ads/leadsync";

// Google Ads lead form webhook. In the lead form's "Lead delivery" settings use
// /api/webhooks/google-leads/<workspace capture token> as the URL and the same token as the key.

export async function POST(req: Request, ctx: RouteContext<"/api/webhooks/google-leads/[token]">) {
  const { token } = await ctx.params;
  const ws = await one<{ id: string }>(`SELECT id FROM bf_workspaces WHERE ingest_token = $1`, [token]);
  if (!ws) return Response.json({ error: "Unknown link" }, { status: 404 });
  const p = (await req.json().catch(() => null)) as GoogleLeadPayload | null;
  if (!p?.lead_id) return Response.json({ error: "Missing lead_id" }, { status: 400 });
  if (p.google_key !== token) return Response.json({ error: "Key does not match" }, { status: 401 });
  return Response.json({ result: await handleGoogleLead(ws.id, p) });
}

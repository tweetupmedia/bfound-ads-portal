import { createHmac, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { handleMetaLead } from "@/lib/ads/leadsync";

// Meta webhook for the Page "leadgen" field. Set the callback URL to /api/webhooks/meta
// and the verify token to META_WEBHOOK_VERIFY_TOKEN in the Meta app dashboard.

export function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const expected = process.env.META_WEBHOOK_VERIFY_TOKEN;
  if (expected && u.get("hub.mode") === "subscribe" && u.get("hub.verify_token") === expected) return new Response(u.get("hub.challenge") ?? "");
  return new Response("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const raw = await req.text();
  const secret = process.env.META_APP_SECRET;
  const sig = req.headers.get("x-hub-signature-256") ?? "";
  const expect = secret ? `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}` : "";
  if (!secret || sig.length !== expect.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return new Response("Bad signature", { status: 401 });
  const body = JSON.parse(raw) as { entry?: { changes?: { field: string; value: { leadgen_id: string; page_id: string } }[] }[] };
  const leads = (body.entry ?? []).flatMap((e) => e.changes ?? []).filter((c) => c.field === "leadgen").map((c) => c.value);
  // Answer Meta quickly; fetch the lead details after responding.
  after(async () => {
    for (const v of leads) await handleMetaLead(v);
  });
  return Response.json({ received: leads.length });
}

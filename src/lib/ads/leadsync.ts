// Brings leads from Meta lead forms and Google Ads lead forms into the CRM.
import { randomUUID } from "node:crypto";
import { one, query } from "../db";
import { createLead } from "../crm";
import { decrypt } from "../secrets";
import { getCompanyWorkspace } from "../company";

type Fields = Record<string, string>;

function toLead(f: Fields) {
  const get = (...keys: string[]) => keys.map((k) => f[k]).find((v) => v && v.trim()) ?? "";
  const name = get("full_name", "FULL_NAME", "name") || [get("first_name", "FIRST_NAME"), get("last_name", "LAST_NAME")].filter(Boolean).join(" ");
  const used = new Set(["full_name", "FULL_NAME", "name", "first_name", "FIRST_NAME", "last_name", "LAST_NAME", "email", "EMAIL", "phone_number", "PHONE_NUMBER"]);
  const rest = Object.entries(f).filter(([k]) => !used.has(k)).map(([k, v]) => `${k.replace(/_/g, " ").toLowerCase()}: ${v}`);
  return { name: name || "Lead form lead", email: get("email", "EMAIL"), phone: get("phone_number", "PHONE_NUMBER"), message: rest.join("\n") };
}

/** Records the event; returns false if this lead was already handled (failed ones may retry). */
async function claim(wsId: string | null, platform: string, externalId: string) {
  const rows = await query<{ id: string }>(
    `INSERT INTO bf_lead_sync_events (id, workspace_id, platform, external_id, status) VALUES ($1,$2,$3,$4,'received')
     ON CONFLICT (platform, external_id) DO UPDATE SET status='received', workspace_id=EXCLUDED.workspace_id
       WHERE bf_lead_sync_events.status IN ('failed','no_workspace') RETURNING id`,
    [randomUUID(), wsId, platform, externalId],
  );
  return rows.length > 0;
}
const mark = (platform: string, externalId: string, status: string, detail?: string) =>
  query(`UPDATE bf_lead_sync_events SET status=$1, detail=$2 WHERE platform=$3 AND external_id=$4`, [status, detail ?? null, platform, externalId]);

// ---------- Meta ----------
const GRAPH = () => `${process.env.META_GRAPH_BASE ?? "https://graph.facebook.com"}/v26.0`;

export async function handleMetaLead(v: { leadgen_id: string; page_id: string; form_id?: string; ad_id?: string }) {
  let conn = await one<{ workspace_id: string; token_enc: string; token_plain?: string }>(
    `SELECT workspace_id, token_enc FROM bf_ad_connections WHERE platform='meta' AND page_id=$1 AND status='active' LIMIT 1`,
    [v.page_id],
  );
  if (process.env.META_SYSTEM_USER_TOKEN && process.env.META_PAGE_ID === v.page_id)
    conn = { workspace_id: (await getCompanyWorkspace()).id, token_enc: "", token_plain: process.env.META_SYSTEM_USER_TOKEN };
  if (!(await claim(conn?.workspace_id ?? null, "meta", v.leadgen_id))) return "duplicate";
  if (!conn) return mark("meta", v.leadgen_id, "no_workspace", `No client uses page ${v.page_id}`).then(() => "no_workspace");
  try {
    const u = new URL(`${GRAPH()}/${v.leadgen_id}`);
    u.searchParams.set("fields", "field_data,campaign_name,ad_name,created_time");
    u.searchParams.set("access_token", conn.token_plain ?? decrypt(conn.token_enc));
    const r = await fetch(u);
    const j = (await r.json()) as { field_data?: { name: string; values: string[] }[]; campaign_name?: string; ad_name?: string; error?: { message: string } };
    if (!r.ok || j.error) throw new Error(j.error?.message ?? `Meta ${r.status}`);
    const f: Fields = Object.fromEntries((j.field_data ?? []).map((d) => [d.name, d.values.join(", ")]));
    await createLead(conn.workspace_id, { ...toLead(f), source: "meta_lead_form", campaign: j.campaign_name ?? null, ad: j.ad_name ?? null }, null);
    await mark("meta", v.leadgen_id, "created");
    return "created";
  } catch (e) {
    await mark("meta", v.leadgen_id, "failed", (e as Error).message);
    return "failed";
  }
}

// ---------- Google Ads lead form webhook ----------
export interface GoogleLeadPayload {
  lead_id: string;
  google_key?: string;
  is_test?: boolean;
  campaign_id?: number | string;
  user_column_data?: { column_id?: string; column_name?: string; string_value?: string }[];
}

export async function handleGoogleLead(wsId: string, p: GoogleLeadPayload) {
  if (!(await claim(wsId, "google", p.lead_id))) return "duplicate";
  const f: Fields = {};
  for (const c of p.user_column_data ?? []) if (c.string_value) f[c.column_id ?? c.column_name ?? "field"] = c.string_value;
  await createLead(
    wsId,
    { ...toLead(f), source: "google_lead_form", campaign: p.campaign_id ? `Google campaign ${p.campaign_id}` : null, message: [p.is_test ? "(test lead from Google)" : "", toLead(f).message].filter(Boolean).join("\n") },
    null,
  );
  await mark("google", p.lead_id, "created");
  return "created";
}

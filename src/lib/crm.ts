import { randomBytes, randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { one, query } from "./db";
import { requireUser, type User } from "./auth";

export const STAGES = [
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "qualified", label: "Qualified" },
  { id: "proposal", label: "Proposal sent" },
  { id: "won", label: "Won" },
  { id: "lost", label: "Lost" },
] as const;
export type StageId = (typeof STAGES)[number]["id"];
export const stageLabel = (id: string) => STAGES.find((s) => s.id === id)?.label ?? id;
export const isStage = (v: string): v is StageId => STAGES.some((s) => s.id === v);

export const SOURCES = [
  { id: "meta_lead_form", label: "Meta lead form" },
  { id: "google_lead_form", label: "Google lead form" },
  { id: "website_form", label: "Website form" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "phone", label: "Phone call" },
  { id: "referral", label: "Referral" },
  { id: "manual", label: "Added manually" },
] as const;
export const sourceLabel = (id: string) => SOURCES.find((s) => s.id === id)?.label ?? id;
export const isSource = (v: string) => SOURCES.some((s) => s.id === v);

export interface Workspace {
  id: string;
  name: string;
  website: string | null;
  intake_id: string | null;
  ingest_token: string;
  created_at: string;
}

export interface Lead {
  id: string;
  workspace_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  source: string;
  campaign: string | null;
  ad: string | null;
  stage: StageId;
  value: string | null;
  message: string | null;
  /** When someone first moved the lead on from "new": the reply timer stops here. */
  first_reply_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Activity {
  id: string;
  kind: "created" | "note" | "stage" | "edit";
  body: string;
  created_at: string;
  user_name: string | null;
}

// ---------- workspaces ----------

export async function createWorkspace(
  name: string,
  website: string | null,
  ownerId: string | null,
  intakeId: string | null = null,
): Promise<Workspace> {
  const id = randomUUID();
  const [ws] = await query<Workspace>(
    `INSERT INTO bf_workspaces (id, name, website, intake_id, ingest_token) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [id, name.trim(), website, intakeId, randomBytes(18).toString("base64url")],
  );
  if (ownerId) await query(`INSERT INTO bf_memberships (user_id, workspace_id, role) VALUES ($1, $2, 'owner')`, [ownerId, id]);
  return ws;
}

export async function listWorkspaces(user: User) {
  const sql = `SELECT w.*,
      (SELECT count(*) FROM bf_leads l WHERE l.workspace_id = w.id)::int AS lead_count,
      (SELECT count(*) FROM bf_leads l WHERE l.workspace_id = w.id AND l.stage = 'new')::int AS new_count
    FROM bf_workspaces w`;
  return user.is_agency
    ? query<Workspace & { lead_count: number; new_count: number }>(`${sql} ORDER BY w.created_at DESC`)
    : query<Workspace & { lead_count: number; new_count: number }>(
        `${sql} JOIN bf_memberships m ON m.workspace_id = w.id WHERE m.user_id = $1 ORDER BY w.created_at DESC`,
        [user.id],
      );
}

/** Loads a workspace the current user may access, or 404s. */
export async function requireWorkspace(wsId: string): Promise<{ user: User; ws: Workspace }> {
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(wsId)) notFound();
  // Internal tool: every signed-in team member can use the company workspace.
  const ws = await one<Workspace>(`SELECT * FROM bf_workspaces WHERE id = $1`, [wsId]);
  if (!ws) notFound();
  return { user, ws };
}

export async function listMembers(wsId: string) {
  return query<{ id: string; name: string; email: string; role: string }>(
    `SELECT u.id, u.name, u.email, m.role FROM bf_memberships m JOIN bf_users u ON u.id = m.user_id
     WHERE m.workspace_id = $1 ORDER BY u.name`,
    [wsId],
  );
}

// ---------- leads ----------

export interface NewLead {
  name: string;
  email?: string | null;
  phone?: string | null;
  source?: string;
  campaign?: string | null;
  ad?: string | null;
  value?: number | null;
  message?: string | null;
}

const trimOrNull = (v: string | null | undefined, max = 500) => {
  const t = (v ?? "").trim().slice(0, max);
  return t ? t : null;
};

export async function createLead(wsId: string, input: NewLead, userId: string | null): Promise<Lead> {
  const id = randomUUID();
  const source = input.source && isSource(input.source) ? input.source : "manual";
  const [lead] = await query<Lead>(
    `INSERT INTO bf_leads (id, workspace_id, name, email, phone, source, campaign, ad, value, message)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [
      id,
      wsId,
      trimOrNull(input.name, 200) ?? "Unnamed lead",
      trimOrNull(input.email, 200),
      trimOrNull(input.phone, 60),
      source,
      trimOrNull(input.campaign, 200),
      trimOrNull(input.ad, 200),
      input.value != null && Number.isFinite(input.value) ? input.value : null,
      trimOrNull(input.message, 4000),
    ],
  );
  await addActivity(id, userId, "created", `Lead came in from ${sourceLabel(source)}`);
  // Leads that arrive by themselves (forms, webhooks) alert the team straight away.
  if (!userId) {
    try {
      const { notifyNewLead } = await import("./notify");
      const r = await notifyNewLead(lead);
      if (!r.sent && process.env.RESEND_API_KEY) console.error("New lead alert not sent:", r.reason);
    } catch (e) {
      console.error("New lead alert failed", e);
    }
  }
  return lead;
}

export async function listLeads(wsId: string, filters: { stage?: string; source?: string; q?: string } = {}) {
  const where = ["workspace_id = $1"];
  const params: unknown[] = [wsId];
  if (filters.stage && isStage(filters.stage)) {
    params.push(filters.stage);
    where.push(`stage = $${params.length}`);
  }
  if (filters.source && isSource(filters.source)) {
    params.push(filters.source);
    where.push(`source = $${params.length}`);
  }
  if (filters.q) {
    params.push(`%${filters.q.slice(0, 100)}%`);
    where.push(`(name ILIKE $${params.length} OR email ILIKE $${params.length} OR phone ILIKE $${params.length} OR campaign ILIKE $${params.length})`);
  }
  return query<Lead>(`SELECT * FROM bf_leads WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT 1000`, params);
}

export async function getLead(wsId: string, leadId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(leadId)) return null;
  return one<Lead>(`SELECT * FROM bf_leads WHERE id = $1 AND workspace_id = $2`, [leadId, wsId]);
}

export async function setStage(wsId: string, leadId: string, stage: StageId, userId: string) {
  const lead = await getLead(wsId, leadId);
  if (!lead || lead.stage === stage) return;
  await query(
    `UPDATE bf_leads SET stage = $1, updated_at = now(),
       first_reply_at = CASE WHEN first_reply_at IS NULL AND $1 <> 'new' THEN now() ELSE first_reply_at END
     WHERE id = $2`,
    [stage, leadId],
  );
  await addActivity(leadId, userId, "stage", `Moved from ${stageLabel(lead.stage)} to ${stageLabel(stage)}`);
}

export async function updateLeadDetails(wsId: string, leadId: string, input: NewLead, userId: string) {
  const lead = await getLead(wsId, leadId);
  if (!lead) return;
  await query(
    `UPDATE bf_leads SET name=$1, email=$2, phone=$3, source=$4, campaign=$5, ad=$6, value=$7, updated_at=now() WHERE id=$8`,
    [
      trimOrNull(input.name, 200) ?? lead.name,
      trimOrNull(input.email, 200),
      trimOrNull(input.phone, 60),
      input.source && isSource(input.source) ? input.source : lead.source,
      trimOrNull(input.campaign, 200),
      trimOrNull(input.ad, 200),
      input.value != null && Number.isFinite(input.value) ? input.value : null,
      leadId,
    ],
  );
  await addActivity(leadId, userId, "edit", "Updated lead details");
}

export async function addActivity(leadId: string, userId: string | null, kind: Activity["kind"], body: string) {
  await query(`INSERT INTO bf_lead_activities (id, lead_id, user_id, kind, body) VALUES ($1,$2,$3,$4,$5)`, [
    randomUUID(),
    leadId,
    userId,
    kind,
    body.slice(0, 4000),
  ]);
}

export async function listActivities(leadId: string) {
  return query<Activity>(
    `SELECT a.id, a.kind, a.body, a.created_at, u.name AS user_name FROM bf_lead_activities a
     LEFT JOIN bf_users u ON u.id = a.user_id WHERE a.lead_id = $1 ORDER BY a.created_at DESC`,
    [leadId],
  );
}

export async function leadStats(wsId: string) {
  const rows = await query<{ stage: string; source: string; n: number; value: string | null; recent: number }>(
    `SELECT stage, source, count(*)::int AS n, sum(value)::text AS value,
       count(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS recent
     FROM bf_leads WHERE workspace_id = $1 GROUP BY stage, source`,
    [wsId],
  );
  const total = rows.reduce((a, r) => a + r.n, 0);
  const last30 = rows.reduce((a, r) => a + r.recent, 0);
  const won = rows.filter((r) => r.stage === "won");
  const wonCount = won.reduce((a, r) => a + r.n, 0);
  const wonValue = won.reduce((a, r) => a + Number(r.value ?? 0), 0);
  const closed = rows.filter((r) => r.stage === "won" || r.stage === "lost").reduce((a, r) => a + r.n, 0);
  const bySource = new Map<string, number>();
  for (const r of rows) bySource.set(r.source, (bySource.get(r.source) ?? 0) + r.n);
  return {
    total,
    last30,
    wonCount,
    wonValue,
    winRate: closed ? Math.round((wonCount / closed) * 100) : null,
    bySource: [...bySource.entries()].sort((a, b) => b[1] - a[1]),
  };
}

/** How fast the team replies: leads still waiting (oldest first) and the median first-reply time this week. */
export async function replyStats(wsId: string) {
  const [r] = await query<{ waiting: number; oldest: string | null; median_mins: number | null; replied: number }>(
    `SELECT
       count(*) FILTER (WHERE stage='new')::int AS waiting,
       min(created_at) FILTER (WHERE stage='new') AS oldest,
       (percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM first_reply_at - created_at) / 60)
          FILTER (WHERE first_reply_at IS NOT NULL AND created_at > now() - interval '7 days'))::float AS median_mins,
       count(*) FILTER (WHERE first_reply_at IS NOT NULL AND created_at > now() - interval '7 days')::int AS replied
     FROM bf_leads WHERE workspace_id=$1`,
    [wsId],
  );
  return { waiting: r?.waiting ?? 0, oldest: r?.oldest ?? null, medianMins: r?.median_mins ?? null, replied: r?.replied ?? 0 };
}

export { minutesSince, waitLabel, minsLabel } from "./wait";

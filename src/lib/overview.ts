// Read-only roll-ups for the home page, the menu counts and the summary page.
import { query } from "./db";
import type { AdvisorReport } from "./advisor";
import type { Implementation } from "./implement";
import type { Platform, LaunchSummary } from "./ads/connections";
import { actionPoints, movedScore } from "./score";

export interface SetupStep {
  label: string;
  done: boolean;
  href: string;
  hint: string;
}

/** Counts shown next to menu items: leads still in "new", and actions in the latest Advisor plan not yet done. */
export async function navCounts(wsId: string) {
  const [row] = await query<{ new_leads: number; open_actions: number }>(
    `SELECT
       (SELECT count(*)::int FROM bf_leads WHERE workspace_id=$1 AND stage='new') AS new_leads,
       (SELECT jsonb_array_length(r.report->'actions')
          - (SELECT count(*) FROM bf_implementations i WHERE i.workspace_id=$1 AND i.source='advisor' AND i.source_id=r.id AND i.status='done')
        FROM bf_advisor_reports r WHERE r.workspace_id=$1 ORDER BY r.created_at DESC LIMIT 1)::int AS open_actions`,
    [wsId],
  );
  return { newLeads: row?.new_leads ?? 0, openActions: row?.open_actions ?? 0 };
}

export async function latestReport(wsId: string) {
  const [r] = await query<{ id: string; report: AdvisorReport; created_at: string }>(
    `SELECT id, report, created_at FROM bf_advisor_reports WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT 1`,
    [wsId],
  );
  return r ?? null;
}

/** How far the latest Advisor plan has got: which actions are done, ready, or not started. */
export async function planProgress(wsId: string) {
  const r = await latestReport(wsId);
  if (!r) return null;
  const impls = await query<{ item_index: number; status: string }>(
    `SELECT item_index, status FROM bf_implementations WHERE workspace_id=$1 AND source='advisor' AND source_id=$2`,
    [wsId, r.id],
  );
  const st = new Map(impls.map((i) => [i.item_index, i.status]));
  // "prepared" packs were made in the background but nobody has approved them yet: still to do.
  const actions = r.report.actions.map((a, i) => {
    const s = st.get(i);
    return { ...a, index: i, status: (s === "ready" || s === "done" ? s : "todo") as "todo" | "ready" | "done" };
  });
  const score = movedScore(r.report.score, actions.filter((a) => a.status === "done").map((a) => actionPoints(a.impact)));
  return { report: r, actions, done: actions.filter((a) => a.status === "done").length, total: actions.length, score };
}

export async function setupSteps(ws: { id: string; intake_id: string | null }): Promise<SetupStep[]> {
  const [row] = await query<{ kit: boolean; google: boolean; meta: boolean; plan: boolean; drafts: boolean; launched: boolean; content: boolean }>(
    `SELECT
       EXISTS(SELECT 1 FROM bf_brand_kits WHERE workspace_id=$1) AS kit,
       EXISTS(SELECT 1 FROM bf_ad_connections WHERE workspace_id=$1 AND platform='google' AND status='active') AS google,
       EXISTS(SELECT 1 FROM bf_ad_connections WHERE workspace_id=$1 AND platform='meta' AND status='active') AS meta,
       EXISTS(SELECT 1 FROM bf_advisor_reports WHERE workspace_id=$1) AS plan,
       EXISTS(SELECT 1 FROM bf_campaign_drafts WHERE workspace_id=$1) AS drafts,
       EXISTS(SELECT 1 FROM bf_launches WHERE workspace_id=$1 AND status<>'failed') AS launched,
       EXISTS(SELECT 1 FROM bf_content_items WHERE workspace_id=$1 AND kind='creatives') AS content`,
    [ws.id],
  );
  // Accounts set through env vars count as connected even with no row in the table.
  const envGoogle = !!(process.env.GOOGLE_ADS_REFRESH_TOKEN && process.env.GOOGLE_ADS_CUSTOMER_ID);
  const envMeta = !!(process.env.META_SYSTEM_USER_TOKEN && process.env.META_AD_ACCOUNT_ID);
  const base = `/app/${ws.id}`;
  return [
    { label: "Write the strategy brief", done: !!ws.intake_id, href: ws.intake_id ? `/b/${ws.intake_id}` : "/start", hint: "Who you sell to, where, and your targets." },
    { label: "Fill in the brand kit", done: !!row?.kit, href: `${base}/content/brand`, hint: "Everything Claude writes follows it." },
    { label: "Connect Google Ads", done: !!row?.google || envGoogle, href: `${base}/ads?tab=accounts`, hint: "So results and pushes work." },
    { label: "Connect Meta", done: !!row?.meta || envMeta, href: `${base}/ads?tab=accounts`, hint: "Facebook and Instagram ads and lead forms." },
    { label: "Get an Advisor plan", done: !!row?.plan, href: `${base}/advisor`, hint: "A 30-day plan from all your data." },
    { label: "Make ad creatives", done: !!row?.content, href: `${base}/content`, hint: "Copy and visual briefs for the ads." },
    { label: "Build campaigns", done: !!row?.drafts, href: `${base}/advisor`, hint: "From the plan, as drafts to review." },
    { label: "Push campaigns (paused)", done: !!row?.launched, href: `${base}/ads?tab=launch`, hint: "Nothing spends until you switch them on." },
  ];
}

export interface ApprovedItem {
  id: string;
  source: "advisor" | "audit";
  source_id: string;
  suggestion: string;
  data: Implementation;
  status: "ready" | "done";
  created_at: string;
  source_title: string | null;
}

/** Everything that has been approved (implemented), newest first, with where it came from. */
export function listApproved(wsId: string) {
  return query<ApprovedItem>(
    `SELECT i.id, i.source, i.source_id, i.suggestion, i.data, i.status, i.created_at,
       COALESCE(c.title, r.report->>'headline') AS source_title
     FROM bf_implementations i
     LEFT JOIN bf_content_items c ON i.source='audit' AND c.id=i.source_id
     LEFT JOIN bf_advisor_reports r ON i.source='advisor' AND r.id=i.source_id
     WHERE i.workspace_id=$1 AND i.status<>'prepared' ORDER BY i.created_at DESC`,
    [wsId],
  );
}

export function listLaunchesAll(wsId: string) {
  return query<{ id: string; platform: Platform; status: string; summary: LaunchSummary; created_at: string }>(
    `SELECT id, platform, status, summary, created_at FROM bf_launches WHERE workspace_id=$1 ORDER BY created_at DESC`,
    [wsId],
  );
}

export function listApprovedContent(wsId: string) {
  return query<{ id: string; kind: string; title: string; created_at: string }>(
    `SELECT id, kind, title, created_at FROM bf_content_items WHERE workspace_id=$1 AND status='approved' ORDER BY created_at DESC`,
    [wsId],
  );
}

export async function leadsByWeek(wsId: string) {
  const [r] = await query<{ this_week: number; last_week: number; new_leads: number }>(
    `SELECT
       count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS this_week,
       count(*) FILTER (WHERE created_at <= now() - interval '7 days' AND created_at > now() - interval '14 days')::int AS last_week,
       count(*) FILTER (WHERE stage='new')::int AS new_leads
     FROM bf_leads WHERE workspace_id=$1`,
    [wsId],
  );
  return { thisWeek: r?.this_week ?? 0, lastWeek: r?.last_week ?? 0, newLeads: r?.new_leads ?? 0 };
}

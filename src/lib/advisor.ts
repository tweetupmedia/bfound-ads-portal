// The advisor: reads everything the platform knows about a client (brief, blueprint,
// CRM pipeline, ad results, content) and writes a prioritised improvement plan.
import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { query } from "./db";
import { getBlueprint } from "./store";
import { leadStats, type Workspace } from "./crm";
import { getBrandKit } from "./content";
import { connectionToken, listConnections } from "./ads/connections";
import { googlePerformance, metaPerformance, type PerfRow } from "./ads/launch";
import { intelForPrompt } from "./competitors";

const MODEL = "claude-opus-5-5";

export const AdvisorSchema = z.object({
  headline: z.string().describe("One sentence: the state of this client's marketing right now"),
  score: z.number().int().describe("0-100 overall health of the client's performance marketing"),
  vsTargets: z.array(z.object({ metric: z.string(), target: z.string(), actual: z.string(), status: z.enum(["On track", "Behind", "No data"]) })),
  wins: z.array(z.string()),
  problems: z.array(z.object({ issue: z.string(), evidence: z.string().describe("The numbers or facts behind it"), impact: z.enum(["High", "Medium", "Low"]) })),
  actions: z.array(
    z.object({
      title: z.string(),
      detail: z.string().describe("Exactly what to do, specific enough for the team to act on"),
      area: z.enum(["Google Ads", "Meta Ads", "Content", "Tracking", "Sales follow-up", "Website", "Budget"]),
      impact: z.enum(["High", "Medium", "Low"]),
      effort: z.enum(["Quick", "Half day", "Project"]),
      when: z.enum(["This week", "This month", "Next quarter"]),
    }),
  ),
  budget: z.object({ recommendation: z.string(), googlePercent: z.number().int(), metaPercent: z.number().int() }),
  contentIdeas: z.array(z.string()).describe("Posts or ad angles to make next"),
  questions: z.array(z.string()).describe("What the team should find out or measure to advise better"),
});
export type AdvisorReport = z.infer<typeof AdvisorSchema>;

export interface Snapshot {
  leads: Awaited<ReturnType<typeof leadStats>>;
  byCampaign: { campaign: string; n: number; won: number }[];
  ads: { platform: string; currency: string; rows: PerfRow[]; error?: string }[];
  content: { kind: string; status: string; n: number }[];
}

export async function takeSnapshot(ws: Workspace): Promise<Snapshot> {
  const [leads, byCampaign, content, conns] = await Promise.all([
    leadStats(ws.id),
    query<{ campaign: string; n: number; won: number }>(
      `SELECT coalesce(campaign,'(none)') AS campaign, count(*)::int AS n, count(*) FILTER (WHERE stage='won')::int AS won
       FROM bf_leads WHERE workspace_id=$1 AND created_at > now() - interval '90 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 30`,
      [ws.id],
    ),
    query<{ kind: string; status: string; n: number }>(
      `SELECT kind, status, count(*)::int AS n FROM bf_content_items WHERE workspace_id=$1 GROUP BY 1,2`,
      [ws.id],
    ),
    listConnections(ws.id),
  ]);
  const ads: Snapshot["ads"] = [];
  for (const c of conns.filter((c) => c.status === "active" && c.account_id)) {
    try {
      const t = connectionToken(c);
      ads.push({ platform: c.platform, currency: c.currency ?? "", rows: c.platform === "google" ? await googlePerformance(t, c.account_id!) : await metaPerformance(t, c.account_id!) });
    } catch (e) {
      ads.push({ platform: c.platform, currency: c.currency ?? "", rows: [], error: (e as Error).message });
    }
  }
  return { leads, byCampaign, ads, content };
}

async function prompt(ws: Workspace, s: Snapshot) {
  const { kit } = await getBrandKit(ws);
  const bp = ws.intake_id ? (await getBlueprint(ws.intake_id))?.blueprint : undefined;
  const lines = [`<client name="${ws.name}" website="${ws.website ?? ""}">`];
  if (kit.about) lines.push(`About: ${kit.about}`);
  if (kit.audience) lines.push(`Audience: ${kit.audience}`);
  if (bp) {
    lines.push(`<plan>\nPositioning: ${bp.summary.positioning}\nMonthly budget: ${bp.strategy.monthlyBudget} (${bp.strategy.googleSharePercent}% Google / ${bp.strategy.metaSharePercent}% Meta)`);
    lines.push(`Targets: ${bp.kpis.map((k) => `${k.metric} = ${k.target}`).join("; ")}`);
    lines.push(`Tracking readiness: ${bp.tracking.readiness}\n</plan>`);
  } else lines.push("<plan>No campaign blueprint yet.</plan>");
  lines.push(`<crm>\nLeads all time: ${s.leads.total}; last 30 days: ${s.leads.last30}; won: ${s.leads.wonCount} worth ${s.leads.wonValue}; win rate: ${s.leads.winRate ?? "n/a"}%`);
  lines.push(`By source: ${s.leads.bySource.map(([k, n]) => `${k} ${n}`).join(", ") || "none"}`);
  lines.push(`By campaign (90 days): ${s.byCampaign.map((c) => `${c.campaign}: ${c.n} leads, ${c.won} won`).join("; ") || "none"}\n</crm>`);
  lines.push("<ad_results period=\"last 30 days\">");
  if (!s.ads.length) lines.push("No ad accounts connected.");
  for (const a of s.ads) {
    lines.push(`${a.platform}${a.error ? ` (could not load: ${a.error})` : ""}`);
    for (const r of a.rows) lines.push(`- ${r.name}: spend ${a.currency} ${r.spend.toFixed(2)}, clicks ${r.clicks}, impressions ${r.impressions}, platform leads ${Math.round(r.platformLeads)}`);
  }
  lines.push("</ad_results>");
  lines.push(`<content>${s.content.map((c) => `${c.kind} ${c.status}: ${c.n}`).join(", ") || "Nothing made in the content studio yet."}</content>`);
  lines.push("</client>");
  const intel = await intelForPrompt(ws.id);
  if (intel) lines.push(intel);
  return `${lines.join("\n")}

Review this business's performance marketing and write an improvement plan for the next 30 days. Compare results with the targets. Base every problem on the numbers above, and say "No data" rather than guessing when something isn't measured. Order actions by impact. If ad accounts or tracking aren't set up yet, the most useful advice is about getting ready to launch well.${intel ? " Use the competitor intel: answer what works for competitors, take the gaps they leave, and name the competitor when an action responds to one." : ""}`;
}

const SYSTEM = `You are the senior performance marketing strategist on this company's in-house team, running its own Google Ads and Meta Ads for lead generation and sales. You advise plainly and specifically: name the campaign, the number and the change. You never invent data.`;

/** userId is null when the weekly job writes the plan. */
export async function generateAdvice(ws: Workspace, userId: string | null) {
  const snapshot = await takeSnapshot(ws);
  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: betaZodOutputFormat(AdvisorSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: await prompt(ws, snapshot) }],
  });
  const res = await stream.finalMessage();
  if (res.stop_reason === "refusal") throw new Error("The model declined this request.");
  if (!res.parsed_output) throw new Error("The advice did not come back in the expected format. Try again.");
  const id = randomUUID();
  await query(`INSERT INTO bf_advisor_reports (id, workspace_id, report, snapshot, created_by) VALUES ($1,$2,$3,$4,$5)`, [
    id, ws.id, JSON.stringify(res.parsed_output), JSON.stringify(snapshot), userId,
  ]);
  return id;
}

export async function listReports(wsId: string) {
  return query<{ id: string; report: AdvisorReport; created_at: string }>(
    `SELECT id, report, created_at FROM bf_advisor_reports WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT 10`,
    [wsId],
  );
}

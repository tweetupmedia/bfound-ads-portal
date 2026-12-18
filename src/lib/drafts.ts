// Campaign drafts: turn an advisor plan into concrete Google Search and Meta campaigns
// that the campaign manager can review and push (paused), like the strategy blueprint.
import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { one, query } from "./db";
import { GoogleCampaign, MetaCampaign } from "./blueprint-schema";
import { getBlueprint } from "./store";
import { getBrandKit } from "./content";
import type { Workspace } from "./crm";
import type { AdvisorReport } from "./advisor";
import { intelForPrompt } from "./competitors";

const MODEL = "claude-opus-5-5";

export const DraftSchema = z.object({
  title: z.string().describe("Short name for this set of campaigns, e.g. 'EOR lead push, January'"),
  why: z.string().describe("One or two sentences: which actions from the plan these campaigns carry out"),
  google: z.object({ campaigns: z.array(GoogleCampaign) }),
  meta: z.object({ campaigns: z.array(MetaCampaign) }),
  beforeLaunch: z.array(z.string()).describe("What the team must check or prepare before switching these on"),
});
export type CampaignDraft = z.infer<typeof DraftSchema>;

export type DraftScope = "both" | "google" | "meta";

const SYSTEM = `You are the senior performance marketer on this company's in-house team. You turn an agreed 30-day improvement plan into campaigns that can be created through the Google Ads and Meta APIs, paused, for the team to review.

Rules:
- Build only what the plan calls for. Use the company's real services, locations and wording from the material given. Never invent prices, guarantees or claims.
- Google: Search campaigns only (type "Search" or "Call-focused Search"). At most 2 campaigns, 2-4 ad groups each, 8-15 keywords per ad group with sensible match types, 10-15 headlines of at most 30 characters, exactly 4 descriptions of at most 90 characters, 15-40 negative keywords. Count characters carefully. Final URLs must be full https addresses on the company's website.
- Meta: objective "Leads" (instant form) or "Traffic" only. At most 2 campaigns, 1-3 ad sets each, ages within 18-65, 3-4 ads with distinct angles, headlines at most 40 characters, a concrete creative brief for each ad.
- Budgets: daily budgets as "<CURRENCY> <amount>", following the plan's budget advice and the blueprint's monthly budget when given. If no budget is known, use a small test budget and say so in beforeLaunch.
- Write in plain, confident English. No hype, no emojis.`;

export async function generateDraft(ws: Workspace, report: AdvisorReport, scope: DraftScope, note: string): Promise<CampaignDraft> {
  const { kit } = await getBrandKit(ws);
  const bp = ws.intake_id ? (await getBlueprint(ws.intake_id))?.blueprint : undefined;
  const parts = [`<company name="${ws.name}" website="${ws.website ?? ""}">`];
  if (kit.about) parts.push(`About: ${kit.about}`);
  if (kit.audience) parts.push(`Audience: ${kit.audience}`);
  if (bp) {
    parts.push(`Positioning: ${bp.summary.positioning}`);
    parts.push(`Monthly budget: ${bp.strategy.monthlyBudget} (${bp.strategy.googleSharePercent}% Google / ${bp.strategy.metaSharePercent}% Meta)`);
    parts.push(`Targets: ${bp.kpis.map((k) => `${k.metric} = ${k.target}`).join("; ")}`);
    parts.push(`<existing_blueprint_campaigns>\n${JSON.stringify({ google: bp.google.campaigns.map((c) => ({ name: c.name, type: c.type, locations: c.locations, adGroups: c.adGroups.map((g) => ({ name: g.name, finalUrl: g.finalUrl })) })), meta: bp.meta.campaigns.map((c) => ({ name: c.name, objective: c.objective })) })}\n</existing_blueprint_campaigns>`);
  }
  parts.push("</company>");
  parts.push(`<improvement_plan>\n${JSON.stringify({ headline: report.headline, problems: report.problems, actions: report.actions, budget: report.budget, contentIdeas: report.contentIdeas })}\n</improvement_plan>`);
  const intel = await intelForPrompt(ws.id);
  if (intel) parts.push(`${intel}\nUse this to stand out: match or beat competitor offers that work, avoid angles they dropped, and take the gaps. Never name competitors in ad text.`);
  const which = scope === "google" ? "Google campaigns only (leave meta.campaigns empty)" : scope === "meta" ? "Meta campaigns only (leave google.campaigns empty)" : "Google and Meta campaigns, as the plan calls for";
  const ask = `Turn the improvement plan into ${which}.${note ? `\n\nThe team adds: ${note}` : ""}`;

  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: betaZodOutputFormat(DraftSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: `${parts.join("\n")}\n\n${ask}` }],
  });
  const res = await stream.finalMessage();
  if (res.stop_reason === "refusal") throw new Error("The model declined this request.");
  if (res.stop_reason === "max_tokens") throw new Error("The campaigns were cut off before they finished. Try again, or ask for one platform at a time.");
  if (!res.parsed_output) throw new Error("The campaigns did not come back in the expected format. Try again.");
  const d = res.parsed_output;
  if (scope === "google") d.meta.campaigns = [];
  if (scope === "meta") d.google.campaigns = [];
  return d;
}

export async function saveDraft(wsId: string, reportId: string | null, draft: CampaignDraft, userId: string) {
  const id = randomUUID();
  await query(`INSERT INTO bf_campaign_drafts (id, workspace_id, report_id, title, data, created_by) VALUES ($1,$2,$3,$4,$5,$6)`, [
    id, wsId, reportId, draft.title.slice(0, 200), JSON.stringify(draft), userId,
  ]);
  return id;
}

export interface DraftRow {
  id: string;
  title: string;
  data: CampaignDraft;
  created_at: string;
}

export function listDrafts(wsId: string) {
  return query<DraftRow>(`SELECT id, title, data, created_at FROM bf_campaign_drafts WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT 20`, [wsId]);
}

export function getDraft(wsId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Promise.resolve(null);
  return one<DraftRow>(`SELECT id, title, data, created_at FROM bf_campaign_drafts WHERE workspace_id=$1 AND id=$2`, [wsId, id]);
}

export async function getReport(wsId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return one<{ id: string; report: AdvisorReport }>(`SELECT id, report FROM bf_advisor_reports WHERE workspace_id=$1 AND id=$2`, [wsId, id]);
}

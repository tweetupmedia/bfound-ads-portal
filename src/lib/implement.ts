// "Implement" for a single suggestion from the advisor plan or a profile audit.
// The portal can't change things it has no API for (Instagram bios, website pages,
// tracking tags), so it prepares everything ready to use: exact steps plus
// ready-to-paste copy. Ad changes go through campaign drafts, pushed paused.
import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { one, query } from "./db";
import { getBrandKit } from "./content";
import type { Workspace } from "./crm";
import type { ProfileAudit } from "./content-schema";
import { AUDIT_FIX_POINTS, actionPoints, movedScore } from "./score";

const MODEL = "claude-opus-5-5";

export const ImplementationSchema = z.object({
  summary: z.string().describe("One or two sentences: what this pack does for the suggestion"),
  deliverables: z
    .array(z.object({ label: z.string(), content: z.string().describe("Finished, ready-to-paste text. No placeholders unless a fact is genuinely unknown, then mark it [like this]") }))
    .describe("The finished work: copy, captions, keyword lists, messages, scripts, checklists"),
  steps: z.array(z.string()).describe("Exact click-by-click steps for a person to put the deliverables live, in order"),
  manualBecause: z.string().describe("Why this has to be done by hand (e.g. Instagram doesn't allow profile edits through its API). Empty if nothing is manual."),
  googleChanges: z
    .object({
      negativeKeywords: z.array(
        z.object({
          campaign: z.string().describe("Exact Google campaign name from the ad results, or ALL for every Search campaign"),
          keywords: z.array(z.string()),
          matchType: z.enum(["PHRASE", "EXACT", "BROAD"]),
        }),
      ),
      pauseCampaigns: z.array(z.string()).describe("Exact Google campaign names to pause"),
      dailyBudgets: z.array(z.object({ campaign: z.string(), amount: z.number().describe("New daily budget in the account's currency") })),
    })
    .describe("Google Ads changes the portal can apply in one tap. Fill only for Google Ads suggestions, using exact campaign names from the ad results; otherwise leave every list empty."),
});
export type Implementation = Omit<z.infer<typeof ImplementationSchema>, "googleChanges"> & {
  /** Missing on packs made before one-tap changes existed. */
  googleChanges?: z.infer<typeof ImplementationSchema>["googleChanges"];
};
export type GoogleChanges = NonNullable<Implementation["googleChanges"]>;

export const hasGoogleChanges = (g?: GoogleChanges): g is GoogleChanges =>
  !!g && (g.negativeKeywords.some((n) => n.keywords.length) || g.pauseCampaigns.length > 0 || g.dailyBudgets.length > 0);

export type ImplSource = "advisor" | "audit";

export interface ImplRow {
  id: string;
  item_index: number;
  suggestion: string;
  data: Implementation;
  /** prepared: made in the background, not approved yet. ready: approved, to put live. done: live. */
  status: "prepared" | "ready" | "done";
  applied: { at: string; lines: string[] } | null;
  created_at: string;
}

const SYSTEM = `You are on this company's in-house marketing team. A teammate approved one suggestion and asked you to implement it. Do the work now: write the finished copy, lists and messages, not advice about writing them.

What the portal can and can't do:
- It can create Google Search and Meta campaigns (paused) from a campaign draft. Those are handled separately, so focus here on everything else.
- It can apply simple Google Ads changes in one tap: add negative keywords to a campaign, pause a campaign, or change a campaign's daily budget. When the suggestion calls for those, put them in googleChanges with the exact campaign names from the ad results (they are applied only after a teammate confirms), and still list the steps as a fallback.
- It cannot edit Instagram or Facebook profiles, post content, change websites, install tracking tags, or change ad account settings. For those, give the finished content plus exact steps, and say in manualBecause why it's manual.

Use only facts from the material given. Never invent prices, results, awards, reviews or client names; mark unknown facts as [to confirm]. Respect platform limits (Instagram bio 150 characters, Google headlines 30, descriptions 90, Meta headlines 40). Plain, confident English, no emojis unless the brand voice uses them.`;

export async function generateImplementation(ws: Workspace, suggestion: string, context: string): Promise<Implementation> {
  const { kit } = await getBrandKit(ws);
  const brand = Object.entries(kit)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: betaZodOutputFormat(ImplementationSchema) },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: `<company name="${ws.name}" website="${ws.website ?? ""}">\n${brand || "No brand kit filled in yet."}\n</company>\n\n<context>\n${context}\n</context>\n\n<approved_suggestion>\n${suggestion}\n</approved_suggestion>\n\nImplement this suggestion.`,
      },
    ],
  });
  const res = await stream.finalMessage();
  if (res.stop_reason === "refusal") throw new Error("The model declined this request.");
  if (res.stop_reason === "max_tokens") throw new Error("The result was cut off. Try again.");
  if (!res.parsed_output) throw new Error("The result did not come back in the expected format. Try again.");
  return res.parsed_output;
}

export async function saveImplementation(wsId: string, source: ImplSource, sourceId: string, index: number, suggestion: string, data: Implementation, userId: string | null, status: "ready" | "prepared" = "ready") {
  const args = [randomUUID(), wsId, source, sourceId, index, suggestion.slice(0, 2000), JSON.stringify(data), userId, status];
  if (status === "prepared") {
    // Made in the background: never replace one a teammate has already approved.
    await query(
      `INSERT INTO bf_implementations (id, workspace_id, source, source_id, item_index, suggestion, data, created_by, status)
       SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9 WHERE NOT EXISTS
         (SELECT 1 FROM bf_implementations WHERE workspace_id=$2 AND source=$3 AND source_id=$4 AND item_index=$5)`,
      args,
    );
    return;
  }
  await query(`DELETE FROM bf_implementations WHERE workspace_id=$1 AND source=$2 AND source_id=$3 AND item_index=$4`, [wsId, source, sourceId, index]);
  await query(
    `INSERT INTO bf_implementations (id, workspace_id, source, source_id, item_index, suggestion, data, created_by, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    args,
  );
}

/** The suggestion text and background Claude needs to implement one item. Null if it no longer exists. */
export async function suggestionFor(wsId: string, source: ImplSource, sourceId: string, index: number) {
  if (source === "advisor") {
    const rep = await getAdvisorReportRow(wsId, sourceId);
    const a = rep?.report.actions[index];
    if (!rep || !a) return null;
    const campaigns = (rep.snapshot?.ads ?? [])
      .map((x) => `${x.platform}: ${x.rows.map((r) => `"${r.name}" (${r.status || "status unknown"}, spend ${r.spend.toFixed(2)} ${x.currency})`).join("; ") || "no campaigns"}`)
      .join("\n");
    return {
      suggestion: `${a.title} (${a.area}): ${a.detail}`,
      context: `From the 30-day improvement plan: ${rep.report.headline}\nProblems found: ${rep.report.problems.map((p) => `${p.issue} (${p.evidence})`).join("; ")}\nContent ideas: ${rep.report.contentIdeas.join("; ")}\nCampaigns in the ad accounts (last 30 days):\n${campaigns || "No ad accounts connected."}`,
    };
  }
  const item = await one<{ title: string; kind: string; data: ProfileAudit }>(`SELECT title, kind, data FROM bf_content_items WHERE workspace_id=$1 AND id=$2`, [wsId, sourceId]);
  if (!item || item.kind !== "audit") return null;
  const d = item.data;
  const f = d.fixesBeforeAds[index];
  if (!f) return null;
  return {
    suggestion: `${f.fix}. Why: ${f.why}`,
    context: `Instagram profile audit (${item.title}): ${d.verdict}\nFindings: ${d.scores.map((s) => `${s.area} ${s.score}/10: ${s.finding}`).join("; ")}\nSuggested bio: ${d.rewrittenBio}\nContent pillars: ${d.contentPillars.map((p) => p.name).join(", ")}`,
  };
}

/**
 * Makes the Implement pack for every item in the background, right after a plan or audit is written,
 * so clicking Implement shows it at once instead of after a minute's wait.
 */
export async function prepareAll(ws: Workspace, source: ImplSource, sourceId: string, count: number, parallel = 3) {
  if (!process.env.ANTHROPIC_API_KEY) return;
  const queue = Array.from({ length: count }, (_, i) => i);
  const worker = async () => {
    for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
      try {
        const s = await suggestionFor(ws.id, source, sourceId, i);
        if (!s) continue;
        const data = await generateImplementation(ws, s.suggestion, s.context);
        await saveImplementation(ws.id, source, sourceId, i, s.suggestion, data, null, "prepared");
      } catch (e) {
        console.error(`Preparing ${source} item ${i} failed`, e);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, count) }, worker));
}

/** Where a plan or audit stands after a change, for the "nice work" moment. */
export async function progressFor(wsId: string, source: ImplSource, sourceId: string) {
  const impls = await listImplementations(wsId, source, sourceId);
  const isDone = (i: number) => impls.get(i)?.status === "done";
  if (source === "advisor") {
    const rep = await getAdvisorReportRow(wsId, sourceId);
    if (!rep) return null;
    const acts = rep.report.actions;
    const score = movedScore(rep.report.score, acts.filter((_, i) => isDone(i)).map((a) => actionPoints(a.impact)));
    const next = acts.findIndex((_, i) => !isDone(i));
    return { done: acts.filter((_, i) => isDone(i)).length, total: acts.length, scoreFrom: score.base, scoreTo: score.now, next: next >= 0 ? acts[next].title : undefined };
  }
  const item = await one<{ data: ProfileAudit }>(`SELECT data FROM bf_content_items WHERE workspace_id=$1 AND id=$2`, [wsId, sourceId]);
  if (!item) return null;
  const fixes = item.data.fixesBeforeAds;
  const doneN = fixes.filter((_, i) => isDone(i)).length;
  const score = movedScore(item.data.overallScore, Array(doneN).fill(AUDIT_FIX_POINTS));
  const next = fixes.findIndex((_, i) => !isDone(i));
  return { done: doneN, total: fixes.length, scoreFrom: score.base, scoreTo: score.now, next: next >= 0 ? fixes[next].fix : undefined };
}

export async function listImplementations(wsId: string, source: ImplSource, sourceId: string) {
  const rows = await query<ImplRow>(
    `SELECT id, item_index, suggestion, data, status, applied, created_at FROM bf_implementations WHERE workspace_id=$1 AND source=$2 AND source_id=$3`,
    [wsId, source, sourceId],
  );
  return new Map(rows.map((r) => [r.item_index, r]));
}

export function setImplementationStatus(wsId: string, id: string, status: "ready" | "done") {
  return query(
    `UPDATE bf_implementations SET status=$1, done_at = CASE WHEN $1='done' THEN now() ELSE NULL END WHERE workspace_id=$2 AND id=$3`,
    [status, wsId, id],
  );
}

export function getImplementation(wsId: string, id: string) {
  return one<ImplRow & { source: ImplSource; source_id: string }>(
    `SELECT id, source, source_id, item_index, suggestion, data, status, applied, created_at FROM bf_implementations WHERE workspace_id=$1 AND id=$2`,
    [wsId, id],
  );
}

export function markApplied(wsId: string, id: string, lines: string[]) {
  return query(
    `UPDATE bf_implementations SET status='done', done_at=now(), applied=$1 WHERE workspace_id=$2 AND id=$3`,
    [JSON.stringify({ at: new Date().toISOString(), lines }), wsId, id],
  );
}

export function getAdvisorReportRow(wsId: string, id: string) {
  return one<{ id: string; report: import("./advisor").AdvisorReport; snapshot: import("./advisor").Snapshot | null }>(
    `SELECT id, report, snapshot FROM bf_advisor_reports WHERE workspace_id=$1 AND id=$2`,
    [wsId, id],
  );
}

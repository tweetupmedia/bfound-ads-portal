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

const MODEL = "claude-opus-5-5";

export const ImplementationSchema = z.object({
  summary: z.string().describe("One or two sentences: what this pack does for the suggestion"),
  deliverables: z
    .array(z.object({ label: z.string(), content: z.string().describe("Finished, ready-to-paste text. No placeholders unless a fact is genuinely unknown, then mark it [like this]") }))
    .describe("The finished work: copy, captions, keyword lists, messages, scripts, checklists"),
  steps: z.array(z.string()).describe("Exact click-by-click steps for a person to put the deliverables live, in order"),
  manualBecause: z.string().describe("Why this has to be done by hand (e.g. Instagram doesn't allow profile edits through its API). Empty if nothing is manual."),
});
export type Implementation = z.infer<typeof ImplementationSchema>;

export type ImplSource = "advisor" | "audit";

export interface ImplRow {
  id: string;
  item_index: number;
  suggestion: string;
  data: Implementation;
  status: "ready" | "done";
  created_at: string;
}

const SYSTEM = `You are on this company's in-house marketing team. A teammate approved one suggestion and asked you to implement it. Do the work now: write the finished copy, lists and messages, not advice about writing them.

What the portal can and can't do:
- It can create Google Search and Meta campaigns (paused) from a campaign draft. Those are handled separately, so focus here on everything else.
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

export async function saveImplementation(wsId: string, source: ImplSource, sourceId: string, index: number, suggestion: string, data: Implementation, userId: string) {
  await query(`DELETE FROM bf_implementations WHERE workspace_id=$1 AND source=$2 AND source_id=$3 AND item_index=$4`, [wsId, source, sourceId, index]);
  await query(
    `INSERT INTO bf_implementations (id, workspace_id, source, source_id, item_index, suggestion, data, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [randomUUID(), wsId, source, sourceId, index, suggestion.slice(0, 2000), JSON.stringify(data), userId],
  );
}

export async function listImplementations(wsId: string, source: ImplSource, sourceId: string) {
  const rows = await query<ImplRow>(
    `SELECT id, item_index, suggestion, data, status, created_at FROM bf_implementations WHERE workspace_id=$1 AND source=$2 AND source_id=$3`,
    [wsId, source, sourceId],
  );
  return new Map(rows.map((r) => [r.item_index, r]));
}

export function setImplementationStatus(wsId: string, id: string, status: "ready" | "done") {
  return query(`UPDATE bf_implementations SET status=$1 WHERE workspace_id=$2 AND id=$3`, [status, wsId, id]);
}

export function getAdvisorReportRow(wsId: string, id: string) {
  return one<{ id: string; report: import("./advisor").AdvisorReport }>(`SELECT id, report FROM bf_advisor_reports WHERE workspace_id=$1 AND id=$2`, [wsId, id]);
}

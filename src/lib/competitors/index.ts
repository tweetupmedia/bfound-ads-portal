// Competitor ad intelligence: who we watch, what ads they run on Meta and Google, and what
// Claude reads into it (what works for them, what doesn't, their strategy, what we should do).
// Runs every Monday (cron) or on demand, and feeds the Advisor and campaign drafts.
import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { one, query } from "../db";
import { claimJob } from "../digest";
import { normalizeUrl } from "../intake";
import { getBrandKit } from "../content";
import type { Workspace } from "../crm";
import { fetchGoogleAds, fetchLandingPages, fetchMetaAds, type CompetitorAd, type SourceResult } from "./sources";

const MODEL = "claude-opus-5-5";

/** Watched from the start. The team can add and remove competitors on the page. */
const DEFAULT_COMPETITORS = [
  { name: "Deel", website: "https://www.deel.com" },
  { name: "Remote", website: "https://remote.com" },
  { name: "Rippling", website: "https://www.rippling.com" },
];

export interface Competitor {
  id: string;
  name: string;
  website: string;
  meta_page_ids: string | null;
}

export async function listCompetitors(wsId: string): Promise<Competitor[]> {
  // Add the starting three once. If the team removes them later, they stay removed.
  if (await claimJob("competitors-seed", wsId)) {
    for (const c of DEFAULT_COMPETITORS) await addCompetitor(wsId, c.name, c.website, null);
  }
  return query<Competitor>(`SELECT id, name, website, meta_page_ids FROM bf_competitors WHERE workspace_id=$1 ORDER BY created_at, name`, [wsId]);
}

export async function addCompetitor(wsId: string, name: string, website: string, metaPageIds: string | null) {
  const n = name.trim().slice(0, 80);
  const w = normalizeUrl(website.trim());
  if (!n || !w) throw new Error("Enter the competitor's name and website.");
  const dup = await one(`SELECT id FROM bf_competitors WHERE workspace_id=$1 AND (lower(name)=lower($2) OR website=$3)`, [wsId, n, w]);
  if (dup) throw new Error(`${n} is already on the list.`);
  const count = await one<{ n: number }>(`SELECT count(*)::int AS n FROM bf_competitors WHERE workspace_id=$1`, [wsId]);
  if ((count?.n ?? 0) >= 12) throw new Error("Up to 12 competitors. Remove one first.");
  const ids = (metaPageIds ?? "").split(/[\s,]+/).filter((x) => /^\d+$/.test(x)).join(",") || null;
  await query(`INSERT INTO bf_competitors (id, workspace_id, name, website, meta_page_ids) VALUES ($1,$2,$3,$4,$5)`, [randomUUID(), wsId, n, w, ids]);
}

export async function removeCompetitor(wsId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await query(`DELETE FROM bf_competitors WHERE workspace_id=$1 AND id=$2`, [wsId, id]);
}

// ---------- The analysis ----------

export const IntelSchema = z.object({
  headline: z.string().describe("One or two sentences: the most important thing about how these competitors advertise right now"),
  competitors: z.array(
    z.object({
      name: z.string(),
      strategy: z.string().describe("Their ad strategy in 2-3 plain sentences: who they target, which channels, what they lead with"),
      working: z.array(z.object({ what: z.string(), evidence: z.string().describe("e.g. 'running 94 days, 6 variants'") })).describe("Ads, messages or formats that seem to work for them"),
      notWorking: z.array(z.object({ what: z.string(), evidence: z.string() })).describe("Ads or angles they tried and dropped quickly"),
      messages: z.array(z.string()).describe("Main messages and hooks they repeat"),
      offers: z.array(z.string()).describe("Offers and calls to action: demos, free trials, prices, guides"),
      formats: z.array(z.string()).describe("Formats and placements they lean on"),
    }),
  ),
  gaps: z.array(z.string()).describe("Angles, audiences or markets none of them own that we could take"),
  recommendations: z.array(
    z.object({
      title: z.string(),
      detail: z.string().describe("Exactly what we should do, specific enough to build a campaign or ad from"),
      platform: z.enum(["Google Ads", "Meta Ads", "Both", "Website", "Content"]),
      impact: z.enum(["High", "Medium", "Low"]),
    }),
  ),
  caveats: z.array(z.string()).describe("What the data can't show (e.g. Meta only shows ads that reached Europe; Google text ads have no wording)"),
});
export type CompetitorIntel = z.infer<typeof IntelSchema>;

export interface CompetitorData {
  name: string;
  website: string;
  meta: SourceResult;
  google: SourceResult;
  pages: { url: string; title: string }[];
  pagesError?: string;
}

const KEEP = 40;
const byLongest = (a: CompetitorAd, b: CompetitorAd) => b.daysRunning - a.daysRunning;
const byNewest = (a: CompetitorAd, b: CompetitorAd) => (b.startedAt ?? "").localeCompare(a.startedAt ?? "");

/** Counts and the ads worth reading: longest running, stopped quickly, and newest. */
export function summarise(ads: CompetitorAd[]) {
  const active = ads.filter((a) => a.active);
  const formats: Record<string, number> = {};
  for (const a of active) formats[a.format] = (formats[a.format] ?? 0) + 1;
  const long = [...active].sort(byLongest).slice(0, 12);
  const dropped = ads.filter((a) => !a.active && a.daysRunning <= 7).sort(byNewest).slice(0, 8);
  const fresh = [...active].sort(byNewest).filter((a) => !long.includes(a)).slice(0, 8);
  const over30 = active.filter((a) => a.daysRunning >= 30).length;
  return { total: ads.length, active: active.length, over30, formats, long, dropped, fresh };
}

const adLine = (a: CompetitorAd) =>
  `- [${a.format}] ${a.active ? `running ${a.daysRunning} days` : `ran ${a.daysRunning} days, stopped ${a.stoppedAt?.slice(0, 10)}`}${a.text && !a.text.startsWith("image:") ? `: ${a.text}` : ""}`;

function platformBlock(label: string, r: SourceResult) {
  if (r.skipped) return `<${label}>${r.skipped}</${label}>`;
  if (r.error && !r.ads.length) return `<${label}>Could not load: ${r.error}</${label}>`;
  const s = summarise(r.ads);
  const lines = [`<${label} ads_seen="${s.total}" active="${s.active}" active_30_days_plus="${s.over30}" formats="${Object.entries(s.formats).map(([k, n]) => `${k} ${n}`).join(", ")}">`];
  if (s.long.length) lines.push("Longest running (still live):", ...s.long.map(adLine));
  if (s.dropped.length) lines.push("Stopped within a week:", ...s.dropped.map(adLine));
  if (s.fresh.length) lines.push("Newest:", ...s.fresh.map(adLine));
  lines.push(`</${label}>`);
  return lines.join("\n");
}

const SYSTEM = `You are the competitive intelligence lead on a performance marketing team. You read competitors' live and past ads and landing pages and turn them into plain, specific advice for our own Google Ads and Meta Ads.

How to read the signals:
- Advertisers keep paying for ads that work. An ad still running after 30+ days, or a message repeated across many variants, is probably working.
- An ad stopped within about a week was probably a test that lost.
- A burst of new ads on one theme means they are testing or scaling that theme now.
- Say how sure you are. Never invent numbers, prices or claims that aren't in the data. Where data is missing, say so in caveats instead of guessing.

Recommendations must be for OUR company: messages to use or counter, offers to match or beat, formats to try, keywords or audiences to go after, gaps to take. Name the competitor each one responds to. Write plainly, no hype.`;

async function promptFor(ws: Workspace, data: CompetitorData[], pages: Awaited<ReturnType<typeof fetchLandingPages>>[]) {
  const { kit } = await getBrandKit(ws);
  const parts = [`<our_company name="${ws.name}" website="${ws.website ?? ""}">`];
  if (kit.about) parts.push(`About: ${kit.about}`);
  if (kit.audience) parts.push(`Audience: ${kit.audience}`);
  parts.push("</our_company>");
  data.forEach((d, i) => {
    parts.push(`<competitor name="${d.name}" website="${d.website}">`);
    parts.push(platformBlock("meta_ads", d.meta));
    parts.push(platformBlock("google_ads", d.google));
    const p = pages[i];
    if (p.pages.length)
      parts.push(
        `<landing_pages>\n${p.pages.map((pg) => `## ${pg.url}\nTitle: ${pg.title}\nDescription: ${pg.description}\nHeadings: ${pg.headings.slice(0, 15).join(" | ")}\n${pg.text}`).join("\n\n")}\n</landing_pages>`,
      );
    else parts.push(`<landing_pages>Could not read: ${p.error ?? "no pages"}</landing_pages>`);
    parts.push("</competitor>");
  });
  return `${parts.join("\n")}

Today is ${new Date().toISOString().slice(0, 10)}. Analyse each competitor's advertising: what they run, what seems to work for them and what doesn't, their strategy, messages, offers and formats. Then give 5-8 recommendations for our Google and Meta ads, highest impact first.`;
}

/** Fetches every competitor's ads and pages, has Claude read them, and saves the result. */
export async function runCompetitorIntel(ws: Workspace, userId: string | null) {
  const comps = await listCompetitors(ws.id);
  if (!comps.length) throw new Error("Add at least one competitor first.");
  const fetched = await Promise.all(
    comps.map(async (c) => {
      const [meta, google, pages] = await Promise.all([fetchMetaAds(c), fetchGoogleAds(c), fetchLandingPages(c)]);
      return { c, meta, google, pages };
    }),
  );
  const data: CompetitorData[] = fetched.map(({ c, meta, google, pages }) => ({
    name: c.name,
    website: c.website,
    meta,
    google,
    pages: pages.pages.map((p) => ({ url: p.url, title: p.title })),
    pagesError: pages.error,
  }));

  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: betaZodOutputFormat(IntelSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: await promptFor(ws, data, fetched.map((f) => f.pages)) }],
  });
  const res = await stream.finalMessage();
  if (res.stop_reason === "refusal") throw new Error("The model declined this request.");
  if (!res.parsed_output) throw new Error("The analysis did not come back in the expected format. Try again.");

  // Keep the ads worth showing on the page, not every one.
  const stored = data.map((d) => ({
    ...d,
    meta: { ...d.meta, ads: [...d.meta.ads].sort(byLongest).slice(0, KEEP), seen: d.meta.ads.length, activeCount: d.meta.ads.filter((a) => a.active).length },
    google: { ...d.google, ads: [...d.google.ads].sort(byLongest).slice(0, KEEP), seen: d.google.ads.length, activeCount: d.google.ads.filter((a) => a.active).length },
  }));
  const id = randomUUID();
  await query(`INSERT INTO bf_competitor_reports (id, workspace_id, report, data, created_by) VALUES ($1,$2,$3,$4,$5)`, [
    id, ws.id, JSON.stringify(res.parsed_output), JSON.stringify(stored), userId,
  ]);
  return id;
}

export type StoredSource = SourceResult & { seen: number; activeCount: number };
export interface IntelRow {
  id: string;
  report: CompetitorIntel;
  data: (Omit<CompetitorData, "meta" | "google"> & { meta: StoredSource; google: StoredSource })[];
  created_at: string;
}

export function latestIntel(wsId: string) {
  return one<IntelRow>(`SELECT id, report, data, created_at FROM bf_competitor_reports WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT 1`, [wsId]);
}

/** A short block for the Advisor and campaign-draft prompts. Empty when there is no recent read. */
export async function intelForPrompt(wsId: string): Promise<string> {
  const row = await latestIntel(wsId).catch(() => null);
  if (!row || Date.now() - new Date(row.created_at).getTime() > 45 * 86400_000) return "";
  const r = row.report;
  const lines = [`<competitor_intel date="${new Date(row.created_at).toISOString().slice(0, 10)}">`, r.headline];
  for (const c of r.competitors) {
    lines.push(`${c.name}: ${c.strategy}`);
    if (c.working.length) lines.push(`  Working for them: ${c.working.map((w) => `${w.what} (${w.evidence})`).join("; ")}`);
    if (c.offers.length) lines.push(`  Offers: ${c.offers.join("; ")}`);
  }
  if (r.gaps.length) lines.push(`Gaps we could take: ${r.gaps.join("; ")}`);
  lines.push("Recommended for us:", ...r.recommendations.map((x) => `- [${x.platform}, ${x.impact}] ${x.title}: ${x.detail}`));
  lines.push("</competitor_intel>");
  return lines.join("\n");
}

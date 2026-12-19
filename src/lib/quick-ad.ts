// "Run an ad": the simple path for someone who has never run ads before.
// Four plain questions in, one small Google Search campaign and/or one Meta campaign out,
// saved as a campaign draft so the usual checks and the paused push apply unchanged.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { query } from "./db";
import { DraftSchema, type CampaignDraft } from "./drafts";
import { getBlueprint } from "./store";
import { getBrandKit } from "./content";
import type { Workspace } from "./crm";
import type { Platform } from "./ads/connections";

const MODEL = "claude-opus-5-5";

export interface QuickAdInput {
  platforms: Platform[];
  service: string;
  url: string;
  locations: string;
  customers: string;
  /** Per platform, per day, in `currency`. */
  dailyBudget: number;
  currency: string;
  /** Facebook and Instagram: the photo, already in the Meta ad account. */
  photo?: { hash: string; url: string | null };
  /** Facebook and Instagram lead forms must link to a privacy policy. */
  privacyUrl?: string;
}

/** A draft made by "Run an ad" keeps what was asked, so the review page can talk about it in the same words. */
export type QuickDraft = CampaignDraft & { quick?: QuickAdInput };

/** Suggested daily amount per platform: enough to learn something in two weeks, small enough to be safe. */
export const SUGGESTED_DAILY = 20;

/** Where the privacy policy probably is: PRIVACY_POLICY_URL if set, else <website>/privacy-policy. */
export function guessPrivacyUrl(website: string | null | undefined) {
  if (process.env.PRIVACY_POLICY_URL?.trim()) return process.env.PRIVACY_POLICY_URL.trim();
  if (!website) return "";
  try {
    return new URL("/privacy-policy", /^https?:/i.test(website) ? website : `https://${website}`).toString();
  } catch {
    return "";
  }
}

/** Starting answers for the questions, from what the portal already knows. */
export async function quickAdDefaults(ws: Workspace) {
  const { kit } = await getBrandKit(ws);
  const bp = ws.intake_id ? (await getBlueprint(ws.intake_id))?.blueprint : undefined;
  const services = (kit.offers ?? "")
    .split(/\n|;|,(?![^()]*\))/)
    .map((s) => s.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter((s) => s.length > 2 && s.length < 80);
  const fromCampaigns = bp ? [...bp.google.campaigns.flatMap((c) => c.locations), ...bp.meta.campaigns.flatMap((c) => c.adSets.flatMap((a) => a.locations))] : [];
  const locations = [...new Set(fromCampaigns.map((l) => l.trim()).filter(Boolean))];
  return {
    services: [...new Set(services)].slice(0, 6),
    locations: locations.slice(0, 6),
    customers: (kit.audience ?? "").split("\n")[0]?.slice(0, 200) ?? "",
    website: ws.website ?? "",
    privacyUrl: guessPrivacyUrl(ws.website),
  };
}

const SYSTEM = `You are a careful performance marketer setting up a first ad for a small in-house team that has never run ads before. Keep it small, safe and easy to understand. The campaigns are created paused; the team switches them on themselves.

Rules:
- Use only the facts given. Never invent prices, discounts, guarantees, awards or numbers.
- Google (only if asked): exactly 1 campaign, type "Search", bidStrategy "Maximize clicks" (no conversion tracking is assumed). 1 or 2 ad groups, 8-12 keywords each, mostly phrase and exact match, a few broad. 12-15 headlines of at most 30 characters and exactly 4 descriptions of at most 90 characters per ad group. 15-30 negative keywords that keep out job seekers, free/DIY searches and unrelated meanings. Final URL is the page given. Languages: English unless told otherwise. No sitelinks or callouts needed (leave them empty).
- Meta (only if asked): exactly 1 campaign, objective "Leads", conversionLocation "Instant form". 1 ad set with audienceType "Advantage+ audience", ages 18-65, genders "All", no interests, placements "Advantage+ placements". 3 ads with different angles (the problem, the result, why us), all using the same one photo, format "Single image", headline at most 40 characters, callToAction exactly one of "Learn more", "Get quote", "Sign up" or "Contact us", and a creativeBrief describing the kind of photo that fits.
- Budgets: dailyBudget exactly as given, written "<CURRENCY> <amount>".
- Count characters carefully. Plain, confident English. No hype, no emojis, no ALL CAPS.
- title: a short everyday name, e.g. "EOR services in UAE".
- why: one plain sentence a beginner understands, e.g. "Shows your ad to people in Dubai searching for EOR services, and on Facebook and Instagram to people likely to need it."
- beforeLaunch: at most 3 short, plain to-dos (e.g. "Add a photo to each Facebook ad"), no jargon.`;

export async function generateQuickAd(ws: Workspace, input: QuickAdInput): Promise<QuickDraft> {
  const { kit } = await getBrandKit(ws);
  const parts = [`<company name="${ws.name}" website="${ws.website ?? ""}">`];
  if (kit.about) parts.push(`About: ${kit.about}`);
  if (kit.proof) parts.push(`Proof points: ${kit.proof}`);
  if (kit.voice) parts.push(`Voice: ${kit.voice}`);
  if (kit.avoid) parts.push(`Avoid: ${kit.avoid}`);
  parts.push("</company>");
  const budget = `${input.currency} ${input.dailyBudget}`;
  const where = input.platforms.length === 2 ? "Google Search and Meta (Facebook and Instagram)" : input.platforms[0] === "google" ? "Google Search only (leave meta.campaigns empty)" : "Meta only (leave google.campaigns empty)";
  const ask = [
    `Make a first ad on ${where}.`,
    `Promoting: ${input.service}`,
    `Page people land on: ${input.url}`,
    `Show it in: ${input.locations}`,
    input.customers ? `Customers: ${input.customers}` : "",
    `Daily budget per platform: ${budget}`,
  ].filter(Boolean).join("\n");

  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: betaZodOutputFormat(DraftSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: `${parts.join("\n")}\n\n${ask}` }],
  });
  const res = await stream.finalMessage();
  if (res.stop_reason === "refusal") throw new Error("Claude couldn't write this ad. Try describing what you promote differently.");
  if (res.stop_reason === "max_tokens") throw new Error("The ad took too long to write. Please try again.");
  if (!res.parsed_output) throw new Error("The ad didn't come back right. Please try again.");
  const d: QuickDraft = res.parsed_output;
  // Keep exactly what was asked for, whatever came back.
  if (!input.platforms.includes("google")) d.google.campaigns = [];
  if (!input.platforms.includes("meta")) d.meta.campaigns = [];
  for (const c of d.google.campaigns) {
    c.dailyBudget = budget;
    c.type = "Search";
  }
  for (const c of d.meta.campaigns) c.dailyBudget = budget;
  d.quick = input;
  return d;
}

/** Which platforms a draft has already been created on, from the launch log. */
export async function launchedPlatforms(wsId: string, draftId: string) {
  const rows = await query<{ platform: Platform; created_at: string }>(
    `SELECT platform, created_at FROM bf_launches WHERE workspace_id=$1 AND status<>'failed' AND summary->>'draftId'=$2 ORDER BY created_at`,
    [wsId, draftId],
  );
  return new Map(rows.map((r) => [r.platform, r.created_at]));
}

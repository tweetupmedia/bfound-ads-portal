import { z } from "zod";

// ---------- brand kit (filled in by the client, not generated) ----------

export const BRAND_FIELDS = [
  { id: "about", label: "What the business does", type: "textarea", placeholder: "Two or three sentences." },
  { id: "audience", label: "Who we're talking to", type: "textarea", placeholder: "Ideal customers, their situation and what they care about." },
  { id: "offers", label: "Offers and services to promote", type: "textarea" },
  { id: "proof", label: "Proof points", type: "textarea", placeholder: "Years in business, awards, reviews, notable clients, numbers." },
  { id: "voice", label: "Brand voice", type: "text", placeholder: "e.g. warm, expert, no jargon" },
  { id: "avoid", label: "Words, claims or topics to avoid", type: "text" },
  { id: "visualStyle", label: "Visual style", type: "text", placeholder: "e.g. bright natural light, neutral tones, real project photos" },
  { id: "colors", label: "Brand colors", type: "text", placeholder: "e.g. #1E1E1E, #FFFFFF" },
  { id: "instagram", label: "Instagram handle", type: "text", placeholder: "@yourbrand" },
  { id: "facebook", label: "Facebook page", type: "text", placeholder: "facebook.com/yourbrand" },
  { id: "languages", label: "Languages", type: "text", placeholder: "e.g. English, Arabic" },
] as const;

export type BrandKit = Partial<Record<(typeof BRAND_FIELDS)[number]["id"], string>>;

// ---------- profile audit ----------

export const ProfileAuditSchema = z.object({
  overallScore: z.number().int().describe("0-100: how ready the profile is to support paid ads"),
  verdict: z.string().describe("One or two sentences"),
  scores: z.array(
    z.object({
      area: z.enum(["Bio and profile", "Content quality", "Consistency", "Engagement", "Proof and trust", "Ad readiness"]),
      score: z.number().int().describe("0-10"),
      finding: z.string(),
    }),
  ),
  rewrittenBio: z.string().describe("Instagram bio, max 150 characters"),
  highlights: z.array(z.string()).describe("Suggested story highlight names"),
  contentPillars: z.array(z.object({ name: z.string(), why: z.string(), examples: z.array(z.string()) })),
  fixesBeforeAds: z.array(z.object({ fix: z.string(), why: z.string(), effort: z.enum(["Quick", "Medium", "Big"]) })),
  first9Posts: z.array(z.object({ format: z.enum(["Reel", "Carousel", "Single image", "Story"]), idea: z.string() })),
});
export type ProfileAudit = z.infer<typeof ProfileAuditSchema>;

// ---------- ad creatives ----------

export const AdCreativesSchema = z.object({
  strategyNote: z.string(),
  meta: z.array(
    z.object({
      angle: z.string().describe("e.g. offer, proof, problem/solution, before/after"),
      format: z.enum(["Single image", "Video", "Carousel", "Reel", "Story"]),
      primaryText: z.string(),
      headline: z.string().describe("Max 40 characters"),
      description: z.string().describe("Max 30 characters"),
      callToAction: z.string(),
      visualBrief: z.string().describe("What the designer or videographer should make"),
      imagePrompt: z.string().describe("A detailed prompt for an AI image tool to draft the visual"),
      videoScript: z.string().describe("Shot-by-shot script for video or reel formats, empty for static formats"),
    }),
  ),
  google: z.object({
    headlines: z.array(z.string()).describe("Max 30 characters each"),
    longHeadlines: z.array(z.string()).describe("Max 90 characters each, for Performance Max"),
    descriptions: z.array(z.string()).describe("Max 90 characters each"),
    imageBriefs: z.array(z.string()),
  }),
  checklist: z.array(z.string()).describe("Policy and quality checks before these go live"),
});
export type AdCreatives = z.infer<typeof AdCreativesSchema>;

// ---------- organic content calendar ----------

export const CalendarSchema = z.object({
  approach: z.string(),
  pillars: z.array(z.string()),
  posts: z.array(
    z.object({
      week: z.number().int(),
      day: z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]),
      platform: z.enum(["Instagram", "Facebook", "Instagram + Facebook"]),
      format: z.enum(["Reel", "Carousel", "Single image", "Story", "Text post"]),
      pillar: z.string(),
      hook: z.string().describe("The first line or first 2 seconds"),
      caption: z.string(),
      hashtags: z.array(z.string()),
      visualBrief: z.string(),
      adTieIn: z.string().describe("How this post supports the paid ads, e.g. warms retargeting audience; empty if none"),
    }),
  ),
});
export type Calendar = z.infer<typeof CalendarSchema>;

export const KINDS = {
  audit: { label: "Profile audit", schema: ProfileAuditSchema },
  creatives: { label: "Ad creatives", schema: AdCreativesSchema },
  calendar: { label: "Content calendar", schema: CalendarSchema },
} as const;
export type ContentKind = keyof typeof KINDS;
export const isKind = (k: string): k is ContentKind => k in KINDS;

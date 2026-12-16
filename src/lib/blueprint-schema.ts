import { z } from "zod";

// Campaign blueprint the strategy engine produces from a client brief + website scan.
// Character limits for ad copy are enforced in the prompt and flagged in the UI,
// not in the schema, so a slightly long line never fails the whole blueprint.

const Keyword = z.object({
  text: z.string(),
  match: z.enum(["exact", "phrase", "broad"]),
});

const GoogleAdGroup = z.object({
  name: z.string(),
  theme: z.string().describe("What searches this ad group captures"),
  keywords: z.array(Keyword),
  headlines: z.array(z.string()).describe("Responsive search ad headlines, max 30 characters each, 10-15 of them"),
  descriptions: z.array(z.string()).describe("Responsive search ad descriptions, max 90 characters each, 4 of them"),
  finalUrl: z.string(),
});

export const GoogleCampaign = z.object({
  name: z.string(),
  type: z.enum(["Search", "Performance Max", "Call-focused Search", "Demand Gen", "Shopping"]),
  goal: z.string(),
  dailyBudget: z.string().describe("In the client's currency, e.g. 'USD 60'"),
  bidStrategy: z.string(),
  locations: z.array(z.string()),
  languages: z.array(z.string()),
  adGroups: z.array(GoogleAdGroup),
  negativeKeywords: z.array(z.string()),
  sitelinks: z.array(z.object({ text: z.string(), description: z.string() })),
  callouts: z.array(z.string()),
});

const MetaAdSet = z.object({
  name: z.string(),
  audienceType: z.enum(["Advantage+ audience", "Interest-based", "Lookalike", "Retargeting", "Broad"]),
  locations: z.array(z.string()),
  ageMin: z.number().int(),
  ageMax: z.number().int(),
  genders: z.enum(["All", "Women", "Men"]),
  interests: z.array(z.string()),
  exclusions: z.array(z.string()),
  placements: z.string(),
});

const MetaAd = z.object({
  name: z.string(),
  format: z.enum(["Single image", "Video", "Carousel", "Instant form lead ad", "Click-to-WhatsApp"]),
  primaryText: z.string(),
  headline: z.string().describe("Max 40 characters"),
  description: z.string(),
  callToAction: z.string(),
  creativeBrief: z.string().describe("What the image or video should show, for the design team"),
});

export const MetaCampaign = z.object({
  name: z.string(),
  objective: z.enum(["Leads", "Sales", "Traffic", "Engagement", "Awareness", "App promotion"]),
  conversionLocation: z.string(),
  dailyBudget: z.string(),
  adSets: z.array(MetaAdSet),
  ads: z.array(MetaAd),
});

export const BlueprintSchema = z.object({
  summary: z.object({
    businessSnapshot: z.string(),
    positioning: z.string().describe("The angle the ads should take"),
    keyInsights: z.array(z.string()),
    assumptions: z.array(z.string()).describe("Things we inferred that the team should confirm"),
  }),
  strategy: z.object({
    recommendedPlatforms: z.enum(["Google and Meta", "Google only", "Meta only"]),
    rationale: z.string(),
    googleSharePercent: z.number().int(),
    metaSharePercent: z.number().int(),
    monthlyBudget: z.string(),
    phases: z.array(z.object({ name: z.string(), timing: z.string(), focus: z.string() })),
  }),
  google: z.object({ campaigns: z.array(GoogleCampaign) }),
  meta: z.object({ campaigns: z.array(MetaCampaign) }),
  tracking: z.object({
    readiness: z.enum(["Ready", "Partly ready", "Needs setup"]),
    conversions: z.array(z.string()).describe("Conversion actions to track"),
    steps: z.array(
      z.object({ title: z.string(), detail: z.string(), priority: z.enum(["Before launch", "First week", "Later"]) }),
    ),
  }),
  kpis: z.array(z.object({ metric: z.string(), target: z.string(), rationale: z.string() })),
  launchChecklist: z.array(z.string()),
  risks: z.array(z.string()),
});

export type Blueprint = z.infer<typeof BlueprintSchema>;

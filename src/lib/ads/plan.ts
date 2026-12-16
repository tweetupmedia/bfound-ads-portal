// Turns a campaign blueprint into exactly what will be created in each ad platform,
// with anything that would be rejected flagged before we push.
import type { Blueprint } from "../blueprint-schema";

/** Anything with Google and Meta campaigns: the strategy blueprint or an advisor campaign draft. */
export type CampaignSource = Pick<Blueprint, "google" | "meta">;

// Google Ads API Explorer access allows 2,880 operations a day on real accounts.
// Keep one push well under that so a retry the same day still fits.
export const GOOGLE_MAX_OPS_PER_PUSH = 1500;

export interface PlanIssue {
  level: "warning" | "blocker";
  message: string;
}

export function parseMoney(s: string): number | null {
  const m = s.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

export interface GooglePlan {
  campaigns: {
    name: string;
    dailyBudget: number | null;
    bidStrategy: "MAXIMIZE_CONVERSIONS" | "MAXIMIZE_CLICKS";
    locations: string[];
    languages: string[];
    negatives: string[];
    adGroups: {
      name: string;
      keywords: { text: string; match: "EXACT" | "PHRASE" | "BROAD" }[];
      headlines: string[];
      descriptions: string[];
      finalUrl: string;
    }[];
  }[];
  skipped: string[];
  issues: PlanIssue[];
}

const LANGS: Record<string, string> = {
  english: "1000", arabic: "1019", french: "1002", german: "1001", spanish: "1003", italian: "1004",
  hindi: "1023", urdu: "1041", portuguese: "1014", russian: "1031", chinese: "1017", japanese: "1005", turkish: "1037",
};
export const languageConstant = (name: string) => LANGS[name.trim().toLowerCase()] ?? null;

export function buildGooglePlan(bp: CampaignSource): GooglePlan {
  const issues: PlanIssue[] = [];
  const skipped: string[] = [];
  const campaigns: GooglePlan["campaigns"] = [];
  for (const c of bp.google.campaigns) {
    if (c.type !== "Search" && c.type !== "Call-focused Search") {
      skipped.push(`${c.name} (${c.type}) needs image and video assets, so build it in Google Ads after uploading assets.`);
      continue;
    }
    const dailyBudget = parseMoney(c.dailyBudget);
    if (!dailyBudget) issues.push({ level: "blocker", message: `${c.name}: daily budget "${c.dailyBudget}" is not a number.` });
    const adGroups = c.adGroups.map((g) => {
      const headlines = [...new Set(g.headlines.filter((h) => h.length <= 30))].slice(0, 15);
      const descriptions = [...new Set(g.descriptions.filter((d) => d.length <= 90))].slice(0, 4);
      const dropped = g.headlines.length - headlines.length + (g.descriptions.length - descriptions.length);
      if (dropped > 0) issues.push({ level: "warning", message: `${c.name} / ${g.name}: ${dropped} headline(s) or description(s) were too long and are left out.` });
      if (headlines.length < 3 || descriptions.length < 2)
        issues.push({ level: "blocker", message: `${c.name} / ${g.name}: needs at least 3 headlines and 2 descriptions within limits.` });
      if (!/^https?:\/\//.test(g.finalUrl)) issues.push({ level: "blocker", message: `${c.name} / ${g.name}: final URL "${g.finalUrl}" is not a web address.` });
      return {
        name: g.name,
        keywords: g.keywords.map((k) => ({ text: k.text.slice(0, 80), match: k.match.toUpperCase() as "EXACT" | "PHRASE" | "BROAD" })),
        headlines,
        descriptions,
        finalUrl: g.finalUrl,
      };
    });
    const unknownLangs = c.languages.filter((l) => !languageConstant(l));
    if (unknownLangs.length) issues.push({ level: "warning", message: `${c.name}: language(s) ${unknownLangs.join(", ")} not mapped; set them in Google Ads.` });
    campaigns.push({
      name: c.name,
      dailyBudget,
      bidStrategy: /click/i.test(c.bidStrategy) ? "MAXIMIZE_CLICKS" : "MAXIMIZE_CONVERSIONS",
      locations: c.locations,
      languages: c.languages,
      negatives: [...new Set(c.negativeKeywords)].slice(0, 200),
      adGroups,
    });
  }
  const ops = googleOperationCount(campaigns);
  if (ops > GOOGLE_MAX_OPS_PER_PUSH)
    issues.push({
      level: "blocker",
      message: `This push is about ${ops} Google Ads API operations; the daily limit on Explorer access is 2,880. Cut keywords or ad groups, or push campaigns in separate drafts.`,
    });
  return { campaigns, skipped, issues };
}

/** Rough count of mutate operations a push creates (budget, campaign, targeting, ad groups, keywords, ads, negatives). */
export function googleOperationCount(campaigns: GooglePlan["campaigns"]) {
  return campaigns.reduce(
    (n, c) =>
      n + 2 + c.locations.length + c.languages.length + c.negatives.length +
      c.adGroups.reduce((m, g) => m + 2 + g.keywords.length, 0),
    0,
  );
}

export interface MetaPlan {
  campaigns: {
    name: string;
    objective: string;
    supported: boolean;
    adSets: {
      name: string;
      dailyBudget: number | null;
      locations: string[];
      ageMin: number;
      ageMax: number;
      genders: number[];
      advantageAudience: boolean;
      interests: string[];
    }[];
    ads: { name: string; primaryText: string; headline: string; description: string; callToAction: string; creativeBrief: string }[];
  }[];
  issues: PlanIssue[];
}

const OBJECTIVES: Record<string, string> = {
  Leads: "OUTCOME_LEADS",
  Sales: "OUTCOME_SALES",
  Traffic: "OUTCOME_TRAFFIC",
  Engagement: "OUTCOME_ENGAGEMENT",
  Awareness: "OUTCOME_AWARENESS",
  "App promotion": "OUTCOME_APP_PROMOTION",
};

export function buildMetaPlan(bp: CampaignSource): MetaPlan {
  const issues: PlanIssue[] = [];
  const campaigns = bp.meta.campaigns.map((c) => {
    const supported = c.objective === "Leads" || c.objective === "Traffic";
    if (!supported)
      issues.push({ level: "warning", message: `${c.name}: ${c.objective} campaigns are created without ad sets; finish them in Ads Manager (they need a pixel or app).` });
    const total = parseMoney(c.dailyBudget);
    if (!total) issues.push({ level: "blocker", message: `${c.name}: daily budget "${c.dailyBudget}" is not a number.` });
    const perSet = total && c.adSets.length ? Math.round((total / c.adSets.length) * 100) / 100 : total;
    return {
      name: c.name,
      objective: OBJECTIVES[c.objective] ?? "OUTCOME_LEADS",
      supported,
      adSets: c.adSets.map((a) => ({
        name: a.name,
        dailyBudget: perSet,
        locations: a.locations,
        ageMin: Math.max(18, Math.min(65, a.ageMin)),
        ageMax: Math.max(18, Math.min(65, a.ageMax)),
        genders: a.genders === "Women" ? [2] : a.genders === "Men" ? [1] : [],
        advantageAudience: a.audienceType === "Advantage+ audience" || a.audienceType === "Broad",
        interests: a.audienceType === "Interest-based" ? a.interests.slice(0, 10) : [],
      })),
      ads: c.ads.map((ad) => ({
        name: ad.name,
        primaryText: ad.primaryText,
        headline: ad.headline,
        description: ad.description,
        callToAction: ad.callToAction,
        creativeBrief: ad.creativeBrief,
      })),
    };
  });
  return { campaigns, issues };
}

// Pushes a launch plan into the connected ad accounts. Everything is created PAUSED,
// so nothing spends until someone turns it on in the ad platform.
import { googleMutate, googleSearch, googleSuggestLocations } from "./google";
import { metaCreateLeadForm, metaCta, metaInsights, metaPost, metaSearchGeo, metaSearchInterest } from "./meta";
import { languageConstant, type GooglePlan, type MetaPlan } from "./plan";
import type { LaunchSummary } from "./connections";

const ZERO_DECIMAL = new Set(["JPY", "KRW", "VND", "CLP", "ISK", "UGX", "PYG", "HUF", "TWD"]);
const stamp = () => new Date().toISOString().slice(0, 10);

export async function pushGoogle(refreshToken: string, customerId: string, plan: GooglePlan): Promise<LaunchSummary> {
  const created: string[] = [];
  const warnings = plan.issues.filter((i) => i.level === "warning").map((i) => i.message).concat(plan.skipped);
  const cust = `customers/${customerId}`;
  let tmp = 0;
  const next = () => --tmp;
  const ops: unknown[] = [];

  const allLocations = [...new Set(plan.campaigns.flatMap((c) => c.locations))];
  const geo = await googleSuggestLocations(refreshToken, allLocations);
  const geoFor = (name: string) => geo.find((g) => g.term.toLowerCase() === name.toLowerCase());

  for (const c of plan.campaigns) {
    const budget = `${cust}/campaignBudgets/${next()}`;
    const campaign = `${cust}/campaigns/${next()}`;
    const name = `${c.name} · befound ${stamp()}`;
    ops.push({
      campaignBudgetOperation: {
        create: { resourceName: budget, name: `${name} budget`, amountMicros: String(Math.round((c.dailyBudget ?? 0) * 1e6)), deliveryMethod: "STANDARD", explicitlyShared: false },
      },
    });
    ops.push({
      campaignOperation: {
        create: {
          resourceName: campaign,
          name,
          status: "PAUSED",
          advertisingChannelType: "SEARCH",
          campaignBudget: budget,
          ...(c.bidStrategy === "MAXIMIZE_CLICKS" ? { targetSpend: {} } : { maximizeConversions: {} }),
          networkSettings: { targetGoogleSearch: true, targetSearchNetwork: true, targetContentNetwork: false, targetPartnerSearchNetwork: false },
          containsEuPoliticalAdvertising: "DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING",
        },
      },
    });
    for (const loc of c.locations) {
      const g = geoFor(loc);
      if (g) ops.push({ campaignCriterionOperation: { create: { campaign, location: { geoTargetConstant: g.resourceName } } } });
      else warnings.push(`${c.name}: Google could not match the location "${loc}"; add it in Google Ads.`);
    }
    for (const lang of c.languages) {
      const id = languageConstant(lang);
      if (id) ops.push({ campaignCriterionOperation: { create: { campaign, language: { languageConstant: `languageConstants/${id}` } } } });
    }
    for (const neg of c.negatives) {
      ops.push({ campaignCriterionOperation: { create: { campaign, negative: true, keyword: { text: neg.slice(0, 80), matchType: "BROAD" } } } });
    }
    for (const g of c.adGroups) {
      const adGroup = `${cust}/adGroups/${next()}`;
      ops.push({ adGroupOperation: { create: { resourceName: adGroup, campaign, name: g.name, status: "ENABLED", type: "SEARCH_STANDARD" } } });
      for (const k of g.keywords) {
        ops.push({ adGroupCriterionOperation: { create: { adGroup, status: "ENABLED", keyword: { text: k.text, matchType: k.match } } } });
      }
      ops.push({
        adGroupAdOperation: {
          create: {
            adGroup,
            status: "ENABLED",
            ad: {
              finalUrls: [g.finalUrl],
              responsiveSearchAd: { headlines: g.headlines.map((text) => ({ text })), descriptions: g.descriptions.map((text) => ({ text })) },
            },
          },
        },
      });
    }
    created.push(`Search campaign "${name}" with ${c.adGroups.length} ad group(s), paused`);
  }
  if (!ops.length) return { created, warnings: warnings.length ? warnings : ["Nothing to create on Google."] };
  await googleMutate(refreshToken, customerId, ops); // one atomic request: all or nothing
  return { created, warnings };
}

/** What it takes to finish Meta ads, not just campaigns: a photo already in the ad account, and where people land. */
export interface MetaFinish {
  imageHash: string;
  /** The website page the ad links to (also where the lead form's last button goes). */
  link: string;
  privacyUrl: string;
}

export async function pushMeta(
  token: string,
  accountId: string,
  pageId: string | null,
  currency: string,
  plan: MetaPlan,
  finish?: MetaFinish,
): Promise<LaunchSummary> {
  const created: string[] = [];
  const warnings = plan.issues.filter((i) => i.level === "warning").map((i) => i.message);
  const minor = ZERO_DECIMAL.has(currency.toUpperCase()) ? 1 : 100;
  const geoCache = new Map<string, Awaited<ReturnType<typeof metaSearchGeo>>>();
  let finished = 0;

  for (const c of plan.campaigns) {
    const name = `${c.name} · befound ${stamp()}`;
    const camp = await metaPost(token, `act_${accountId}/campaigns`, {
      name,
      objective: c.objective,
      status: "PAUSED",
      special_ad_categories: [],
      is_adset_budget_sharing_enabled: false,
    });
    if (!c.supported) {
      created.push(`Campaign "${name}" (no ad sets), paused`);
      continue;
    }
    const isLeads = c.objective === "OUTCOME_LEADS";
    if (isLeads && !pageId) {
      warnings.push(`${c.name}: lead campaigns need a Facebook Page; pick one and launch again to add ad sets.`);
      created.push(`Campaign "${name}" (no ad sets), paused`);
      continue;
    }
    let sets = 0;
    const setIds: string[] = [];
    for (const a of c.adSets) {
      const geo = { countries: [] as string[], regions: [] as { key: string }[], cities: [] as { key: string }[] };
      for (const loc of a.locations) {
        if (!geoCache.has(loc)) geoCache.set(loc, await metaSearchGeo(token, loc));
        const g = geoCache.get(loc);
        if (!g) warnings.push(`${a.name}: Meta could not match the location "${loc}".`);
        else if (g.type === "country") geo.countries.push(g.country_code);
        else if (g.type === "region") geo.regions.push({ key: g.key });
        else geo.cities.push({ key: g.key });
      }
      if (!geo.countries.length && !geo.regions.length && !geo.cities.length) {
        warnings.push(`${a.name}: skipped because no location matched.`);
        continue;
      }
      const targeting: Record<string, unknown> = {
        geo_locations: Object.fromEntries(Object.entries(geo).filter(([, v]) => v.length)),
        age_min: a.ageMin,
      };
      if (a.advantageAudience) {
        targeting.targeting_automation = { advantage_audience: 1 };
      } else {
        targeting.targeting_automation = { advantage_audience: 0 };
        targeting.age_max = a.ageMax;
        if (a.genders.length) targeting.genders = a.genders;
        const interests = [];
        for (const q of a.interests) {
          const i = await metaSearchInterest(token, q);
          if (i) interests.push(i);
        }
        if (interests.length) targeting.flexible_spec = [{ interests }];
      }
      const set = await metaPost(token, `act_${accountId}/adsets`, {
        name: a.name,
        campaign_id: camp.id,
        status: "PAUSED",
        daily_budget: Math.max(1, Math.round((a.dailyBudget ?? 0) * minor)),
        billing_event: "IMPRESSIONS",
        bid_strategy: "LOWEST_COST_WITHOUT_CAP",
        optimization_goal: isLeads ? "LEAD_GENERATION" : "LINK_CLICKS",
        destination_type: isLeads ? "ON_AD" : "WEBSITE",
        ...(isLeads ? { promoted_object: { page_id: pageId } } : {}),
        targeting,
      });
      setIds.push(set.id);
      sets++;
    }
    created.push(`Campaign "${name}" with ${sets} ad set(s), paused`);
    if (finish && setIds.length && c.ads.length) {
      try {
        created.push(...(await finishMetaAds(token, accountId, pageId!, c, setIds, isLeads, finish)));
        finished++;
      } catch (e) {
        warnings.push(`${c.name}: the campaign is there, but the ads couldn't be added: ${(e as Error).message} Add them in Ads Manager.`);
      }
    }
  }
  if (finished < plan.campaigns.filter((c) => c.supported).length)
    warnings.push("Some ads are not created yet: add the photo and lead form in Ads Manager, using the copy shown here.");
  return { created, warnings };
}

/** Makes the lead form (for lead campaigns), one creative per ad text, and those ads in every ad set, all paused. */
async function finishMetaAds(
  token: string,
  accountId: string,
  pageId: string,
  c: MetaPlan["campaigns"][number],
  setIds: string[],
  isLeads: boolean,
  f: MetaFinish,
) {
  const done: string[] = [];
  let formId: string | null = null;
  if (isLeads) {
    formId = await metaCreateLeadForm(token, pageId, { name: `${c.name} form ${stamp()}`, privacyUrl: f.privacyUrl, websiteUrl: f.link });
    done.push("Contact form (name, email, phone)");
  }
  for (const ad of c.ads) {
    const cta = metaCta(ad.callToAction);
    const creative = await metaPost(token, `act_${accountId}/adcreatives`, {
      name: `${ad.name} · befound ${stamp()}`,
      object_story_spec: {
        page_id: pageId,
        link_data: {
          image_hash: f.imageHash,
          link: f.link,
          message: ad.primaryText,
          name: ad.headline.slice(0, 255),
          ...(ad.description ? { description: ad.description } : {}),
          call_to_action: formId ? { type: cta, value: { lead_gen_form_id: formId } } : { type: cta, value: { link: f.link } },
        },
      },
    });
    for (const setId of setIds) {
      await metaPost(token, `act_${accountId}/ads`, { name: ad.name, adset_id: setId, creative: { creative_id: creative.id }, status: "PAUSED" });
    }
  }
  done.push(`${c.ads.length * setIds.length} ad(s) with your photo, paused`);
  return done;
}

export interface PerfRow {
  name: string;
  status: string;
  spend: number;
  clicks: number;
  impressions: number;
  platformLeads: number;
}

export async function googlePerformance(refreshToken: string, customerId: string, days: 7 | 30 = 30): Promise<PerfRow[]> {
  const rows = await googleSearch<{
    campaign: { name: string; status: string };
    metrics: { costMicros?: string; clicks?: string; impressions?: string; conversions?: number };
  }>(
    refreshToken,
    customerId,
    `SELECT campaign.name, campaign.status, metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions FROM campaign WHERE segments.date DURING LAST_${days}_DAYS`,
  );
  return rows.map((r) => ({
    name: r.campaign.name,
    status: r.campaign.status,
    spend: Number(r.metrics.costMicros ?? 0) / 1e6,
    clicks: Number(r.metrics.clicks ?? 0),
    impressions: Number(r.metrics.impressions ?? 0),
    platformLeads: Number(r.metrics.conversions ?? 0),
  }));
}

export async function metaPerformance(token: string, accountId: string, days: 7 | 30 = 30): Promise<PerfRow[]> {
  const rows = await metaInsights(token, accountId, days === 7 ? "last_7d" : "last_30d");
  return rows.map((r) => ({ name: r.name, status: "", spend: r.spend, clicks: r.clicks, impressions: r.impressions, platformLeads: r.leads }));
}

// One-tap Google Ads changes from an Implement pack: negative keywords, pausing a campaign,
// and changing a campaign's daily budget. All changes go in one request, so either all apply or none do.
import { connectionToken, getConnection } from "./connections";
import { googleMutate, googleSearch } from "./google";
import type { GoogleChanges } from "../implement";

interface CampaignRow {
  campaign: { resourceName: string; name: string; status: string; advertisingChannelType?: string };
  campaignBudget?: { resourceName: string; amountMicros?: string; explicitlyShared?: boolean };
}

/** Budget changes above this multiple of today's budget are refused: raise big budgets in Google Ads itself. */
const MAX_BUDGET_INCREASE = 2;

export async function applyGoogleChanges(wsId: string, changes: GoogleChanges): Promise<string[]> {
  const conn = await getConnection(wsId, "google");
  if (!conn || conn.status !== "active" || !conn.account_id) throw new Error("Google Ads isn't connected.");
  const token = connectionToken(conn);
  const customer = conn.account_id;
  const rows = await googleSearch<CampaignRow>(
    token,
    customer,
    "SELECT campaign.resource_name, campaign.name, campaign.status, campaign.advertising_channel_type, campaign_budget.resource_name, campaign_budget.amount_micros, campaign_budget.explicitly_shared FROM campaign WHERE campaign.status != 'REMOVED'",
  );
  const norm = (s: string) => s.trim().toLowerCase();
  const find = (name: string) => {
    const r = rows.find((x) => norm(x.campaign.name) === norm(name));
    if (!r) throw new Error(`No Google campaign is called "${name}". Nothing was changed.`);
    return r;
  };
  const ops: unknown[] = [];
  const lines: string[] = [];

  for (const n of changes.negativeKeywords) {
    const kws = [...new Set(n.keywords.map((k) => k.trim()).filter(Boolean))].slice(0, 200);
    if (!kws.length) continue;
    const targets = norm(n.campaign) === "all" ? rows.filter((r) => r.campaign.advertisingChannelType === "SEARCH") : [find(n.campaign)];
    if (!targets.length) throw new Error("There are no Search campaigns to add negative keywords to. Nothing was changed.");
    for (const t of targets) {
      for (const text of kws)
        ops.push({ campaignCriterionOperation: { create: { campaign: t.campaign.resourceName, negative: true, keyword: { text: text.slice(0, 80), matchType: n.matchType } } } });
      lines.push(`Added ${kws.length} negative keyword${kws.length === 1 ? "" : "s"} (${n.matchType.toLowerCase()} match) to "${t.campaign.name}": ${kws.join(", ")}`);
    }
  }

  for (const name of changes.pauseCampaigns) {
    const t = find(name);
    if (t.campaign.status === "PAUSED") {
      lines.push(`"${t.campaign.name}" was already paused`);
      continue;
    }
    ops.push({ campaignOperation: { update: { resourceName: t.campaign.resourceName, status: "PAUSED" }, updateMask: "status" } });
    lines.push(`Paused "${t.campaign.name}"`);
  }

  for (const b of changes.dailyBudgets) {
    const t = find(b.campaign);
    const budget = t.campaignBudget;
    if (!budget?.resourceName) throw new Error(`"${t.campaign.name}" has no budget the portal can change. Nothing was changed.`);
    if (budget.explicitlyShared) throw new Error(`"${t.campaign.name}" uses a shared budget, so change it in Google Ads. Nothing was changed.`);
    if (!(b.amount > 0)) throw new Error(`The new budget for "${t.campaign.name}" must be above zero. Nothing was changed.`);
    const current = Number(budget.amountMicros ?? 0) / 1e6;
    if (current > 0 && b.amount > current * MAX_BUDGET_INCREASE)
      throw new Error(`Raising "${t.campaign.name}" from ${current} to ${b.amount} a day is more than double, so do it in Google Ads. Nothing was changed.`);
    ops.push({ campaignBudgetOperation: { update: { resourceName: budget.resourceName, amountMicros: String(Math.round(b.amount * 1e6)) }, updateMask: "amount_micros" } });
    lines.push(`Daily budget of "${t.campaign.name}" changed from ${current || "?"} to ${b.amount}${conn.currency ? ` ${conn.currency}` : ""}`);
  }

  if (ops.length) await googleMutate(token, customer, ops);
  if (!lines.length) throw new Error("There were no changes to apply.");
  return lines;
}

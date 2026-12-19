// Meta Marketing API (Graph) client. Version and hosts are configurable for testing.
const VERSION = "v26.0";
const GRAPH = () => process.env.META_GRAPH_BASE ?? "https://graph.facebook.com";
const DIALOG = () => process.env.META_DIALOG_BASE ?? "https://www.facebook.com";
const SCOPES = [
  "ads_management",
  "ads_read",
  "business_management",
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_ads",
  "leads_retrieval",
];

export const metaConfigured = () =>
  Boolean((process.env.META_APP_ID && process.env.META_APP_SECRET) || (process.env.META_SYSTEM_USER_TOKEN && process.env.META_AD_ACCOUNT_ID));

export class MetaError extends Error {}

export function metaAuthUrl(redirectUri: string, state: string) {
  const p = new URLSearchParams({
    client_id: process.env.META_APP_ID!,
    redirect_uri: redirectUri,
    state,
    scope: SCOPES.join(","),
    response_type: "code",
  });
  return `${DIALOG()}/${VERSION}/dialog/oauth?${p}`;
}

async function graph<T>(method: "GET" | "POST", path: string, token: string, params: Record<string, unknown> = {}): Promise<T> {
  const url = new URL(`${GRAPH()}/${VERSION}/${path}`);
  const body = new URLSearchParams();
  const target = method === "GET" ? url.searchParams : body;
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    target.set(k, typeof v === "string" ? v : JSON.stringify(v));
  }
  target.set("access_token", token);
  const r = await fetch(url, method === "POST" ? { method, body } : { method });
  const j = (await r.json()) as T & { error?: { message?: string; error_user_msg?: string } };
  if (!r.ok || j.error) throw new MetaError(j.error?.error_user_msg || j.error?.message || `Meta API error ${r.status}`);
  return j;
}

export async function metaExchangeCode(code: string, redirectUri: string) {
  const short = await graph<{ access_token: string }>("GET", "oauth/access_token", "", {
    client_id: process.env.META_APP_ID,
    client_secret: process.env.META_APP_SECRET,
    redirect_uri: redirectUri,
    code,
  });
  // Swap for a long-lived (about 60 day) token.
  const long = await graph<{ access_token: string; expires_in?: number }>("GET", "oauth/access_token", "", {
    grant_type: "fb_exchange_token",
    client_id: process.env.META_APP_ID,
    client_secret: process.env.META_APP_SECRET,
    fb_exchange_token: short.access_token,
  });
  return { token: long.access_token, expiresAt: new Date(Date.now() + (long.expires_in ?? 60 * 86400) * 1000) };
}

export async function metaListAccounts(token: string) {
  const [accounts, pages] = await Promise.all([
    graph<{ data: { id: string; name: string; currency: string; account_status: number }[] }>("GET", "me/adaccounts", token, {
      fields: "id,name,currency,account_status",
      limit: 100,
    }),
    graph<{ data: { id: string; name: string }[] }>("GET", "me/accounts", token, { fields: "id,name", limit: 100 }),
  ]);
  return {
    accounts: accounts.data.map((a) => ({ id: a.id.replace(/^act_/, ""), name: a.name, currency: a.currency, active: a.account_status === 1 })),
    pages: pages.data,
  };
}

export async function metaSearchGeo(token: string, q: string) {
  const j = await graph<{ data: { key: string; name: string; type: string; country_code: string; region?: string }[] }>(
    "GET",
    "search",
    token,
    { type: "adgeolocation", q, location_types: ["country", "region", "city"], limit: 1 },
  );
  return j.data[0] ?? null;
}

export async function metaSearchInterest(token: string, q: string) {
  const j = await graph<{ data: { id: string; name: string }[] }>("GET", "search", token, { type: "adinterest", q, limit: 1 });
  return j.data[0] ?? null;
}

export async function metaPost<T = { id: string }>(token: string, path: string, params: Record<string, unknown>) {
  return graph<T>("POST", path, token, params);
}

export async function metaInsights(token: string, accountId: string, datePreset: "last_7d" | "last_30d" = "last_30d") {
  const j = await graph<{
    data: { campaign_id: string; campaign_name: string; spend: string; clicks: string; impressions: string; actions?: { action_type: string; value: string }[] }[];
  }>("GET", `act_${accountId}/insights`, token, {
    level: "campaign",
    date_preset: datePreset,
    fields: "campaign_id,campaign_name,spend,clicks,impressions,actions",
    limit: 200,
  });
  return j.data.map((r) => ({
    id: r.campaign_id,
    name: r.campaign_name,
    spend: Number(r.spend ?? 0),
    clicks: Number(r.clicks ?? 0),
    impressions: Number(r.impressions ?? 0),
    leads: Number(
      r.actions?.find((a) => a.action_type === "lead" || a.action_type === "onsite_conversion.lead_grouped")?.value ?? 0,
    ),
  }));
}

/** Subscribes our app to a Page's lead form submissions so new leads reach /api/webhooks/meta. */
export async function metaSubscribePageLeads(userToken: string, pageId: string) {
  const page = await graph<{ access_token?: string }>("GET", pageId, userToken, { fields: "access_token" });
  if (!page.access_token) throw new MetaError("No page access; make sure you're an admin of this Page.");
  await graph("POST", `${pageId}/subscribed_apps`, page.access_token, { subscribed_fields: "leadgen" });
}

/** A Page access token, needed for Page-owned things such as lead forms. */
export async function metaPageToken(userToken: string, pageId: string) {
  const page = await graph<{ access_token?: string }>("GET", pageId, userToken, { fields: "access_token" });
  if (!page.access_token) throw new MetaError("No access to the Facebook Page; make sure the system user is an admin of this Page.");
  return page.access_token;
}

/** Uploads a photo to the ad account's image library. Returns its hash (used in ads) and a URL to show it. */
export async function metaUploadImage(token: string, accountId: string, bytes: Buffer, name: string) {
  const j = await graph<{ images?: Record<string, { hash: string; url?: string }> }>("POST", `act_${accountId}/adimages`, token, {
    bytes: bytes.toString("base64"),
    name: name.slice(0, 100),
  });
  const img = Object.values(j.images ?? {})[0];
  if (!img?.hash) throw new MetaError("Meta didn't accept the photo. Try a JPG or PNG.");
  return { hash: img.hash, url: img.url ?? null };
}

/** An instant form (lead form) on the Page asking for name, email and phone. Returns the form id. */
export async function metaCreateLeadForm(
  userToken: string,
  pageId: string,
  input: { name: string; privacyUrl: string; websiteUrl: string },
) {
  const pageToken = await metaPageToken(userToken, pageId);
  const form = await graph<{ id: string }>("POST", `${pageId}/leadgen_forms`, pageToken, {
    name: input.name.slice(0, 100),
    locale: "EN_US",
    questions: [{ type: "FULL_NAME" }, { type: "EMAIL" }, { type: "PHONE" }],
    privacy_policy: { url: input.privacyUrl, link_text: "Privacy policy" },
    follow_up_action_url: input.websiteUrl,
  });
  return form.id;
}

const CTA: Record<string, string> = {
  "get quote": "GET_QUOTE",
  "sign up": "SIGN_UP",
  "learn more": "LEARN_MORE",
  "apply now": "APPLY_NOW",
  "contact us": "CONTACT_US",
  subscribe: "SUBSCRIBE",
};
/** Meta's call-to-action code for a button label like "Get quote". */
export const metaCta = (label: string) => CTA[label.trim().toLowerCase()] ?? "LEARN_MORE";

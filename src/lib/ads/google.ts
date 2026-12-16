// Google Ads API (REST) client. Version and hosts are configurable for testing.
const API_VERSION = "v26";
const ADS_BASE = () => process.env.GOOGLE_ADS_API_BASE ?? "https://googleads.googleapis.com";
const OAUTH_AUTH = () => process.env.GOOGLE_OAUTH_AUTH_URL ?? "https://accounts.google.com/o/oauth2/v2/auth";
const OAUTH_TOKEN = () => process.env.GOOGLE_OAUTH_TOKEN_URL ?? "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/adwords";

export const googleConfigured = () =>
  // Since September 2026, API access comes from the Google Cloud project behind the OAuth client;
  // a developer token is optional and ignored by Google, so it is no longer required.
  Boolean(process.env.GOOGLE_ADS_CLIENT_ID && process.env.GOOGLE_ADS_CLIENT_SECRET);

export class GoogleAdsError extends Error {}

export function googleAuthUrl(redirectUri: string, state: string) {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_ADS_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `${OAUTH_AUTH()}?${p}`;
}

async function tokenRequest(params: Record<string, string>) {
  const r = await fetch(OAUTH_TOKEN(), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_ADS_CLIENT_ID!,
      client_secret: process.env.GOOGLE_ADS_CLIENT_SECRET!,
      ...params,
    }),
  });
  const j = (await r.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string; error?: string };
  if (!r.ok || !j.access_token) throw new GoogleAdsError(j.error_description ?? j.error ?? "Google sign-in failed");
  return j;
}

export async function googleExchangeCode(code: string, redirectUri: string) {
  const j = await tokenRequest({ code, redirect_uri: redirectUri, grant_type: "authorization_code" });
  if (!j.refresh_token) throw new GoogleAdsError("Google did not return a refresh token. Remove the app's access in your Google account and connect again.");
  return { refreshToken: j.refresh_token, accessToken: j.access_token! };
}

const accessCache = new Map<string, { token: string; until: number }>();
async function accessToken(refreshToken: string): Promise<string> {
  const c = accessCache.get(refreshToken);
  if (c && c.until > Date.now()) return c.token;
  const j = await tokenRequest({ refresh_token: refreshToken, grant_type: "refresh_token" });
  accessCache.set(refreshToken, { token: j.access_token!, until: Date.now() + ((j.expires_in ?? 3600) - 120) * 1000 });
  return j.access_token!;
}

async function call<T>(refreshToken: string, method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {
    authorization: `Bearer ${await accessToken(refreshToken)}`,
    "content-type": "application/json",
  };
  if (process.env.GOOGLE_ADS_DEVELOPER_TOKEN) headers["developer-token"] = process.env.GOOGLE_ADS_DEVELOPER_TOKEN;
  if (process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID) headers["login-customer-id"] = process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID.replace(/-/g, "");
  const r = await fetch(`${ADS_BASE()}/${API_VERSION}/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  const j = text ? JSON.parse(text) : {};
  if (!r.ok) {
    const detail = j?.error?.details?.[0]?.errors?.map((e: { message: string }) => e.message).join("; ");
    const raw = JSON.stringify(j);
    if (raw.includes("CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION"))
      throw new GoogleAdsError(
        "Your Google Cloud project only has test access to the Google Ads API. In Cloud Console, open the Google Ads API overview page and apply for Basic access.",
      );
    throw new GoogleAdsError(detail || j?.error?.message || `Google Ads API error ${r.status}`);
  }
  return j as T;
}

export async function googleListAccounts(refreshToken: string) {
  const { resourceNames = [] } = await call<{ resourceNames?: string[] }>(refreshToken, "GET", "customers:listAccessibleCustomers");
  const out: { id: string; name: string; currency: string; manager: boolean }[] = [];
  for (const rn of resourceNames.slice(0, 50)) {
    const id = rn.split("/")[1];
    try {
      const res = await googleSearch<{ customer: { descriptiveName?: string; currencyCode?: string; manager?: boolean } }>(
        refreshToken,
        id,
        "SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.manager FROM customer LIMIT 1",
      );
      const c = res[0]?.customer;
      out.push({ id, name: c?.descriptiveName || `Account ${id}`, currency: c?.currencyCode ?? "", manager: Boolean(c?.manager) });
    } catch {
      out.push({ id, name: `Account ${id}`, currency: "", manager: false });
    }
  }
  return out.filter((a) => !a.manager);
}

export async function googleSearch<T>(refreshToken: string, customerId: string, query: string): Promise<T[]> {
  const j = await call<{ results?: T[] }>(refreshToken, "POST", `customers/${customerId}/googleAds:search`, { query });
  return j.results ?? [];
}

export async function googleSuggestLocations(refreshToken: string, names: string[]) {
  if (!names.length) return [];
  const j = await call<{
    geoTargetConstantSuggestions?: { searchTerm?: string; geoTargetConstant: { resourceName: string; canonicalName?: string; name?: string } }[];
  }>(refreshToken, "POST", "geoTargetConstants:suggest", { locale: "en", locationNames: { names } });
  const seen = new Set<string>();
  const out: { term: string; resourceName: string; label: string }[] = [];
  for (const s of j.geoTargetConstantSuggestions ?? []) {
    const term = s.searchTerm ?? "";
    if (seen.has(term)) continue; // first (best) match per name
    seen.add(term);
    out.push({ term, resourceName: s.geoTargetConstant.resourceName, label: s.geoTargetConstant.canonicalName ?? s.geoTargetConstant.name ?? term });
  }
  return out;
}

export async function googleMutate(refreshToken: string, customerId: string, mutateOperations: unknown[]) {
  return call<{ mutateOperationResponses?: Record<string, { resourceName: string }>[] }>(
    refreshToken,
    "POST",
    `customers/${customerId}/googleAds:mutate`,
    { mutateOperations },
  );
}

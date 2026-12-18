// Where competitor ads come from:
// - Meta Ad Library API (ads_archive). For business ads Meta only returns ads that reached the EU or UK.
//   Needs a token from someone who has confirmed their identity at facebook.com/ID (META_AD_LIBRARY_TOKEN).
// - Google Ads Transparency Center: the public site's own search endpoint (no key). Gives format and
//   first/last shown dates for Search, YouTube and Display ads. It is not an official API, so it may change.
// - Their landing pages, read with the same scanner the strategy engine uses.
import { scanWebsite, type ScannedPage } from "../scan";

const DAY = 86_400_000;
const daysBetween = (a: number, b: number) => Math.max(0, Math.round((b - a) / DAY));

export interface CompetitorAd {
  platform: "meta" | "google";
  id: string;
  startedAt: string | null;
  /** null while it is still running */
  stoppedAt: string | null;
  daysRunning: number;
  active: boolean;
  format: string;
  text: string;
  link?: string;
  where?: string;
}

export interface SourceResult {
  ads: CompetitorAd[];
  /** Approximate total the source reported, when it gives one */
  total?: number;
  error?: string;
  skipped?: string;
}

// ---------- Meta Ad Library ----------

const GRAPH = () => process.env.META_GRAPH_BASE ?? "https://graph.facebook.com";
/** Countries searched: business ads are only returned where they reached the EU or UK. */
const META_COUNTRIES = ["GB", "IE", "DE", "FR", "NL", "ES", "IT", "PL", "PT", "SE"];
const META_FIELDS = [
  "id",
  "page_id",
  "page_name",
  "ad_delivery_start_time",
  "ad_delivery_stop_time",
  "ad_creative_bodies",
  "ad_creative_link_titles",
  "ad_creative_link_descriptions",
  "ad_creative_link_captions",
  "ad_snapshot_url",
  "publisher_platforms",
  "eu_total_reach",
].join(",");

export const metaLibraryToken = () => process.env.META_AD_LIBRARY_TOKEN?.trim() || "";

interface MetaArchiveAd {
  id: string;
  page_id?: string;
  page_name?: string;
  ad_delivery_start_time?: string;
  ad_delivery_stop_time?: string;
  ad_creative_bodies?: string[];
  ad_creative_link_titles?: string[];
  ad_creative_link_descriptions?: string[];
  ad_creative_link_captions?: string[];
  ad_snapshot_url?: string;
  publisher_platforms?: string[];
  eu_total_reach?: number;
}

/** A name match that ignores case and punctuation: "Remote" matches "Remote", not "Remote Year". */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export async function fetchMetaAds(c: { name: string; meta_page_ids: string | null }, now = Date.now()): Promise<SourceResult> {
  const token = metaLibraryToken();
  if (!token) return { ads: [], skipped: "Meta Ad Library isn't switched on yet (META_AD_LIBRARY_TOKEN)." };
  const pageIds = (c.meta_page_ids ?? "").split(/[\s,]+/).filter((x) => /^\d+$/.test(x)).slice(0, 10);
  const url = new URL(`${GRAPH()}/v26.0/ads_archive`);
  url.searchParams.set("access_token", token);
  url.searchParams.set("ad_type", "ALL");
  url.searchParams.set("ad_active_status", "ALL");
  url.searchParams.set("ad_reached_countries", JSON.stringify(META_COUNTRIES));
  url.searchParams.set("ad_delivery_date_min", new Date(now - 180 * DAY).toISOString().slice(0, 10));
  url.searchParams.set("fields", META_FIELDS);
  url.searchParams.set("limit", "100");
  if (pageIds.length) url.searchParams.set("search_page_ids", JSON.stringify(pageIds));
  else url.searchParams.set("search_terms", c.name.slice(0, 100));

  const raw: MetaArchiveAd[] = [];
  let next: string | null = url.toString();
  try {
    for (let page = 0; next && page < 3; page++) {
      const res = await fetch(next, { signal: AbortSignal.timeout(20_000) });
      const body = (await res.json().catch(() => ({}))) as { data?: MetaArchiveAd[]; paging?: { next?: string }; error?: { message?: string; code?: number } };
      if (!res.ok || body.error) {
        const msg = body.error?.message ?? `HTTP ${res.status}`;
        if (raw.length) break;
        return { ads: [], error: `Meta Ad Library: ${msg}` };
      }
      raw.push(...(body.data ?? []));
      next = body.paging?.next ?? null;
    }
  } catch (e) {
    if (!raw.length) return { ads: [], error: `Meta Ad Library: ${(e as Error).message}` };
  }
  // A word search also finds other advertisers' ads that mention the name: keep the competitor's own Pages.
  const want = norm(c.name);
  const own = pageIds.length ? raw : raw.filter((a) => norm(a.page_name ?? "") === want || norm(a.page_name ?? "").startsWith(`${want} `));
  const ads = own.map((a): CompetitorAd => {
    const start = a.ad_delivery_start_time ? Date.parse(a.ad_delivery_start_time) : NaN;
    const stop = a.ad_delivery_stop_time ? Date.parse(a.ad_delivery_stop_time) : NaN;
    const active = !Number.isFinite(stop) || stop > now - 2 * DAY;
    const parts = [a.ad_creative_link_titles?.[0], a.ad_creative_bodies?.[0], a.ad_creative_link_descriptions?.[0]].filter(Boolean);
    return {
      platform: "meta",
      id: a.id,
      startedAt: Number.isFinite(start) ? new Date(start).toISOString() : null,
      stoppedAt: active || !Number.isFinite(stop) ? null : new Date(stop).toISOString(),
      daysRunning: Number.isFinite(start) ? daysBetween(start, active ? now : stop) : 0,
      active,
      format: (a.publisher_platforms ?? []).join(", ") || "Meta",
      text: parts.join(" | ").replace(/\s+/g, " ").slice(0, 600),
      link: a.ad_snapshot_url ? a.ad_snapshot_url.replace(/access_token=[^&]+&?/, "") : undefined,
      where: a.page_name,
    };
  });
  return { ads, total: ads.length };
}

// ---------- Google Ads Transparency Center ----------

const GATC = () => process.env.GOOGLE_TRANSPARENCY_BASE ?? "https://adstransparency.google.com";
const GOOGLE_FORMATS: Record<number, string> = { 1: "Image/Display", 2: "Video (YouTube)", 3: "Text (Search)" };

type Obj = Record<string, unknown>;
const ts = (v: unknown) => {
  const s = (v as Obj | undefined)?.["1"];
  const n = typeof s === "string" || typeof s === "number" ? Number(s) * 1000 : NaN;
  return Number.isFinite(n) ? n : NaN;
};

async function gatcCall(method: string, req: Obj): Promise<Obj> {
  const res = await fetch(`${GATC()}/anji/_/rpc/${method}?authuser=`, {
    method: "POST",
    signal: AbortSignal.timeout(20_000),
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      origin: "https://adstransparency.google.com",
      referer: "https://adstransparency.google.com/",
      "x-same-domain": "1",
      "user-agent": "Mozilla/5.0 (compatible; befound-ads-research/1.0)",
    },
    body: new URLSearchParams({ "f.req": JSON.stringify(req) }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  // Google prefixes some JSON responses with )]}' to stop script inclusion.
  return JSON.parse(text.replace(/^\)\]\}'\s*/, "")) as Obj;
}

export async function fetchGoogleAds(c: { website: string }, now = Date.now()): Promise<SourceResult> {
  let domain: string;
  try {
    domain = new URL(c.website).hostname.replace(/^www\./, "");
  } catch {
    return { ads: [], error: "Google: the website address isn't valid." };
  }
  const ads: CompetitorAd[] = [];
  let total: number | undefined;
  let cursor: string | undefined;
  try {
    for (let page = 0; page < 3; page++) {
      // "12" = advertiser domain filter (with subdomains). Any region, any date.
      const req: Obj = { "2": 40, "3": { "12": { "1": domain, "2": true } } };
      if (cursor) req["4"] = cursor;
      const body = await gatcCall("SearchService/SearchCreatives", req);
      const items = (body["1"] as Obj[] | undefined) ?? [];
      if (page === 0 && body["4"] != null) total = Number(String(body["4"]).replace(/\D/g, "")) || undefined;
      for (const it of items) {
        const first = ts(it["6"]);
        const last = ts(it["7"]);
        const active = Number.isFinite(last) && last > now - 3 * DAY;
        const advertiser = String(it["1"] ?? "");
        const creative = String(it["2"] ?? "");
        const fmt = Number(it["4"]);
        const html = String(((it["3"] as Obj | undefined)?.["3"] as Obj | undefined)?.["2"] ?? "");
        const img = html.match(/src="([^"]+)"/)?.[1];
        ads.push({
          platform: "google",
          id: creative,
          startedAt: Number.isFinite(first) ? new Date(first).toISOString() : null,
          stoppedAt: active || !Number.isFinite(last) ? null : new Date(last).toISOString(),
          daysRunning: Number.isFinite(first) ? daysBetween(first, active || !Number.isFinite(last) ? now : last) : 0,
          active,
          format: GOOGLE_FORMATS[fmt] ?? "Other",
          text: img ? `image: ${img}` : "",
          link: advertiser && creative ? `https://adstransparency.google.com/advertiser/${advertiser}/creative/${creative}` : undefined,
          where: String(it["12"] ?? ""),
        });
      }
      cursor = typeof body["2"] === "string" ? body["2"] : undefined;
      if (!cursor) break;
    }
  } catch (e) {
    if (!ads.length) return { ads: [], error: `Google Ads Transparency Center could not be read: ${(e as Error).message}` };
  }
  return { ads, total: total ?? ads.length };
}

// ---------- Landing pages ----------

export async function fetchLandingPages(c: { website: string }): Promise<{ pages: ScannedPage[]; error?: string }> {
  const r = await scanWebsite(c.website);
  // Keep it short: the analysis needs their headline, offer and calls to action, not every word.
  return { ...r, pages: r.pages.map((p) => ({ ...p, text: p.text.slice(0, 2500) })) };
}

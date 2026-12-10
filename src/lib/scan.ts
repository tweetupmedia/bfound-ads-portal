// Website scanner: reads a client's homepage and a few key internal pages so the
// strategy engine knows their real services, wording and offers.
import { isIP } from "node:net";

export interface ScannedPage {
  url: string;
  title: string;
  description: string;
  headings: string[];
  text: string;
}

const MAX_PAGES = 4;
const MAX_TEXT = 5000;
const TIMEOUT_MS = 10_000;
const KEY_PATHS = /(service|about|product|pricing|price|package|solution|work|portfolio|project|contact|offer|treatment|menu)/i;

function isPublicHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal"))
    return false;
  if (isIP(h)) {
    // Block private, loopback and link-local ranges.
    if (/^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return false;
    if (h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) return false;
  }
  return h.includes(".");
}

function decode(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function clean(s: string): string {
  return decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

async function fetchHtml(url: string): Promise<{ html: string; finalUrl: string } | null> {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol) || !isPublicHost(u.hostname)) return null;
  const res = await fetch(u, {
    redirect: "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      "user-agent": "Mozilla/5.0 (compatible; befound-ads-scanner/1.0)",
      accept: "text/html,application/xhtml+xml",
    },
  });
  const finalUrl = new URL(res.url || url);
  if (!res.ok || !isPublicHost(finalUrl.hostname)) return null;
  if (!(res.headers.get("content-type") ?? "").includes("html")) return null;
  const html = (await res.text()).slice(0, 1_500_000);
  return { html, finalUrl: finalUrl.toString() };
}

function parsePage(html: string, url: string): ScannedPage & { links: string[] } {
  const title = clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const description = decode(
    html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] ??
      html.match(/<meta[^>]+property=["']og:description["'][^>]*content=["']([^"']*)["']/i)?.[1] ??
      "",
  ).trim();
  const headings = [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
    .map((m) => clean(m[1]))
    .filter((h) => h && h.length < 160)
    .slice(0, 30);
  const body = html
    .replace(/<(script|style|noscript|svg|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(nav|footer)[\s\S]*?<\/\1>/gi, " ");
  const text = clean(body).slice(0, MAX_TEXT);
  const base = new URL(url);
  const links = [...html.matchAll(/<a[^>]+href=["']([^"'#]+)["']/gi)]
    .map((m) => {
      try {
        return new URL(m[1], base);
      } catch {
        return null;
      }
    })
    .filter((l): l is URL => !!l && l.hostname === base.hostname && /^https?:$/.test(l.protocol))
    .map((l) => `${l.origin}${l.pathname}`.replace(/\/$/, ""));
  return { url, title, description, headings, text, links: [...new Set(links)] };
}

export async function scanWebsite(website: string): Promise<{ pages: ScannedPage[]; error?: string }> {
  try {
    const home = await fetchHtml(website);
    if (!home) return { pages: [], error: "Website could not be read (blocked, not HTML, or not public)." };
    const first = parsePage(home.html, home.finalUrl);
    const homeKey = home.finalUrl.replace(/\/$/, "");
    const candidates = first.links.filter((l) => l !== homeKey && KEY_PATHS.test(new URL(l).pathname)).slice(0, MAX_PAGES - 1);
    const rest = await Promise.all(
      candidates.map(async (l) => {
        try {
          const r = await fetchHtml(l);
          return r ? parsePage(r.html, r.finalUrl) : null;
        } catch {
          return null;
        }
      }),
    );
    const pages: ScannedPage[] = [first, ...rest.filter((p): p is NonNullable<typeof p> => p !== null)].map(
      (p) => ({ url: p.url, title: p.title, description: p.description, headings: p.headings, text: p.text }),
    );
    return { pages };
  } catch (e) {
    return { pages: [], error: e instanceof Error ? e.message : "Website scan failed" };
  }
}

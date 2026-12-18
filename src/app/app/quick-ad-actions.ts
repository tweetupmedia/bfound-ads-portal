"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireWorkspace } from "@/lib/crm";
import { connectionToken, getConnection, isPlatform, recordLaunch, type Platform } from "@/lib/ads/connections";
import { buildGooglePlan, buildMetaPlan } from "@/lib/ads/plan";
import { pushGoogle, pushMeta } from "@/lib/ads/launch";
import { getDraft, saveDraft } from "@/lib/drafts";
import { launchedPlatforms, type QuickAdInput } from "@/lib/quick-ad";
import type { ActionState } from "./actions";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const NAME: Record<Platform, string> = { google: "Google", meta: "Facebook and Instagram" };

/** Step 4 of "Run an ad": Claude writes the ad from the four answers, then the review page opens. */
export async function createQuickAdAction(wsId: string, _s: ActionState, f: FormData): Promise<ActionState> {
  const { user, ws } = await requireWorkspace(wsId);
  if (!process.env.ANTHROPIC_API_KEY) return { error: "Claude isn't switched on yet (ANTHROPIC_API_KEY is missing)." };
  const platforms = f.getAll("platform").map(String).filter(isPlatform);
  let url = str(f, "url");
  if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
  const input: QuickAdInput = {
    platforms: [...new Set(platforms)],
    service: str(f, "service").slice(0, 300),
    url: url.slice(0, 500),
    locations: str(f, "locations").slice(0, 300),
    customers: str(f, "customers").slice(0, 300),
    dailyBudget: Number(str(f, "budget").replace(/[^\d.]/g, "")),
    currency: (str(f, "currency") || "USD").toUpperCase().slice(0, 3),
  };
  if (!input.platforms.length) return { error: "Pick where the ad should show." };
  if (!input.service) return { error: "Say what you're promoting." };
  if (!/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(input.url)) return { error: "Add the web page people should land on, like https://yourwebsite.com" };
  if (!input.locations) return { error: "Say where your customers are." };
  if (!(input.dailyBudget >= 1)) return { error: "Set a daily amount of at least 1." };

  let id: string;
  try {
    const { generateQuickAd } = await import("@/lib/quick-ad");
    const draft = await generateQuickAd(ws, input);
    id = await saveDraft(ws.id, null, draft, user.id);
  } catch (e) {
    console.error("Quick ad failed", e);
    return { error: (e as Error).message };
  }
  redirect(`/app/${ws.id}/new/${id}`);
}

/** "Create my ad": creates the reviewed ad on each chosen platform, paused. */
export async function publishQuickAdAction(wsId: string, draftId: string, _s: ActionState, f: FormData): Promise<ActionState> {
  const { user, ws } = await requireWorkspace(wsId);
  if (f.get("confirm") !== "on") return { error: "Tick the box first, so we know you've checked the ad." };
  const draft = await getDraft(ws.id, draftId);
  if (!draft) return { error: "This ad no longer exists. Start a new one." };
  const done = await launchedPlatforms(ws.id, draftId);
  const wanted: Platform[] = [];
  if (draft.data.google.campaigns.length && !done.has("google")) wanted.push("google");
  if (draft.data.meta.campaigns.length && !done.has("meta")) wanted.push("meta");
  if (!wanted.length) return { error: "This ad has already been created." };

  const failed: string[] = [];
  for (const platform of wanted) {
    const conn = await getConnection(ws.id, platform);
    if (!conn || conn.status !== "active" || !conn.account_id) {
      failed.push(`${NAME[platform]} isn't connected yet.`);
      continue;
    }
    const plan = platform === "google" ? buildGooglePlan(draft.data) : buildMetaPlan(draft.data);
    const blockers = plan.issues.filter((i) => i.level === "blocker");
    if (blockers.length) {
      failed.push(`${NAME[platform]}: ${blockers.map((b) => b.message).join(" ")}`);
      continue;
    }
    try {
      const token = connectionToken(conn);
      const summary =
        platform === "google"
          ? await pushGoogle(token, conn.account_id, buildGooglePlan(draft.data))
          : await pushMeta(token, conn.account_id, conn.page_id, conn.currency ?? "USD", buildMetaPlan(draft.data));
      await recordLaunch(ws.id, platform, "created_paused", { ...summary, draftId }, user.id);
    } catch (e) {
      const msg = (e as Error).message;
      await recordLaunch(ws.id, platform, "failed", { created: [], warnings: [], error: msg, draftId }, user.id);
      failed.push(`${NAME[platform]}: ${msg}`);
    }
  }
  refresh();
  if (failed.length === wanted.length) return { error: failed.join(" ") };
  if (failed.length) return { ok: `Partly done. ${failed.join(" ")}` };
  redirect(`/app/${ws.id}/new/${draftId}?created=1`);
}

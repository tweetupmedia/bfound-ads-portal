"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireWorkspace } from "@/lib/crm";
import { connectionToken, getConnection, isPlatform, recordLaunch, type Platform } from "@/lib/ads/connections";
import { buildGooglePlan, buildMetaPlan } from "@/lib/ads/plan";
import { pushGoogle, pushMeta } from "@/lib/ads/launch";
import { metaUploadImage } from "@/lib/ads/meta";
import { getDraft, saveDraft } from "@/lib/drafts";
import { query } from "@/lib/db";
import { launchedPlatforms, type QuickAdInput, type QuickDraft } from "@/lib/quick-ad";
import type { ActionState } from "./actions";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const NAME: Record<Platform, string> = { google: "Google", meta: "Facebook and Instagram" };
const MAX_PHOTO = 4 * 1024 * 1024;

const webUrl = (v: string) => {
  const u = v && !/^https?:\/\//i.test(v) ? `https://${v}` : v;
  return /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(u) ? u.slice(0, 500) : "";
};

/** Puts the uploaded photo in the Meta ad account's image library. null when no photo was given. */
async function uploadPhoto(wsId: string, f: FormData) {
  const file = f.get("photo");
  if (!(file instanceof File) || file.size === 0) return null;
  if (!/^image\/(jpeg|png)$/.test(file.type)) throw new Error("The photo needs to be a JPG or PNG.");
  if (file.size > MAX_PHOTO) throw new Error("The photo is too big. Use one under 4 MB.");
  const conn = await getConnection(wsId, "meta");
  if (!conn || conn.status !== "active" || !conn.account_id) throw new Error("Connect Facebook and Instagram first.");
  return metaUploadImage(connectionToken(conn), conn.account_id, Buffer.from(await file.arrayBuffer()), file.name || "photo");
}

/** Step 4 of "Run an ad": Claude writes the ad from the four answers, then the review page opens. */
export async function createQuickAdAction(wsId: string, _s: ActionState, f: FormData): Promise<ActionState> {
  const { user, ws } = await requireWorkspace(wsId);
  if (!process.env.ANTHROPIC_API_KEY) return { error: "Claude isn't switched on yet (ANTHROPIC_API_KEY is missing)." };
  const platforms = f.getAll("platform").map(String).filter(isPlatform);
  const url = webUrl(str(f, "url"));
  const input: QuickAdInput = {
    platforms: [...new Set(platforms)],
    service: str(f, "service").slice(0, 300),
    url,
    locations: str(f, "locations").slice(0, 300),
    customers: str(f, "customers").slice(0, 300),
    dailyBudget: Number(str(f, "budget").replace(/[^\d.]/g, "")),
    currency: (str(f, "currency") || "USD").toUpperCase().slice(0, 3),
    privacyUrl: webUrl(str(f, "privacy")) || undefined,
  };
  if (!input.platforms.length) return { error: "Pick where the ad should show." };
  if (!input.service) return { error: "Say what you're promoting." };
  if (!input.url) return { error: "Add the web page people should land on, like https://yourwebsite.com" };
  if (!input.locations) return { error: "Say where your customers are." };
  if (!(input.dailyBudget >= 1)) return { error: "Set a daily amount of at least 1." };
  if (input.platforms.includes("meta")) {
    try {
      input.photo = (await uploadPhoto(ws.id, f)) ?? undefined;
    } catch (e) {
      return { error: (e as Error).message };
    }
  }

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
          : await pushMeta(token, conn.account_id, conn.page_id, conn.currency ?? "USD", buildMetaPlan(draft.data), metaFinish(draft.data));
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

/** With a photo and a privacy page, the Meta ads and lead form are made too; without, only campaign and ad set. */
function metaFinish(d: QuickDraft) {
  const q = d.quick;
  if (!q?.photo?.hash || !q.url || !q.privacyUrl) return undefined;
  return { imageHash: q.photo.hash, link: q.url, privacyUrl: q.privacyUrl };
}

/** "Add a photo" on the check page, for an ad written without one (or to swap it). */
export async function setQuickPhotoAction(wsId: string, draftId: string, _s: ActionState, f: FormData): Promise<ActionState> {
  const { ws } = await requireWorkspace(wsId);
  const draft = await getDraft(ws.id, draftId);
  if (!draft) return { error: "This ad no longer exists." };
  if ((await launchedPlatforms(ws.id, draftId)).has("meta")) return { error: "This ad is already created in Meta." };
  const d = draft.data as QuickDraft;
  if (!d.quick) return { error: "Photos can only be added to ads made with Run an ad." };
  const privacy = webUrl(str(f, "privacy"));
  if (!privacy) return { error: "Add the link to your privacy policy page." };
  try {
    const photo = await uploadPhoto(ws.id, f);
    if (photo) d.quick.photo = photo;
    else if (!d.quick.photo) return { error: "Choose a photo first." };
  } catch (e) {
    return { error: (e as Error).message };
  }
  d.quick.privacyUrl = privacy;
  await query(`UPDATE bf_campaign_drafts SET data=$3 WHERE workspace_id=$1 AND id=$2`, [ws.id, draftId, JSON.stringify(d)]);
  refresh();
  return { ok: "Saved." };
}

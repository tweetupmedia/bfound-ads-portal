"use server";

import { refresh } from "next/cache";
import { requireWorkspace } from "@/lib/crm";
import { getBlueprint } from "@/lib/store";
import { metaSubscribePageLeads } from "@/lib/ads/meta";
import { chooseAccount, connectionToken, disconnect, getConnection, isPlatform, recordLaunch } from "@/lib/ads/connections";
import { buildGooglePlan, buildMetaPlan } from "@/lib/ads/plan";
import { pushGoogle, pushMeta } from "@/lib/ads/launch";
import type { ActionState } from "./actions";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function chooseAccountAction(wsId: string, platform: string, _s: ActionState, f: FormData): Promise<ActionState> {
  const { ws } = await requireWorkspace(wsId);
  if (!isPlatform(platform)) return { error: "Unknown platform" };
  try {
    await chooseAccount(ws.id, platform, str(f, "account"), str(f, "page") || null);
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  const page = str(f, "page");
  if (platform === "meta" && page) {
    try {
      const conn = await getConnection(ws.id, "meta");
      await metaSubscribePageLeads(connectionToken(conn!), page);
    } catch (e) {
      return { ok: `Saved, but lead form sync isn't on yet: ${(e as Error).message}` };
    }
    return { ok: "Saved. New lead form leads from this Page will arrive in Leads." };
  }
  return { ok: "Saved" };
}

export async function enableLeadSyncAction(wsId: string): Promise<ActionState> {
  const { ws } = await requireWorkspace(wsId);
  const conn = await getConnection(ws.id, "meta");
  if (!conn?.page_id) return { error: "Set META_PAGE_ID first." };
  try {
    await metaSubscribePageLeads(connectionToken(conn), conn.page_id);
  } catch (e) {
    return { error: (e as Error).message };
  }
  return { ok: "Lead sync is on. New lead form leads will arrive in Leads." };
}

export async function disconnectAction(wsId: string, platform: string) {
  const { ws } = await requireWorkspace(wsId);
  if (isPlatform(platform)) await disconnect(ws.id, platform);
  refresh();
}

export async function launchAction(wsId: string, platform: string, _s: ActionState, f: FormData): Promise<ActionState> {
  const { user, ws } = await requireWorkspace(wsId);
  if (!isPlatform(platform)) return { error: "Unknown platform" };
  if (f.get("confirm") !== "on") return { error: "Tick the box to confirm you've reviewed the plan." };
  if (!ws.intake_id) return { error: "Write the strategy brief first." };
  const rec = await getBlueprint(ws.intake_id);
  if (!rec?.blueprint) return { error: "The campaign blueprint isn't ready yet." };
  const conn = await getConnection(ws.id, platform);
  if (!conn || conn.status !== "active" || !conn.account_id) return { error: "Connect an account and pick which one to use first." };

  const plan = platform === "google" ? buildGooglePlan(rec.blueprint) : buildMetaPlan(rec.blueprint);
  const blockers = plan.issues.filter((i) => i.level === "blocker");
  if (blockers.length) return { error: `Fix these in the blueprint first: ${blockers.map((b) => b.message).join(" ")}` };

  try {
    const token = connectionToken(conn);
    const summary =
      platform === "google"
        ? await pushGoogle(token, conn.account_id, buildGooglePlan(rec.blueprint))
        : await pushMeta(token, conn.account_id, conn.page_id, conn.currency ?? "USD", buildMetaPlan(rec.blueprint));
    await recordLaunch(ws.id, platform, "created_paused", summary, user.id);
    refresh();
    return { ok: `Created ${summary.created.length} campaign(s), all paused. Nothing spends until you turn them on.` };
  } catch (e) {
    const msg = (e as Error).message;
    await recordLaunch(ws.id, platform, "failed", { created: [], warnings: [], error: msg }, user.id);
    refresh();
    return { error: msg };
  }
}

export async function generateAdviceAction(wsId: string): Promise<ActionState> {
  const { user, ws } = await requireWorkspace(wsId);
  if (!process.env.ANTHROPIC_API_KEY) return { error: "ANTHROPIC_API_KEY is not set on the server." };
  try {
    const { generateAdvice } = await import("@/lib/advisor");
    await generateAdvice(ws, user.id);
  } catch (e) {
    console.error("Advisor failed", e);
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: "New plan ready." };
}

"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { requireWorkspace } from "@/lib/crm";
import { getBlueprint } from "@/lib/store";
import { metaSubscribePageLeads } from "@/lib/ads/meta";
import { chooseAccount, connectionToken, disconnect, getConnection, isPlatform, recordLaunch } from "@/lib/ads/connections";
import { buildGooglePlan, buildMetaPlan, type CampaignSource } from "@/lib/ads/plan";
import { getDraft } from "@/lib/drafts";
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
  // Which plan to push: an advisor campaign draft, or the strategy blueprint.
  const sourceId = str(f, "source");
  let source: CampaignSource;
  let sourceName: string;
  if (sourceId && sourceId !== "blueprint") {
    const draft = await getDraft(ws.id, sourceId);
    if (!draft) return { error: "That campaign draft no longer exists." };
    source = draft.data;
    sourceName = "the draft";
  } else {
    if (!ws.intake_id) return { error: "Write the strategy brief first." };
    const rec = await getBlueprint(ws.intake_id);
    if (!rec?.blueprint) return { error: "The campaign blueprint isn't ready yet." };
    source = rec.blueprint;
    sourceName = "the blueprint";
  }
  const conn = await getConnection(ws.id, platform);
  if (!conn || conn.status !== "active" || !conn.account_id) return { error: "Connect an account and pick which one to use first." };

  const plan = platform === "google" ? buildGooglePlan(source) : buildMetaPlan(source);
  const blockers = plan.issues.filter((i) => i.level === "blocker");
  if (blockers.length) return { error: `Fix these in ${sourceName} first: ${blockers.map((b) => b.message).join(" ")}` };

  try {
    const token = connectionToken(conn);
    const summary =
      platform === "google"
        ? await pushGoogle(token, conn.account_id, buildGooglePlan(source))
        : await pushMeta(token, conn.account_id, conn.page_id, conn.currency ?? "USD", buildMetaPlan(source));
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
    const id = await generateAdvice(ws, user.id);
    // Make every action's Implement pack in the background so each one opens instantly.
    after(async () => {
      const { prepareAll } = await import("@/lib/implement");
      const { getAdvisorReportRow } = await import("@/lib/implement");
      const rep = await getAdvisorReportRow(ws.id, id);
      if (rep) await prepareAll(ws, "advisor", id, rep.report.actions.length);
    });
  } catch (e) {
    console.error("Advisor failed", e);
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: "New plan ready." };
}

export async function createDraftAction(wsId: string, reportId: string, _s: ActionState, f: FormData): Promise<ActionState> {
  const { user, ws } = await requireWorkspace(wsId);
  if (!process.env.ANTHROPIC_API_KEY) return { error: "ANTHROPIC_API_KEY is not set on the server." };
  const scopeIn = str(f, "scope");
  const scope = scopeIn === "google" || scopeIn === "meta" ? scopeIn : "both";
  let draftId: string;
  try {
    const { generateDraft, saveDraft, getReport } = await import("@/lib/drafts");
    const rep = await getReport(ws.id, reportId);
    if (!rep) return { error: "That plan no longer exists." };
    const draft = await generateDraft(ws, rep.report, scope, str(f, "note").slice(0, 1000));
    draftId = await saveDraft(ws.id, rep.id, draft, user.id);
  } catch (e) {
    console.error("Campaign draft failed", e);
    return { error: (e as Error).message };
  }
  redirect(`/app/${ws.id}/ads?plan=${draftId}`);
}

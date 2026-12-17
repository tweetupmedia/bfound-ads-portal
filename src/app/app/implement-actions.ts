"use server";

import { refresh } from "next/cache";
import { requireWorkspace } from "@/lib/crm";
import type { ActionState } from "./actions";

const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

/** Implement one suggestion: an advisor action (source "advisor") or an audit fix (source "audit"). */
export async function implementAction(wsId: string, source: "advisor" | "audit", sourceId: string, index: number): Promise<ActionState> {
  const { user, ws } = await requireWorkspace(wsId);
  if (!isId(sourceId)) return { error: "Unknown plan." };
  try {
    const { generateImplementation, saveImplementation, suggestionFor, listImplementations, setImplementationStatus } = await import("@/lib/implement");
    // Made ahead of time in the background? Then approving it is instant.
    const existing = (await listImplementations(ws.id, source, sourceId)).get(index);
    if (existing?.status === "prepared") {
      await setImplementationStatus(ws.id, existing.id, "ready");
      refresh();
      return { ok: "Ready below." };
    }
    if (!process.env.ANTHROPIC_API_KEY) return { error: "ANTHROPIC_API_KEY is not set on the server." };
    const s = await suggestionFor(ws.id, source, sourceId, index);
    if (!s) return { error: "That suggestion no longer exists." };
    const data = await generateImplementation(ws, s.suggestion, s.context);
    await saveImplementation(ws.id, source, sourceId, index, s.suggestion, data, user.id);
  } catch (e) {
    console.error("Implement failed", e);
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: "Done. Everything is ready below." };
}

async function celebrateFor(wsId: string, source: "advisor" | "audit", sourceId: string) {
  const { progressFor } = await import("@/lib/implement");
  return (await progressFor(wsId, source, sourceId)) ?? undefined;
}

export async function implementationStatusAction(wsId: string, id: string, status: "ready" | "done"): Promise<ActionState> {
  const { ws } = await requireWorkspace(wsId);
  if (!isId(id)) return { error: "Unknown item." };
  const { setImplementationStatus, getImplementation } = await import("@/lib/implement");
  const impl = await getImplementation(ws.id, id);
  if (!impl) return { error: "That item no longer exists." };
  await setImplementationStatus(ws.id, id, status);
  refresh();
  if (status !== "done") return { ok: "Marked not done." };
  return { ok: "Marked as done.", celebrate: await celebrateFor(ws.id, impl.source, impl.source_id) };
}

/** Applies the Google Ads changes in an Implement pack, after the teammate ticks the confirm box. */
export async function applyGoogleChangesAction(wsId: string, id: string, _s: ActionState, f: FormData): Promise<ActionState> {
  const { ws } = await requireWorkspace(wsId);
  if (!isId(id)) return { error: "Unknown item." };
  if (f.get("confirm") !== "on") return { error: "Tick the box to confirm these changes." };
  const { getImplementation, markApplied, hasGoogleChanges } = await import("@/lib/implement");
  const impl = await getImplementation(ws.id, id);
  if (!impl || !hasGoogleChanges(impl.data.googleChanges)) return { error: "There are no Google changes to apply here." };
  if (impl.applied) return { error: "These changes were already applied." };
  try {
    const { applyGoogleChanges } = await import("@/lib/ads/apply");
    const lines = await applyGoogleChanges(ws.id, impl.data.googleChanges);
    await markApplied(ws.id, id, lines);
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: "Applied in Google Ads.", celebrate: await celebrateFor(ws.id, impl.source, impl.source_id) };
}

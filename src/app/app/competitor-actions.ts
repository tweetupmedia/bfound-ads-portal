"use server";

import { refresh } from "next/cache";
import { requireWorkspace } from "@/lib/crm";
import { addCompetitor, removeCompetitor, runCompetitorIntel } from "@/lib/competitors";
import type { ActionState } from "./actions";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function addCompetitorAction(wsId: string, _s: ActionState, f: FormData): Promise<ActionState> {
  const { ws } = await requireWorkspace(wsId);
  try {
    await addCompetitor(ws.id, str(f, "name"), str(f, "website"), str(f, "pages") || null);
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: `Added. Their ads are included from the next refresh.` };
}

export async function removeCompetitorAction(wsId: string, id: string) {
  const { ws } = await requireWorkspace(wsId);
  await removeCompetitor(ws.id, id);
  refresh();
}

export async function refreshIntelAction(wsId: string): Promise<ActionState> {
  const { ws, user } = await requireWorkspace(wsId);
  if (!process.env.ANTHROPIC_API_KEY) return { error: "ANTHROPIC_API_KEY isn't set." };
  try {
    await runCompetitorIntel(ws, user.id);
  } catch (e) {
    console.error("Competitor intel failed", e);
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: "Updated." };
}

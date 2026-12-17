"use server";

import { refresh } from "next/cache";
import { requireWorkspace } from "@/lib/crm";
import { getContent } from "@/lib/content";
import type { ProfileAudit } from "@/lib/content-schema";
import type { ActionState } from "./actions";

const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

/** Implement one suggestion: an advisor action (source "advisor") or an audit fix (source "audit"). */
export async function implementAction(wsId: string, source: "advisor" | "audit", sourceId: string, index: number): Promise<ActionState> {
  const { user, ws } = await requireWorkspace(wsId);
  if (!process.env.ANTHROPIC_API_KEY) return { error: "ANTHROPIC_API_KEY is not set on the server." };
  if (!isId(sourceId)) return { error: "Unknown plan." };
  try {
    const { generateImplementation, saveImplementation, getAdvisorReportRow } = await import("@/lib/implement");
    let suggestion: string;
    let context: string;
    if (source === "advisor") {
      const rep = await getAdvisorReportRow(ws.id, sourceId);
      const a = rep?.report.actions[index];
      if (!rep || !a) return { error: "That suggestion no longer exists." };
      suggestion = `${a.title} (${a.area}): ${a.detail}`;
      context = `From the 30-day improvement plan: ${rep.report.headline}\nProblems found: ${rep.report.problems.map((p) => `${p.issue} (${p.evidence})`).join("; ")}\nContent ideas: ${rep.report.contentIdeas.join("; ")}`;
    } else {
      const item = await getContent(ws.id, sourceId);
      if (!item || item.kind !== "audit") return { error: "That audit no longer exists." };
      const d = item.data as ProfileAudit;
      const f = d.fixesBeforeAds[index];
      if (!f) return { error: "That suggestion no longer exists." };
      suggestion = `${f.fix}. Why: ${f.why}`;
      context = `Instagram profile audit (${item.title}): ${d.verdict}\nFindings: ${d.scores.map((s) => `${s.area} ${s.score}/10: ${s.finding}`).join("; ")}\nSuggested bio: ${d.rewrittenBio}\nContent pillars: ${d.contentPillars.map((p) => p.name).join(", ")}`;
    }
    const data = await generateImplementation(ws, suggestion, context);
    await saveImplementation(ws.id, source, sourceId, index, suggestion, data, user.id);
  } catch (e) {
    console.error("Implement failed", e);
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: "Done. Everything is ready below." };
}

export async function implementationStatusAction(wsId: string, id: string, status: "ready" | "done") {
  const { ws } = await requireWorkspace(wsId);
  if (!isId(id)) return;
  const { setImplementationStatus } = await import("@/lib/implement");
  await setImplementationStatus(ws.id, id, status);
  refresh();
}

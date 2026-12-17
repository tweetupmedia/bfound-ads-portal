"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { after } from "next/server";
import { requireUser, findUserByEmail } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  addActivity,
  createLead,
  createWorkspace,
  isStage,
  requireWorkspace,
  setStage,
  updateLeadDetails,
  getLead,
  type NewLead,
} from "@/lib/crm";
import { normalizeUrl } from "@/lib/intake";
import { createContent, saveBrandKit, setContentStatus } from "@/lib/content";
import { BRAND_FIELDS, KINDS, isKind, type BrandKit } from "@/lib/content-schema";

/** celebrate: shown as a short "nice work" moment after a fix is done. */
export interface Celebrate {
  done: number;
  total: number;
  scoreFrom: number;
  scoreTo: number;
  next?: string;
}
export type ActionState = { error?: string; ok?: string; celebrate?: Celebrate } | undefined;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => {
  const v = str(f, k).replace(/[, ]/g, "");
  return v && Number.isFinite(Number(v)) ? Number(v) : null;
};

function leadFromForm(f: FormData): NewLead {
  return {
    name: str(f, "name"),
    email: str(f, "email"),
    phone: str(f, "phone"),
    source: str(f, "source"),
    campaign: str(f, "campaign"),
    ad: str(f, "ad"),
    value: num(f, "value"),
    message: str(f, "message"),
  };
}

export async function createWorkspaceAction(_: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = str(f, "name");
  if (!name) return { error: "Enter the company name." };
  const website = str(f, "website");
  const ws = await createWorkspace(name, website ? normalizeUrl(website) : null, user.is_agency ? null : user.id, str(f, "intakeId") || null);
  redirect(`/app/${ws.id}/leads`);
}

export async function addLeadAction(wsId: string, _: ActionState, f: FormData): Promise<ActionState> {
  const { user } = await requireWorkspace(wsId);
  const lead = leadFromForm(f);
  if (!lead.name && !lead.email && !lead.phone) return { error: "Add at least a name, email or phone." };
  const created = await createLead(wsId, lead, user.id);
  redirect(`/app/${wsId}/leads/${created.id}`);
}

export async function setStageAction(wsId: string, leadId: string, f: FormData) {
  const { user } = await requireWorkspace(wsId);
  const stage = str(f, "stage");
  if (isStage(stage)) await setStage(wsId, leadId, stage, user.id);
  refresh();
}

export async function addNoteAction(wsId: string, leadId: string, _: ActionState, f: FormData): Promise<ActionState> {
  const { user } = await requireWorkspace(wsId);
  const body = str(f, "body");
  if (!body) return { error: "Write a note first." };
  if (!(await getLead(wsId, leadId))) return { error: "Lead not found." };
  await addActivity(leadId, user.id, "note", body);
  refresh();
  return { ok: "Note added" };
}

export async function updateLeadAction(wsId: string, leadId: string, _: ActionState, f: FormData): Promise<ActionState> {
  const { user } = await requireWorkspace(wsId);
  await updateLeadDetails(wsId, leadId, leadFromForm(f), user.id);
  refresh();
  return { ok: "Saved" };
}

export async function addMemberAction(wsId: string, _: ActionState, f: FormData): Promise<ActionState> {
  await requireWorkspace(wsId);
  const email = str(f, "email");
  const target = await findUserByEmail(email);
  if (!target) return { error: "No account with that email yet. Ask them to sign up first, then add them here." };
  await query(
    `INSERT INTO bf_memberships (user_id, workspace_id, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
    [target.id, wsId],
  );
  refresh();
  return { ok: `${target.name} can now access this workspace.` };
}

// ---------- content studio ----------


export async function saveBrandKitAction(wsId: string, _: ActionState, f: FormData): Promise<ActionState> {
  await requireWorkspace(wsId);
  const kit: BrandKit = {};
  for (const field of BRAND_FIELDS) kit[field.id] = str(f, field.id).slice(0, 3000);
  await saveBrandKit(wsId, kit);
  refresh();
  return { ok: "Brand kit saved" };
}

export async function generateContentAction(wsId: string, kind: string, _: ActionState, f: FormData): Promise<ActionState> {
  const { user, ws } = await requireWorkspace(wsId);
  if (!isKind(kind)) return { error: "Unknown content type" };
  const input: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (typeof v === "string" && !k.startsWith("$")) input[k] = v.trim().slice(0, 6000);
  if (kind === "audit" && !input.handle) return { error: "Enter the profile handle." };
  let id: string;
  try {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set on the server.");
    const title =
      input.title ||
      (kind === "audit" ? `${input.platform || "Instagram"} audit: ${input.handle}` : kind === "creatives" ? `Ad creatives: ${input.focus || "main offer"}` : `Content calendar from ${input.start || "next week"}`);
    id = await createContent(ws, kind, title, input, user.id);
    if (kind === "audit") {
      const auditId = id;
      // Make each fix's Implement pack in the background so each one opens instantly.
      after(async () => {
        const { prepareAll } = await import("@/lib/implement");
        const { getContent } = await import("@/lib/content");
        const item = await getContent(ws.id, auditId);
        const fixes = (item?.data as { fixesBeforeAds?: unknown[] } | undefined)?.fixesBeforeAds ?? [];
        await prepareAll(ws, "audit", auditId, fixes.length);
      });
    }
  } catch (e) {
    console.error("Content generation failed", e);
    return { error: e instanceof Error ? e.message : `Could not create the ${KINDS[kind].label.toLowerCase()}` };
  }
  redirect(`/app/${wsId}/content/${id}`);
}

export async function setContentStatusAction(wsId: string, id: string, status: "draft" | "approved" | "archived") {
  await requireWorkspace(wsId);
  await setContentStatus(wsId, id, status);
  if (status === "archived") redirect(`/app/${wsId}/content`);
  refresh();
}

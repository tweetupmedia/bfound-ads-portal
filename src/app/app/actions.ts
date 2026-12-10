"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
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

export type ActionState = { error?: string; ok?: string } | undefined;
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
    `INSERT INTO memberships (user_id, workspace_id, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
    [target.id, wsId],
  );
  refresh();
  return { ok: `${target.name} can now access this workspace.` };
}

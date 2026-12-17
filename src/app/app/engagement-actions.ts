"use server";

import { requireWorkspace } from "@/lib/crm";
import type { ActionState } from "./actions";

/** Sends a sample new-lead alert to the alert list, to check email works. */
export async function testAlertAction(wsId: string): Promise<ActionState> {
  const { ws } = await requireWorkspace(wsId);
  const { notifyNewLead, alertRecipients } = await import("@/lib/notify");
  const now = new Date().toISOString();
  const r = await notifyNewLead({
    id: "00000000-0000-0000-0000-000000000000",
    workspace_id: ws.id,
    name: "Test Lead",
    email: "test@example.com",
    phone: "+971500000000",
    source: "meta_lead_form",
    campaign: "Test campaign",
    ad: null,
    stage: "new",
    value: null,
    message: "This is a test alert from the portal. Real leads look like this.",
    first_reply_at: null,
    created_at: now,
    updated_at: now,
  });
  return r.sent ? { ok: `Sent to ${alertRecipients().join(", ")}. Check the inbox (and spam).` } : { error: r.reason };
}

/** Sends this week's digest now. */
export async function sendDigestNowAction(wsId: string): Promise<ActionState> {
  const { ws } = await requireWorkspace(wsId);
  try {
    const { sendDigest } = await import("@/lib/digest");
    const { alertRecipients } = await import("@/lib/notify");
    const r = await sendDigest(ws);
    return r.sent ? { ok: `Digest sent to ${alertRecipients().join(", ")}.` } : { error: r.reason };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { STAGES, SOURCES, getLead, listActivities, requireWorkspace, sourceLabel, stageLabel, minsLabel } from "@/lib/crm";
import { companyName } from "@/lib/company";
import { addNoteAction, setStageAction, updateLeadAction } from "../../../actions";
import ActionForm from "@/components/ActionForm";
import StageSelect from "@/components/StageSelect";
import { Card, Field, StagePill, WaitBadge, fmtDate, inputCls } from "@/components/ui";

export default async function LeadPage({ params }: PageProps<"/app/[ws]/leads/[lead]">) {
  const { ws: wsId, lead: leadId } = await params;
  const { ws } = await requireWorkspace(wsId);
  const lead = await getLead(ws.id, leadId);
  if (!lead) notFound();
  const activities = await listActivities(lead.id);
  const first = lead.name.split(" ")[0];
  const waText = `${first && !/lead/i.test(first) ? `Hi ${first}` : "Hi"}, thanks for getting in touch with ${companyName()}. When is a good time for a quick call about what you need?`;
  const replyMins = lead.first_reply_at ? (new Date(lead.first_reply_at).getTime() - new Date(lead.created_at).getTime()) / 60000 : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <Link href={`/app/${ws.id}/leads`} className="text-sm text-muted hover:text-ink">← All leads</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight">{lead.name}</h1>
        <StagePill stage={lead.stage} label={stageLabel(lead.stage)} />
        <StageSelect action={setStageAction.bind(null, ws.id, lead.id)} stage={lead.stage} stages={STAGES} />
        {lead.stage === "new" && <WaitBadge since={lead.created_at} />}
        {replyMins != null && <span className="text-xs text-muted">first reply after {minsLabel(replyMins)}</span>}
      </div>
      <p className="mt-1 text-sm text-muted">
        {sourceLabel(lead.source)}{lead.campaign ? ` · ${lead.campaign}` : ""}{lead.ad ? ` · ${lead.ad}` : ""} · received {fmtDate(lead.created_at)}
      </p>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        {lead.phone && <a href={`tel:${lead.phone}`} className="rounded-full border border-line px-3 py-1">Call {lead.phone}</a>}
        {lead.phone && <a href={`https://wa.me/${lead.phone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noreferrer" className="rounded-full border border-line px-3 py-1">WhatsApp (reply ready)</a>}
        {lead.email && <a href={`mailto:${lead.email}`} className="rounded-full border border-line px-3 py-1">Email {lead.email}</a>}
        {lead.stage === "new" && (
          <form action={setStageAction.bind(null, ws.id, lead.id)}>
            <input type="hidden" name="stage" value="contacted" />
            <button className="rounded-full bg-ink px-4 py-1 font-semibold text-white">✓ Mark as contacted</button>
          </form>
        )}
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-[1fr_1.2fr]">
        <div className="space-y-6">
          {lead.message && (
            <Card>
              <h2 className="text-sm font-semibold text-muted">Their message</h2>
              <p className="mt-2 whitespace-pre-line text-sm">{lead.message}</p>
            </Card>
          )}
          <Card>
            <h2 className="font-semibold">Details</h2>
            <ActionForm action={updateLeadAction.bind(null, ws.id, lead.id)} submitLabel="Save details" className="mt-3 space-y-3">
              <Field label="Name"><input name="name" defaultValue={lead.name} className={inputCls} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Email"><input name="email" defaultValue={lead.email ?? ""} className={inputCls} /></Field>
                <Field label="Phone"><input name="phone" defaultValue={lead.phone ?? ""} className={inputCls} /></Field>
                <Field label="Source">
                  <select name="source" defaultValue={lead.source} className={inputCls}>
                    {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </Field>
                <Field label="Deal value"><input name="value" defaultValue={lead.value ?? ""} inputMode="decimal" className={inputCls} /></Field>
                <Field label="Campaign"><input name="campaign" defaultValue={lead.campaign ?? ""} className={inputCls} /></Field>
                <Field label="Ad"><input name="ad" defaultValue={lead.ad ?? ""} className={inputCls} /></Field>
              </div>
            </ActionForm>
          </Card>
        </div>

        <Card>
          <h2 className="font-semibold">Activity</h2>
          <ActionForm action={addNoteAction.bind(null, ws.id, lead.id)} submitLabel="Add note" resetOnSuccess className="mt-3">
            <textarea name="body" rows={3} placeholder="Call notes, next steps, what they asked..." className={inputCls} />
          </ActionForm>
          <ol className="mt-6 space-y-4">
            {activities.map((a) => (
              <li key={a.id} className="border-l-2 border-line pl-4">
                <div className="text-xs text-muted">{fmtDate(a.created_at)}{a.user_name ? ` · ${a.user_name}` : ""}</div>
                <div className={`mt-0.5 whitespace-pre-line text-sm ${a.kind === "note" ? "" : "text-muted"}`}>{a.body}</div>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}

import { Suspense } from "react";
import { requireWorkspace } from "@/lib/crm";
import { listReports, type AdvisorReport } from "@/lib/advisor";
import { createDraftAction, generateAdviceAction } from "../../ads-actions";
import ActionForm from "@/components/ActionForm";
import { Card, fmtDate, inputCls } from "@/components/ui";

export const maxDuration = 300;

const tone = (v: string) =>
  v === "High" || v === "Behind" ? "bg-red-50 text-red-700" : v === "On track" ? "bg-green-50 text-green-800" : "bg-black/[0.05] text-muted";
const Pill = ({ v }: { v: string }) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone(v)}`}>{v}</span>;

function Report({ r }: { r: AdvisorReport }) {
  return (
    <div className="mt-6 space-y-4">
      <Card>
        <div className="flex items-center gap-5">
          <div className="text-5xl font-bold">{r.score}</div>
          <p className="text-lg">{r.headline}</p>
        </div>
      </Card>
      {r.vsTargets.length > 0 && (
        <Card>
          <h2 className="font-semibold">Against targets</h2>
          <table className="mt-2 w-full text-sm">
            <tbody className="divide-y divide-line">
              {r.vsTargets.map((t) => (
                <tr key={t.metric}><td className="py-2">{t.metric}</td><td className="text-muted">target {t.target}</td><td>{t.actual}</td><td className="text-right"><Pill v={t.status} /></td></tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Card>
        <h2 className="font-semibold">Do next</h2>
        <ol className="mt-3 space-y-3">
          {r.actions.map((a, i) => (
            <li key={i} className="text-sm">
              <div className="flex flex-wrap items-center gap-2"><b>{i + 1}. {a.title}</b><Pill v={a.impact} /><span className="text-xs text-muted">{a.area} · {a.effort} · {a.when}</span></div>
              <p className="mt-1 text-muted">{a.detail}</p>
            </li>
          ))}
        </ol>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Problems</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {r.problems.map((p, i) => <li key={i}><Pill v={p.impact} /> {p.issue}<div className="text-muted">{p.evidence}</div></li>)}
          </ul>
        </Card>
        <Card>
          <h2 className="font-semibold">Working well</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{r.wins.map((w, i) => <li key={i}>{w}</li>)}</ul>
          <h2 className="mt-4 font-semibold">Budget</h2>
          <p className="mt-1 text-sm">{r.budget.recommendation} <span className="text-muted">({r.budget.googlePercent}% Google / {r.budget.metaPercent}% Meta)</span></p>
        </Card>
        <Card>
          <h2 className="font-semibold">Content to make next</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{r.contentIdeas.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </Card>
        <Card>
          <h2 className="font-semibold">Find out</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{r.questions.map((q, i) => <li key={i}>{q}</li>)}</ul>
        </Card>
      </div>
    </div>
  );
}

async function AdvisorContent({ params }: { params: PageProps<"/app/[ws]/advisor">["params"] }) {
  const { ws: wsId } = await params;
  const { ws } = await requireWorkspace(wsId);
  const reports = await listReports(ws.id);
  const [latest, ...older] = reports;
  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="text-4xl font-bold lowercase tracking-tight">advisor.</h1>
      <p className="mt-2 text-muted">Reads the brief, targets, lead pipeline, ad results and content, then writes a 30-day improvement plan.</p>
      <ActionForm action={generateAdviceAction.bind(null, ws.id)} submitLabel={latest ? "Refresh the plan" : "Write my plan"} pendingLabel="Reviewing everything… (about a minute)" className="mt-4" />
      {latest ? (
        <>
          <p className="mt-6 text-xs text-muted">Written {fmtDate(latest.created_at)}</p>
          <Card className="mt-4">
            <h2 className="font-semibold">Put this plan into action</h2>
            <p className="mt-1 text-sm text-muted">
              Turns the plan into ready-to-review Google Search and Meta campaigns. You check them on the Campaigns page, then push them to your ad accounts paused. Nothing spends until you switch them on there.
            </p>
            <ActionForm action={createDraftAction.bind(null, ws.id, latest.id)} submitLabel="Build the campaigns" pendingLabel="Building campaigns… (1-2 minutes)" className="mt-3">
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2"><input type="radio" name="scope" value="both" defaultChecked /> Google and Meta</label>
                <label className="flex items-center gap-2"><input type="radio" name="scope" value="google" /> Google only</label>
                <label className="flex items-center gap-2"><input type="radio" name="scope" value="meta" /> Meta only</label>
              </div>
              <textarea name="note" rows={2} placeholder="Anything to add? e.g. focus on UAE and Saudi, USD 50 a day to start" className={`${inputCls} mt-3`} />
            </ActionForm>
          </Card>
          <Report r={latest.report} />
        </>
      ) : (
        <p className="mt-6 text-sm text-muted">No plan yet.</p>
      )}
      {older.length > 0 && (
        <details className="mt-8 text-sm">
          <summary className="cursor-pointer text-muted">Earlier plans ({older.length})</summary>
          <ul className="mt-2 space-y-1">{older.map((o) => <li key={o.id}>{fmtDate(o.created_at)}: {o.report.headline}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

export default function AdvisorPage(props: PageProps<"/app/[ws]/advisor">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-6 py-10 text-muted">Loading…</div>}>
      <AdvisorContent params={props.params} />
    </Suspense>
  );
}

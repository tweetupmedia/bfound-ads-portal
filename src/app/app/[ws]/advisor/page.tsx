import { Suspense } from "react";
import { requireWorkspace } from "@/lib/crm";
import { listReports, type AdvisorReport } from "@/lib/advisor";
import { createDraftAction, generateAdviceAction } from "../../ads-actions";
import ActionForm from "@/components/ActionForm";
import { Card, EmptyState, PageSkeleton, ProgressRing, ScoreBadge, Sparkline, fmtDate, inputCls } from "@/components/ui";
import { actionPoints, movedScore, scoreHistory } from "@/lib/score";
import ImplementBlock from "@/components/ImplementBlock";
import StepFlow, { type FlowStep } from "@/components/StepFlow";
import { listImplementations, type ImplRow } from "@/lib/implement";

export const maxDuration = 300;

const tone = (v: string) =>
  v === "High" || v === "Behind" ? "bg-red-50 text-red-700" : v === "On track" ? "bg-green-50 text-green-800" : "bg-black/[0.05] text-muted";
const Pill = ({ v }: { v: string }) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone(v)}`}>{v}</span>;

function BuildCampaigns({ wsId, reportId }: { wsId: string; reportId: string }) {
  return (
    <Card>
      <p className="text-sm">
        Turns the whole plan into Google Search and Meta campaigns. You check them on the Campaigns page, then push them to your ad accounts paused. Nothing spends until you switch them on there.
      </p>
      <ActionForm action={createDraftAction.bind(null, wsId, reportId)} submitLabel="Build the campaigns" pendingLabel="Building campaigns… (1-2 minutes)" className="mt-3">
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="radio" name="scope" value="both" defaultChecked /> Google and Meta</label>
          <label className="flex items-center gap-2"><input type="radio" name="scope" value="google" /> Google only</label>
          <label className="flex items-center gap-2"><input type="radio" name="scope" value="meta" /> Meta only</label>
        </div>
        <textarea name="note" rows={2} placeholder="Anything to add? e.g. focus on UAE and Saudi, USD 50 a day to start" className={`${inputCls} mt-3`} />
      </ActionForm>
    </Card>
  );
}

function planSteps(r: AdvisorReport, wsId: string, reportId: string, impls: Map<number, ImplRow>, history: { score: number; created_at: string }[]): FlowStep[] {
  const steps: FlowStep[] = [];
  const score = movedScore(r.score, r.actions.filter((_, i) => impls.get(i)?.status === "done").map((a) => actionPoints(a.impact)));
  const trend = history.map((h) => h.score);
  steps.push({
    title: "where you stand",
    body: (
      <div className="space-y-4">
        <Card className="flex flex-wrap items-center gap-5">
          <ScoreBadge base={score.base} now={score.now} />
          <p className="min-w-0 flex-1 text-lg">{r.headline}</p>
          {trend.length > 1 && (
            <div className="text-right">
              <Sparkline values={trend} />
              <div className="text-[11px] text-muted">last {trend.length} plans: {trend[0]} → {trend[trend.length - 1]}</div>
            </div>
          )}
        </Card>
        {r.vsTargets.length > 0 && (
          <Card>
            <h3 className="font-semibold">Against your targets</h3>
            <table className="mt-2 w-full text-sm">
              <tbody className="divide-y divide-line">
                {r.vsTargets.map((t) => (
                  <tr key={t.metric}><td className="py-2">{t.metric}</td><td className="text-muted">target {t.target}</td><td>{t.actual}</td><td className="text-right"><Pill v={t.status} /></td></tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
        {r.wins.length > 0 && (
          <Card>
            <h3 className="font-semibold">Working well</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{r.wins.map((w, i) => <li key={i}>{w}</li>)}</ul>
          </Card>
        )}
        <p className="text-sm text-muted">Next you&apos;ll go through the {r.actions.length} actions one at a time. Each finished one adds to the score (up to +{r.actions.reduce((a, x) => a + actionPoints(x.impact), 0)}), and the next plan re-measures it. A fresh plan is written every Monday.</p>
      </div>
    ),
  });
  if (r.problems.length)
    steps.push({
      title: "what's holding you back",
      body: (
        <div className="space-y-3">
          {r.problems.map((p, i) => (
            <Card key={i}>
              <div className="flex items-center gap-2"><Pill v={p.impact} /><b>{p.issue}</b></div>
              <p className="mt-1 text-sm text-muted">{p.evidence}</p>
            </Card>
          ))}
        </div>
      ),
    });
  r.actions.forEach((a, i) => {
    const impl = impls.get(i);
    steps.push({
      title: a.title,
      tag: `${a.impact} impact · ${a.area}`,
      done: impl?.status === "done",
      body: (
        <Card>
          <div className="flex flex-wrap gap-2 text-xs">
            <Pill v={a.impact} />
            <span className="rounded-full bg-black/[0.05] px-2 py-0.5">{a.area}</span>
            <span className="rounded-full bg-black/[0.05] px-2 py-0.5">{a.effort}</span>
            <span className="rounded-full bg-black/[0.05] px-2 py-0.5">{a.when}</span>
          </div>
          <p className="mt-3">{a.detail}</p>
          <div className="mt-4 border-t border-line pt-3">
            <ImplementBlock wsId={wsId} source="advisor" sourceId={reportId} index={i} impl={impl}>
              {(a.area === "Google Ads" || a.area === "Meta Ads") && (
                <ActionForm inline action={createDraftAction.bind(null, wsId, reportId)} submitLabel={`Build as paused ${a.area === "Google Ads" ? "Google" : "Meta"} campaign`} pendingLabel="Building campaign… (1-2 minutes)">
                  <input type="hidden" name="scope" value={a.area === "Google Ads" ? "google" : "meta"} />
                  <input type="hidden" name="note" value={`Build only what this action needs: ${a.title}. ${a.detail}`} />
                </ActionForm>
              )}
            </ImplementBlock>
          </div>
        </Card>
      ),
    });
  });
  steps.push({
    title: "budget and content",
    body: (
      <div className="space-y-4">
        <Card>
          <h3 className="font-semibold">Budget</h3>
          <p className="mt-1 text-sm">{r.budget.recommendation}</p>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-black/10">
            <div className="bg-ink" style={{ width: `${r.budget.googlePercent}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-xs text-muted"><span>Google {r.budget.googlePercent}%</span><span>Meta {r.budget.metaPercent}%</span></div>
        </Card>
        <Card>
          <h3 className="font-semibold">Content to make next</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{r.contentIdeas.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </Card>
        {r.questions.length > 0 && (
          <Card>
            <h3 className="font-semibold">Find out</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{r.questions.map((q, i) => <li key={i}>{q}</li>)}</ul>
          </Card>
        )}
      </div>
    ),
  });
  steps.push({ title: "build the campaigns", body: <BuildCampaigns wsId={wsId} reportId={reportId} /> });
  return steps;
}

async function AdvisorContent({ params, searchParams }: { params: PageProps<"/app/[ws]/advisor">["params"]; searchParams: PageProps<"/app/[ws]/advisor">["searchParams"] }) {
  const { ws: wsId } = await params;
  const sp = await searchParams;
  const { ws } = await requireWorkspace(wsId);
  const reports = await listReports(ws.id);
  const [latest, ...older] = reports;
  const [impls, history] = await Promise.all([latest ? listImplementations(ws.id, "advisor", latest.id) : new Map<number, ImplRow>(), scoreHistory(ws.id)]);
  // ?step=<action index> (from the home page) opens that action: it sits after "where you stand" and, if any, "what's holding you back".
  const actionIdx = typeof sp.step === "string" && /^\d+$/.test(sp.step) ? Number(sp.step) : null;
  const startAt = latest && actionIdx !== null && actionIdx < latest.report.actions.length ? 1 + (latest.report.problems.length ? 1 : 0) + actionIdx : undefined;
  const doneCount = [...impls.values()].filter((x) => x.status === "done").length;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          {latest && latest.report.actions.length > 0 && <ProgressRing done={doneCount} total={latest.report.actions.length} size={56} />}
          <div>
          <h1 className="text-4xl font-bold lowercase tracking-tight">advisor.</h1>
          <p className="mt-2 text-muted">
            {latest ? `Your 30-day plan, written ${fmtDate(latest.created_at)}.` : "Reads the brief, targets, lead pipeline, ad results and content, then writes a 30-day improvement plan."}
          </p>
          </div>
        </div>
        <ActionForm action={generateAdviceAction.bind(null, ws.id)} submitLabel={latest ? "Write a fresh plan" : "Write my plan"} pendingLabel="Reviewing everything… (about a minute)" />
      </div>
      {latest ? (
        <StepFlow key={`${latest.id}:${startAt ?? ""}`} id={`advisor:${latest.id}`} startAt={startAt} summaryHref={`/app/${ws.id}/summary`} steps={planSteps(latest.report, ws.id, latest.id, impls, history)} />
      ) : (
        <div className="mt-6">
          <EmptyState title="no plan yet." text="Click “Write my plan” above. The Advisor reads your brief, leads, ad results and content, then writes a 30-day plan you go through one step at a time." />
        </div>
      )}
      {older.length > 0 && (
        <details className="mt-10 text-sm">
          <summary className="cursor-pointer text-muted">Earlier plans ({older.length})</summary>
          <ul className="mt-2 space-y-1">{older.map((o) => <li key={o.id}>{fmtDate(o.created_at)} · <b>{o.report.score}/100</b>: {o.report.headline}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

export default function AdvisorPage(props: PageProps<"/app/[ws]/advisor">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdvisorContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

import Link from "next/link";
import { requireWorkspace } from "@/lib/crm";
import { listApproved, listApprovedContent, listLaunchesAll, planProgress, type ApprovedItem } from "@/lib/overview";
import { KINDS } from "@/lib/content-schema";
import CopyButton from "@/components/CopyButton";
import PrintButton from "@/components/PrintButton";
import { Card, EmptyState, ProgressRing, fmtDate } from "@/components/ui";

function packText(a: ApprovedItem) {
  const d = a.data;
  return [
    a.suggestion,
    d.summary,
    ...d.deliverables.map((x) => `${x.label}:\n${x.content}`),
    d.steps.length ? `Steps:\n${d.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function ApprovedCard({ a, href }: { a: ApprovedItem; href: string }) {
  const done = a.status === "done";
  return (
    <Card className="break-inside-avoid">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${done ? "bg-ink text-white" : "bg-black/[0.06]"}`}>{done ? "✓ done" : "ready to put live"}</span>
            <span className="text-xs text-muted">{fmtDate(a.created_at)}</span>
          </div>
          <Link href={href} className="mt-1 block font-semibold hover:underline">{a.suggestion.split("\n")[0].slice(0, 140)}</Link>
          <p className="mt-1 text-sm text-muted">{a.data.summary}</p>
        </div>
        <span className="print:hidden"><CopyButton text={packText(a)} label="Copy all" /></span>
      </div>
      {a.data.deliverables.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-muted print:hidden">{a.data.deliverables.length} ready-to-use item(s){a.data.steps.length ? ` and ${a.data.steps.length} steps` : ""}</summary>
          <div className="mt-2 space-y-2">
            {a.data.deliverables.map((x, i) => (
              <div key={i} className="rounded-lg border border-line p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold uppercase text-muted">{x.label}</span>
                  <span className="print:hidden"><CopyButton text={x.content} /></span>
                </div>
                <p className="mt-1 whitespace-pre-line">{x.content}</p>
              </div>
            ))}
            {a.data.steps.length > 0 && <ol className="list-decimal space-y-1 pl-5">{a.data.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
          </div>
        </details>
      )}
    </Card>
  );
}

export default async function SummaryPage({ params }: PageProps<"/app/[ws]/summary">) {
  const { ws: wsId } = await params;
  const { ws } = await requireWorkspace(wsId);
  const [approved, launches, content, plan] = await Promise.all([listApproved(ws.id), listLaunchesAll(ws.id), listApprovedContent(ws.id), planProgress(ws.id)]);
  const base = `/app/${ws.id}`;
  const advisor = approved.filter((a) => a.source === "advisor");
  const audits = approved.filter((a) => a.source === "audit");
  const pushed = launches.filter((l) => l.status !== "failed");
  const doneCount = approved.filter((a) => a.status === "done").length;
  const empty = approved.length === 0 && pushed.length === 0 && content.length === 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold lowercase tracking-tight">summary.</h1>
          <p className="mt-2 text-muted">Everything approved so far, in one place.</p>
        </div>
        <PrintButton />
      </div>

      {empty ? (
        <div className="mt-8">
          <EmptyState title="nothing approved yet." text="When you click Implement on an Advisor action or audit fix, approve content, or push a campaign, it shows up here." href={`${base}/advisor`} cta="Open the Advisor" />
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-4">
            <Card className="flex items-center gap-3 sm:col-span-1">
              <ProgressRing done={doneCount} total={approved.length} size={56} />
              <div className="text-sm"><b>{doneCount}</b> of {approved.length} put live</div>
            </Card>
            <Card><div className="text-3xl font-bold">{advisor.length}</div><div className="text-sm text-muted">Advisor actions</div></Card>
            <Card><div className="text-3xl font-bold">{audits.length}</div><div className="text-sm text-muted">audit fixes</div></Card>
            <Card><div className="text-3xl font-bold">{pushed.length}</div><div className="text-sm text-muted">campaign pushes (paused)</div></Card>
          </div>

          {plan && (
            <p className="mt-4 text-sm text-muted">
              Latest Advisor plan: {plan.done} of {plan.total} actions done · health score {plan.report.report.score}/100 · “{plan.report.report.headline}”
            </p>
          )}

          {advisor.length > 0 && (
            <section className="mt-10">
              <h2 className="text-2xl font-bold lowercase tracking-tight">advisor actions.</h2>
              <div className="mt-3 space-y-3">{advisor.map((a) => <ApprovedCard key={a.id} a={a} href={`${base}/advisor`} />)}</div>
            </section>
          )}

          {audits.length > 0 && (
            <section className="mt-10">
              <h2 className="text-2xl font-bold lowercase tracking-tight">profile audit fixes.</h2>
              <div className="mt-3 space-y-3">{audits.map((a) => <ApprovedCard key={a.id} a={a} href={`${base}/content/${a.source_id}`} />)}</div>
            </section>
          )}

          {pushed.length > 0 && (
            <section className="mt-10">
              <h2 className="text-2xl font-bold lowercase tracking-tight">campaigns pushed.</h2>
              <div className="mt-3 space-y-3">
                {pushed.map((l) => (
                  <Card key={l.id} className="break-inside-avoid text-sm">
                    <b>{l.platform === "google" ? "Google Ads" : "Meta"}</b> · created, paused · {fmtDate(l.created_at)}
                    <ul className="mt-1">{l.summary.created.map((c) => <li key={c}>{c}</li>)}</ul>
                  </Card>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">All created paused. Switch them on in Google Ads or Meta Ads Manager when ready.</p>
            </section>
          )}

          {content.length > 0 && (
            <section className="mt-10">
              <h2 className="text-2xl font-bold lowercase tracking-tight">approved content.</h2>
              <Card className="mt-3 p-0">
                <ul className="divide-y divide-line">
                  {content.map((c) => (
                    <li key={c.id}>
                      <Link href={`${base}/content/${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-black/[0.02]">
                        <span className="min-w-0 truncate"><b className="font-medium">{c.title}</b> <span className="text-sm text-muted">{KINDS[c.kind as keyof typeof KINDS]?.label ?? c.kind}</span></span>
                        <span className="shrink-0 text-sm text-muted">{fmtDate(c.created_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          )}
        </>
      )}
    </div>
  );
}

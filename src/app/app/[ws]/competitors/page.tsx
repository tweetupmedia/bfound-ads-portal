import { Suspense } from "react";
import { requireWorkspace } from "@/lib/crm";
import { latestIntel, listCompetitors, type IntelRow } from "@/lib/competitors";
import type { CompetitorAd } from "@/lib/competitors/sources";
import { addCompetitorAction, refreshIntelAction, removeCompetitorAction } from "../../competitor-actions";
import ActionForm from "@/components/ActionForm";
import { Card, EmptyState, Field, PageSkeleton, fmtDate, inputCls } from "@/components/ui";

export const maxDuration = 300;

const impactTone = (v: string) => (v === "High" ? "bg-ink text-white" : "bg-black/[0.06] text-ink");

function AdRow({ a }: { a: CompetitorAd }) {
  return (
    <li className="py-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="font-medium text-ink">{a.platform === "meta" ? "Meta" : "Google"}</span>
        <span>{a.format}</span>
        <span className={a.active ? "text-green-700" : ""}>{a.active ? `live ${a.daysRunning} days` : `ran ${a.daysRunning} days`}</span>
        {a.link && <a href={a.link} target="_blank" rel="noreferrer" className="underline">see ad</a>}
      </div>
      {a.text && !a.text.startsWith("image:") && <p className="mt-0.5 line-clamp-3 text-sm">{a.text}</p>}
    </li>
  );
}

function CompetitorCard({ name, intel, data }: { name: string; intel?: IntelRow["report"]["competitors"][number]; data?: IntelRow["data"][number] }) {
  const ads = data ? [...data.meta.ads, ...data.google.ads].sort((a, b) => Number(b.active) - Number(a.active) || b.daysRunning - a.daysRunning).slice(0, 8) : [];
  const notes = data ? [data.meta.skipped ?? data.meta.error, data.google.skipped ?? data.google.error].filter(Boolean) : [];
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xl font-semibold">{name}</h3>
        {data && (
          <span className="text-xs text-muted">
            Meta {data.meta.skipped ? "–" : `${data.meta.activeCount} live`} · Google {data.google.error ? "–" : `${data.google.activeCount} live`}
          </span>
        )}
      </div>
      {intel ? (
        <>
          <p className="mt-2 text-sm">{intel.strategy}</p>
          {intel.working.length > 0 && (
            <div className="mt-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-green-700">seems to work</div>
              <ul className="mt-1 space-y-1 text-sm">{intel.working.map((w, i) => <li key={i}>✓ {w.what} <span className="text-muted">({w.evidence})</span></li>)}</ul>
            </div>
          )}
          {intel.notWorking.length > 0 && (
            <div className="mt-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-red-700">dropped quickly</div>
              <ul className="mt-1 space-y-1 text-sm">{intel.notWorking.map((w, i) => <li key={i}>✗ {w.what} <span className="text-muted">({w.evidence})</span></li>)}</ul>
            </div>
          )}
          {intel.offers.length > 0 && <p className="mt-3 text-sm"><span className="text-muted">Offers:</span> {intel.offers.join(" · ")}</p>}
          {intel.messages.length > 0 && <p className="mt-1 text-sm"><span className="text-muted">Messages:</span> {intel.messages.join(" · ")}</p>}
        </>
      ) : (
        <p className="mt-2 text-sm text-muted">Included from the next refresh.</p>
      )}
      {ads.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-medium">Their longest-running ads</summary>
          <ul className="divide-y divide-line">{ads.map((a) => <AdRow key={`${a.platform}${a.id}`} a={a} />)}</ul>
        </details>
      )}
      {notes.length > 0 && <p className="mt-3 text-xs text-muted">{notes.join(" ")}</p>}
    </Card>
  );
}

async function CompetitorsContent({ params }: { params: PageProps<"/app/[ws]/competitors">["params"] }) {
  const { ws: wsId } = await params;
  const { ws } = await requireWorkspace(wsId);
  const [comps, intel] = await Promise.all([listCompetitors(ws.id), latestIntel(ws.id)]);
  const r = intel?.report;
  const find = (name: string) => r?.competitors.find((c) => c.name.toLowerCase() === name.toLowerCase());
  const findData = (name: string) => intel?.data.find((d) => d.name.toLowerCase() === name.toLowerCase());
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold lowercase tracking-tight">competitors.</h1>
          <p className="mt-2 text-muted">
            {intel ? `What their ads tell us, read ${fmtDate(intel.created_at)}. Refreshes every Monday.` : "Reads their Meta and Google ads and landing pages, then tells you what works for them and what we should do."}
          </p>
        </div>
        <ActionForm action={refreshIntelAction.bind(null, ws.id)} submitLabel={intel ? "Refresh now" : "Read their ads"} pendingLabel="Reading their ads… (1-2 minutes)" inline />
      </div>

      {r ? (
        <div className="mt-6 space-y-6">
          <div className="rounded-2xl bg-ink p-5 text-white">
            <p className="text-lg">{r.headline}</p>
          </div>
          <section>
            <h2 className="text-2xl font-bold lowercase">what we should do.</h2>
            <p className="mt-1 text-sm text-muted">These go into the Advisor plan and campaign drafts automatically.</p>
            <ol className="mt-3 space-y-3">
              {r.recommendations.map((x, i) => (
                <li key={i}>
                  <Card>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{i + 1}. {x.title}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${impactTone(x.impact)}`}>{x.impact}</span>
                      <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-xs">{x.platform}</span>
                    </div>
                    <p className="mt-1 text-sm">{x.detail}</p>
                  </Card>
                </li>
              ))}
            </ol>
            {r.gaps.length > 0 && <p className="mt-3 text-sm"><span className="font-semibold">Gaps nobody owns:</span> {r.gaps.join(" · ")}</p>}
          </section>
          <section className="grid gap-4 md:grid-cols-2">
            {comps.map((c) => <CompetitorCard key={c.id} name={c.name} intel={find(c.name)} data={findData(c.name)} />)}
          </section>
          {r.caveats.length > 0 && <p className="text-xs text-muted">Good to know: {r.caveats.join(" ")}</p>}
        </div>
      ) : (
        <div className="mt-6">
          <EmptyState title="nothing read yet." text={`Click “Read their ads” above. It looks at ${comps.map((c) => c.name).join(", ") || "your competitors"} and takes a minute or two.`} />
        </div>
      )}

      <details className="mt-10" open={!comps.length}>
        <summary className="cursor-pointer font-semibold">Who we watch ({comps.length})</summary>
        <Card className="mt-3">
          <ul className="divide-y divide-line text-sm">
            {comps.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                <span><b>{c.name}</b> <span className="text-muted">{c.website.replace(/^https?:\/\//, "")}</span></span>
                <form action={removeCompetitorAction.bind(null, ws.id, c.id)}>
                  <button className="text-xs text-muted hover:text-red-600">Remove</button>
                </form>
              </li>
            ))}
          </ul>
          <ActionForm action={addCompetitorAction.bind(null, ws.id)} submitLabel="Add competitor" resetOnSuccess className="mt-4 border-t border-line pt-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name (as on their Facebook Page)"><input name="name" required placeholder="e.g. Oyster" className={inputCls} /></Field>
              <Field label="Website"><input name="website" required placeholder="e.g. oysterhr.com" className={inputCls} /></Field>
            </div>
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-muted">Optional: their Facebook Page ID</summary>
              <input name="pages" placeholder="Page ID number, if the name search finds the wrong Page" className={`${inputCls} mt-2`} />
            </details>
          </ActionForm>
        </Card>
      </details>
    </div>
  );
}

export default function CompetitorsPage(props: PageProps<"/app/[ws]/competitors">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CompetitorsContent params={props.params} />
    </Suspense>
  );
}
